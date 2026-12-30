"""Expenses: saving, history, monthly summary and suggestions."""
import calendar
import sqlite3
import unicodedata
from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, StringConstraints

from auth import AccessAuth
from config import Settings
from database import connect

MAX_CENTS = 100_000_000
# A month ("2027-01") or a whole year ("2027").
Period = Annotated[str, Query(pattern=r"^20\d\d(-(0[1-9]|1[0-2]))?$")]

ACCOUNT_BALANCES = """
    SELECT a.id, a.name, a.type, a.starting_balance_cents + COALESCE((
        SELECT SUM(CASE
            WHEN m.to_account_id = a.id THEN m.amount_cents
            WHEN m.type IN ('expense', 'transfer') THEN -m.amount_cents
            ELSE m.amount_cents END)
        FROM movements m
        WHERE (m.account_id = a.id OR m.to_account_id = a.id) AND m.date >= a.starting_date
    ), 0) AS balance_cents
    FROM accounts a WHERE a.hidden = 0 ORDER BY a.position, a.id
"""

COLUMNS = """
    m.id, m.date, m.amount_cents, m.description, m.category_id, m.account_id,
    c.name AS category, a.name AS account
"""
JOINS = "movements m JOIN categories c ON c.id = m.category_id JOIN accounts a ON a.id = m.account_id"


class Expense(BaseModel):
    date: Annotated[date, Field(ge=date(2000, 1, 1), le=date(2099, 12, 31))]
    amount_cents: Annotated[int, Field(strict=True, ge=-MAX_CENTS, le=MAX_CENTS)]
    description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] = ""
    category_id: int
    account_id: int


def fold(text: str) -> str:
    """Lower case, without accents, so 'Farmacia' finds 'Farmácia'."""
    decomposed = unicodedata.normalize("NFD", text.casefold())
    return "".join(c for c in decomposed if not unicodedata.combining(c))


def date_range(period: str) -> tuple[str, str]:
    if len(period) == 4:
        return f"{period}-01-01", f"{period}-12-31"
    year, month = map(int, period.split("-"))
    return f"{period}-01", f"{period}-{calendar.monthrange(year, month)[1]:02}"


def _get(db: sqlite3.Connection, movement_id: UUID) -> dict:
    row = db.execute(
        f"SELECT {COLUMNS} FROM {JOINS} WHERE m.id = ? AND m.type = 'expense'", (str(movement_id),)
    ).fetchone()
    if not row:
        raise HTTPException(404, "Expense not found")
    return dict(row)


def expenses_router(settings: Settings, auth: AccessAuth) -> APIRouter:
    router = APIRouter()

    @router.put("/expenses/{expense_id}")
    def save_expense(expense_id: UUID, body: Expense, email: str = Depends(auth.current_user)):
        """Create or replace. Safe to repeat when the phone never got the answer."""
        if body.amount_cents == 0:
            raise HTTPException(422, "Amount cannot be zero")
        with connect(settings.db_file) as db:
            if not db.execute(
                "SELECT 1 FROM categories WHERE id = ? AND kind = 'expense'", (body.category_id,)
            ).fetchone():
                raise HTTPException(422, "Unknown category")
            if not db.execute("SELECT 1 FROM accounts WHERE id = ?", (body.account_id,)).fetchone():
                raise HTTPException(422, "Unknown account")
            # Who added it stays the same when somebody else edits it.
            saved = db.execute(
                "INSERT INTO movements (id, type, date, amount_cents, description, category_id, "
                "account_id, added_by) VALUES (?, 'expense', ?, ?, ?, ?, ?, ?) "
                "ON CONFLICT (id) DO UPDATE SET date = excluded.date, "
                "amount_cents = excluded.amount_cents, description = excluded.description, "
                "category_id = excluded.category_id, account_id = excluded.account_id "
                "WHERE movements.type = 'expense'",
                (str(expense_id), body.date.isoformat(), body.amount_cents, body.description,
                 body.category_id, body.account_id, email),
            )
            if saved.rowcount == 0:
                raise HTTPException(409, "This ID belongs to another kind of movement")
            return _get(db, expense_id)

    @router.delete("/expenses/{expense_id}", status_code=204)
    def delete_expense(expense_id: UUID):
        with connect(settings.db_file) as db:
            db.execute("DELETE FROM movements WHERE id = ? AND type = 'expense'", (str(expense_id),))

    @router.get("/expenses")
    def list_expenses(
        q: Annotated[str, Query(max_length=120)] = "",
        category_id: int | None = None,
        period: Period | None = None,
        limit: Annotated[int, Query(ge=1, le=500)] = 60,
    ):
        where, params = ["m.type = 'expense'"], []
        if category_id is not None:
            where.append("m.category_id = ?")
            params.append(category_id)
        if period:
            where.append("m.date BETWEEN ? AND ?")
            params.extend(date_range(period))
        with connect(settings.db_file) as db:
            db.create_function("fold", 1, fold, deterministic=True)
            for word in fold(q).split():
                where.append("instr(fold(m.description || ' ' || c.name || ' ' || a.name), ?) > 0")
                params.append(word)
            rows = db.execute(
                f"SELECT {COLUMNS} FROM {JOINS} WHERE {' AND '.join(where)} "
                "ORDER BY m.date DESC, m.created_at DESC, m.rowid DESC LIMIT ?",
                (*params, limit + 1),
            ).fetchall()
        return {"items": [dict(r) for r in rows[:limit]], "has_more": len(rows) > limit}

    @router.get("/summary")
    def summary(period: Period):
        """Spending by category and, for a year, by month."""
        between = date_range(period)
        with connect(settings.db_file) as db:
            rows = db.execute(
                "SELECT c.id, c.name, SUM(m.amount_cents) AS amount_cents, COUNT(*) AS count "
                "FROM movements m JOIN categories c ON c.id = m.category_id "
                "WHERE m.type = 'expense' AND m.date BETWEEN ? AND ? "
                "GROUP BY c.id ORDER BY 3 DESC, c.position",
                between,
            ).fetchall()
            by_month = dict(db.execute(
                "SELECT substr(date, 1, 7), SUM(amount_cents) FROM movements "
                "WHERE type = 'expense' AND date BETWEEN ? AND ? GROUP BY 1",
                between,
            ).fetchall())
        result = {"total_cents": sum(r["amount_cents"] for r in rows),
                  "categories": [dict(r) for r in rows]}
        if len(period) == 4:
            result["months"] = [by_month.get(f"{period}-{m:02}", 0) for m in range(1, 13)]
        return result

    @router.get("/suggestions")
    def suggestions():
        """Past descriptions, most used first, with the category and account last used."""
        with connect(settings.db_file) as db:
            rows = db.execute(
                "SELECT m.description, m.category_id, m.account_id FROM movements m "
                "JOIN categories c ON c.id = m.category_id JOIN accounts a ON a.id = m.account_id "
                "WHERE m.type = 'expense' AND m.description <> '' AND c.hidden = 0 AND a.hidden = 0 "
                "ORDER BY m.created_at DESC, m.rowid DESC LIMIT 3000"
            ).fetchall()
        found: dict[str, dict] = {}
        for row in rows:
            known = found.setdefault(fold(row["description"]), {**dict(row), "count": 0})
            known["count"] += 1
        return sorted(found.values(), key=lambda s: -s["count"])[:400]

    return router
