"""Expenses, income and transfers: saving, history, summaries and suggestions."""
import calendar
import sqlite3
from datetime import date
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, StringConstraints

from auth import AccessAuth
from config import Settings
from database import connect, fold

MAX_CENTS = 100_000_000
# A month ("2027-01") or a whole year ("2027").
Period = Annotated[str, Query(pattern=r"^20\d\d(-(0[1-9]|1[0-2]))?$")]

MOVEMENTS = """
    SELECT m.id, m.type, m.date, m.amount_cents, m.description,
           m.category_id, m.account_id, m.to_account_id,
           c.name AS category, a.name AS account, t.name AS to_account
    FROM movements m
    JOIN accounts a ON a.id = m.account_id
    LEFT JOIN accounts t ON t.id = m.to_account_id
    LEFT JOIN categories c ON c.id = m.category_id
"""
SEARCHABLE = "m.description || ' ' || COALESCE(c.name, '') || ' ' || a.name || ' ' || COALESCE(t.name, '')"


class Movement(BaseModel):
    type: Literal["expense", "income", "transfer"]
    date: Annotated[date, Field(ge=date(2000, 1, 1), le=date(2099, 12, 31))]
    amount_cents: Annotated[int, Field(strict=True, ge=-MAX_CENTS, le=MAX_CENTS)]
    description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] = ""
    category_id: int | None = None
    account_id: int
    to_account_id: int | None = None


def date_range(period: str) -> tuple[str, str]:
    if len(period) == 4:
        return f"{period}-01-01", f"{period}-12-31"
    year, month = map(int, period.split("-"))
    return f"{period}-01", f"{period}-{calendar.monthrange(year, month)[1]:02}"


def _check(db: sqlite3.Connection, m: Movement) -> None:
    # Only expenses can be negative: that is a refund.
    if m.amount_cents == 0 or (m.amount_cents < 0 and m.type != "expense"):
        raise HTTPException(422, "Invalid amount")
    if m.type == "transfer":
        if m.category_id is not None or m.to_account_id is None or m.to_account_id == m.account_id:
            raise HTTPException(422, "A transfer needs two different accounts and no category")
    else:
        if m.to_account_id is not None:
            raise HTTPException(422, "Only transfers have a second account")
        if not db.execute(
            "SELECT 1 FROM categories WHERE id = ? AND kind = ?", (m.category_id, m.type)
        ).fetchone():
            raise HTTPException(422, "Unknown category")
    for account_id in filter(None, (m.account_id, m.to_account_id)):
        if not db.execute("SELECT 1 FROM accounts WHERE id = ?", (account_id,)).fetchone():
            raise HTTPException(422, "Unknown account")


def movements_router(settings: Settings, auth: AccessAuth) -> APIRouter:
    router = APIRouter()

    @router.put("/movements/{movement_id}")
    def save_movement(movement_id: UUID, body: Movement, email: str = Depends(auth.current_user)):
        """Create or replace. Safe to repeat when the phone never got the answer."""
        with connect(settings.db_file) as db:
            _check(db, body)
            # Who added it stays the same when somebody else edits it.
            saved = db.execute(
                "INSERT INTO movements (id, type, date, amount_cents, description, category_id, "
                "account_id, to_account_id, added_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) "
                "ON CONFLICT (id) DO UPDATE SET type = excluded.type, date = excluded.date, "
                "amount_cents = excluded.amount_cents, description = excluded.description, "
                "category_id = excluded.category_id, account_id = excluded.account_id, "
                "to_account_id = excluded.to_account_id WHERE movements.type <> 'adjustment'",
                (str(movement_id), body.type, body.date.isoformat(), body.amount_cents,
                 body.description, body.category_id, body.account_id, body.to_account_id, email),
            )
            if saved.rowcount == 0:
                raise HTTPException(409, "Balance adjustments cannot be edited")
            return dict(db.execute(f"{MOVEMENTS} WHERE m.id = ?", (str(movement_id),)).fetchone())

    @router.delete("/movements/{movement_id}", status_code=204)
    def delete_movement(movement_id: UUID):
        with connect(settings.db_file) as db:
            db.execute("DELETE FROM movements WHERE id = ?", (str(movement_id),))

    @router.get("/movements")
    def list_movements(
        q: Annotated[str, Query(max_length=120)] = "",
        type: Literal["expense", "income", "transfer", "adjustment"] | None = None,
        category_id: int | None = None,
        account_id: int | None = None,
        period: Period | None = None,
        limit: Annotated[int, Query(ge=1, le=500)] = 60,
    ):
        where, params = ["1"], []
        if type:
            where.append("m.type = ?")
            params.append(type)
        if category_id is not None:
            where.append("m.category_id = ?")
            params.append(category_id)
        if account_id is not None:
            where.append("? IN (m.account_id, m.to_account_id)")
            params.append(account_id)
        if period:
            where.append("m.date BETWEEN ? AND ?")
            params.extend(date_range(period))
        with connect(settings.db_file) as db:
            db.create_function("fold", 1, fold, deterministic=True)
            for word in fold(q).split():
                where.append(f"instr(fold({SEARCHABLE}), ?) > 0")
                params.append(word)
            rows = db.execute(
                f"{MOVEMENTS} WHERE {' AND '.join(where)} "
                "ORDER BY m.date DESC, m.created_at DESC, m.rowid DESC LIMIT ?",
                (*params, limit + 1),
            ).fetchall()
        return {"items": [dict(r) for r in rows[:limit]], "has_more": len(rows) > limit}

    @router.get("/summary")
    def summary(period: Period):
        """Income, and spending by category and, for a year, by month."""
        between = date_range(period)
        with connect(settings.db_file) as db:
            rows = db.execute(
                "SELECT c.id, c.name, SUM(m.amount_cents) AS amount_cents, COUNT(*) AS count "
                "FROM movements m JOIN categories c ON c.id = m.category_id "
                "WHERE m.type = 'expense' AND m.date BETWEEN ? AND ? "
                "GROUP BY c.id ORDER BY 3 DESC, c.position",
                between,
            ).fetchall()
            income = db.execute(
                "SELECT COALESCE(SUM(amount_cents), 0) FROM movements "
                "WHERE type = 'income' AND date BETWEEN ? AND ?",
                between,
            ).fetchone()[0]
            by_month = dict(db.execute(
                "SELECT substr(date, 1, 7), SUM(amount_cents) FROM movements "
                "WHERE type = 'expense' AND date BETWEEN ? AND ? GROUP BY 1",
                between,
            ).fetchall())
        result = {"total_cents": sum(r["amount_cents"] for r in rows), "income_cents": income,
                  "categories": [dict(r) for r in rows]}
        if len(period) == 4:
            result["months"] = [by_month.get(f"{period}-{m:02}", 0) for m in range(1, 13)]
        return result

    @router.get("/suggestions")
    def suggestions():
        """Past descriptions, most used first, with the category and account last used."""
        with connect(settings.db_file) as db:
            rows = db.execute(
                "SELECT m.type, m.description, m.category_id, m.account_id FROM movements m "
                "JOIN categories c ON c.id = m.category_id JOIN accounts a ON a.id = m.account_id "
                "WHERE m.description <> '' AND c.hidden = 0 AND a.hidden = 0 "
                "ORDER BY m.created_at DESC, m.rowid DESC LIMIT 3000"
            ).fetchall()
        found: dict[tuple[str, str], dict] = {}
        for row in rows:
            known = found.setdefault((row["type"], fold(row["description"])), {**dict(row), "count": 0})
            known["count"] += 1
        return sorted(found.values(), key=lambda s: -s["count"])[:400]

    return router
