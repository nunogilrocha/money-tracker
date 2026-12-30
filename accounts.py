"""Accounts and their balances. A balance is always calculated, never stored."""
import sqlite3
from datetime import date
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, StringConstraints

from auth import AccessAuth
from config import Settings
from database import connect, fold

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
Cents = Annotated[int, Field(strict=True, ge=-1_000_000_000, le=1_000_000_000)]

# Movements dated after today do not count yet.
ACCOUNTS = """
    SELECT a.id, a.name, a.type, a.hidden,
           EXISTS (SELECT 1 FROM movements m WHERE a.id IN (m.account_id, m.to_account_id)) AS used,
           a.starting_balance_cents + COALESCE((
               SELECT SUM(CASE
                   WHEN m.to_account_id = a.id THEN m.amount_cents
                   WHEN m.type IN ('expense', 'transfer') THEN -m.amount_cents
                   ELSE m.amount_cents END)
               FROM movements m
               WHERE a.id IN (m.account_id, m.to_account_id)
                 AND m.date BETWEEN a.starting_date AND :today
           ), 0) AS balance_cents
    FROM accounts a
"""


class AccountCreate(BaseModel):
    name: Name
    type: Literal["bank", "meal_card", "cash"]
    balance_cents: Cents = 0


class AccountUpdate(BaseModel):
    name: Name
    hidden: bool = False


class Adjustment(BaseModel):
    movement_id: UUID
    balance_cents: Cents


def _get(db: sqlite3.Connection, account_id: int) -> sqlite3.Row:
    row = db.execute(f"{ACCOUNTS} WHERE a.id = :id",
                     {"today": date.today().isoformat(), "id": account_id}).fetchone()
    if not row:
        raise HTTPException(404, "Account not found")
    return row


def _check_name(db: sqlite3.Connection, name: str, own_id: int | None = None) -> None:
    for row in db.execute("SELECT id, name FROM accounts"):
        if row["id"] != own_id and fold(row["name"]) == fold(name):
            raise HTTPException(409, "name_taken")


def _keep_one_visible(db: sqlite3.Connection, account_id: int) -> None:
    if not db.execute("SELECT 1 FROM accounts WHERE hidden = 0 AND id <> ?", (account_id,)).fetchone():
        raise HTTPException(409, "last_one")


def accounts_router(settings: Settings, auth: AccessAuth) -> APIRouter:
    router = APIRouter(prefix="/accounts")

    @router.get("")
    def list_accounts():
        with connect(settings.db_file) as db:
            rows = db.execute(f"{ACCOUNTS} ORDER BY a.position, a.id",
                              {"today": date.today().isoformat()}).fetchall()
        return [{**dict(r), "hidden": bool(r["hidden"]), "used": bool(r["used"])} for r in rows]

    @router.post("", status_code=201)
    def create_account(body: AccountCreate):
        with connect(settings.db_file) as db:
            _check_name(db, body.name)
            created = db.execute(
                "INSERT INTO accounts (name, type, starting_balance_cents, starting_date, position) "
                "VALUES (?, ?, ?, ?, (SELECT COALESCE(MAX(position), -1) + 1 FROM accounts))",
                (body.name, body.type, body.balance_cents, date.today().isoformat()),
            )
            return {"id": created.lastrowid}

    @router.put("/{account_id}", status_code=204)
    def update_account(account_id: int, body: AccountUpdate):
        with connect(settings.db_file) as db:
            _get(db, account_id)
            _check_name(db, body.name, account_id)
            if body.hidden:
                _keep_one_visible(db, account_id)
            db.execute("UPDATE accounts SET name = ?, hidden = ? WHERE id = ?",
                       (body.name, body.hidden, account_id))

    @router.delete("/{account_id}", status_code=204)
    def delete_account(account_id: int):
        with connect(settings.db_file) as db:
            if _get(db, account_id)["used"]:
                raise HTTPException(409, "in_use")
            _keep_one_visible(db, account_id)
            db.execute("DELETE FROM accounts WHERE id = ?", (account_id,))

    @router.post("/{account_id}/adjust", status_code=204)
    def adjust_balance(account_id: int, body: Adjustment, email: str = Depends(auth.current_user)):
        """Record the difference between the calculated and the real balance."""
        with connect(settings.db_file) as db:
            db.execute("BEGIN IMMEDIATE")  # nothing may change between reading and writing
            difference = body.balance_cents - _get(db, account_id)["balance_cents"]
            if difference:
                # Repeating the same request finds no difference, or the same ID: nothing is added.
                db.execute(
                    "INSERT OR IGNORE INTO movements (id, type, date, amount_cents, account_id, added_by) "
                    "VALUES (?, 'adjustment', ?, ?, ?, ?)",
                    (str(body.movement_id), date.today().isoformat(), difference, account_id, email),
                )

    return router
