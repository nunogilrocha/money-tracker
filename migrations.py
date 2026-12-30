from sqlite_migrate import Migrations

migration = Migrations("money_tracker")


@migration()
def create_accounts_and_categories(db):
    # Money is always stored as whole cents.
    db.execute("""
        CREATE TABLE accounts (
            id                     INTEGER PRIMARY KEY AUTOINCREMENT,
            name                   TEXT    NOT NULL UNIQUE,
            type                   TEXT    NOT NULL CHECK (type IN ('bank', 'meal_card', 'cash')),
            starting_balance_cents INTEGER NOT NULL DEFAULT 0,
            starting_date          TEXT    NOT NULL,
            position               INTEGER NOT NULL DEFAULT 0,
            hidden                 INTEGER NOT NULL DEFAULT 0
        )
    """)
    db.execute("""
        CREATE TABLE categories (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            name       TEXT    NOT NULL,
            kind       TEXT    NOT NULL CHECK (kind IN ('expense', 'income')),
            group_name TEXT    NOT NULL,
            position   INTEGER NOT NULL DEFAULT 0,
            hidden     INTEGER NOT NULL DEFAULT 0,
            UNIQUE (kind, name)
        )
    """)


@migration()
def create_movements(db):
    # The ID is created on the phone, so sending the same expense twice cannot duplicate it.
    # Expenses and income are positive; a refund is a negative expense.
    db.execute("""
        CREATE TABLE movements (
            id            TEXT    PRIMARY KEY,
            type          TEXT    NOT NULL CHECK (type IN ('expense', 'income', 'transfer', 'adjustment')),
            date          TEXT    NOT NULL,
            amount_cents  INTEGER NOT NULL CHECK (amount_cents <> 0),
            description   TEXT    NOT NULL DEFAULT '',
            category_id   INTEGER REFERENCES categories(id),
            account_id    INTEGER NOT NULL REFERENCES accounts(id),
            to_account_id INTEGER REFERENCES accounts(id),
            added_by      TEXT    NOT NULL,
            created_at    TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CHECK ((type IN ('expense', 'income')) = (category_id IS NOT NULL)),
            CHECK ((type = 'transfer') = (to_account_id IS NOT NULL)),
            CHECK (to_account_id IS NULL OR to_account_id <> account_id)
        )
    """)
    db.execute("CREATE INDEX movements_by_date ON movements (date)")
    db.execute("CREATE INDEX movements_by_category ON movements (category_id, date)")
