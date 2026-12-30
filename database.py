import sqlite3
import tomllib
import unicodedata
from contextlib import contextmanager
from datetime import date
from decimal import Decimal
from pathlib import Path

import sqlite_utils

from migrations import migration


@contextmanager
def connect(db_file: Path):
    """Open the database, commit on success, roll back on error, always close."""
    db = sqlite3.connect(db_file)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    try:
        with db:
            yield db
    finally:
        db.close()


def fold(text: str) -> str:
    """Lower case, without accents, so 'Farmacia' finds 'Farmácia'."""
    decomposed = unicodedata.normalize("NFD", text.casefold())
    return "".join(c for c in decomposed if not unicodedata.combining(c))


def to_cents(value) -> int:
    cents = Decimal(value) * 100
    if cents != cents.to_integral_value():
        raise ValueError(f"{value} has more than two decimal places")
    return int(cents)


def prepare(db_file: Path, seed_file: Path) -> None:
    migrating = sqlite_utils.Database(db_file)
    migration.apply(migrating)
    migrating.conn.close()
    db_file.chmod(0o600)
    with connect(db_file) as db:
        used = db.execute(
            "SELECT EXISTS (SELECT 1 FROM accounts) OR EXISTS (SELECT 1 FROM categories)"
        ).fetchone()[0]
        if not used and seed_file.is_file():
            _seed(db, seed_file)


def _seed(db: sqlite3.Connection, seed_file: Path) -> None:
    with seed_file.open("rb") as f:
        seed = tomllib.load(f, parse_float=Decimal)
    today = date.today().isoformat()
    for i, a in enumerate(seed.get("accounts", [])):
        db.execute(
            "INSERT INTO accounts (name, type, starting_balance_cents, starting_date, position) "
            "VALUES (?, ?, ?, ?, ?)",
            (a["name"], a["type"], to_cents(a.get("starting_balance", 0)),
             str(a.get("starting_date", today)), i),
        )
    for kind in ("expense", "income"):
        position = 0
        for group, names in seed.get(f"{kind}_categories", {}).items():
            for name in names:
                db.execute(
                    "INSERT INTO categories (name, kind, group_name, position) VALUES (?, ?, ?, ?)",
                    (name, kind, group, position),
                )
                position += 1
