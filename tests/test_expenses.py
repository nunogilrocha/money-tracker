import uuid

import pytest
from test_app import make_client, token  # noqa: F401

GROCERIES, EATING_OUT, SALARY = 1, 2, 3
BANK, CASH = 1, 2


@pytest.fixture
def client(make_client):  # noqa: F811
    with make_client() as c:
        c.headers.update(token())
        yield c


def save(client, expense_id=None, headers=None, **changes):
    body = {"date": "2027-01-15", "amount_cents": 1250, "description": "Continente",
            "category_id": GROCERIES, "account_id": BANK, **changes}
    return client.put(f"/api/expenses/{expense_id or uuid.uuid4()}", json=body, headers=headers)


def items(client, **params):
    return client.get("/api/expenses", params=params).json()["items"]


def balances(client):
    return {a["name"]: a["balance_cents"] for a in client.get("/api/accounts").json()}


def test_save_and_list(client):
    saved = save(client, description="  Continente ").json()
    assert (saved["description"], saved["category"], saved["account"]) == (
        "Continente", "Groceries", "Bank")
    assert items(client) == [saved]


def test_repeating_a_save_does_not_duplicate(client):
    expense_id = uuid.uuid4()
    save(client, expense_id)
    save(client, expense_id, amount_cents=2000)
    assert [i["amount_cents"] for i in items(client)] == [2000]


def test_delete(client):
    expense_id = save(client).json()["id"]
    assert client.delete(f"/api/expenses/{expense_id}").status_code == 204
    assert client.delete(f"/api/expenses/{expense_id}").status_code == 204
    assert items(client) == []


@pytest.mark.parametrize("changes", [
    {"amount_cents": 0}, {"amount_cents": 12.5}, {"amount_cents": "12"},
    {"amount_cents": 10**12}, {"date": "2027-02-30"}, {"date": "1999-01-01"},
    {"category_id": 99}, {"category_id": SALARY}, {"account_id": 99}, {"description": "x" * 121},
])
def test_invalid_expenses_are_refused(client, changes):
    assert save(client, **changes).status_code == 422
    assert items(client) == []


def test_login_is_required(client):
    expense_id = save(client).json()["id"]
    bad = {"Cf-Access-Jwt-Assertion": "nonsense"}
    assert save(client, headers=bad).status_code == 401
    assert client.delete(f"/api/expenses/{expense_id}", headers=bad).status_code == 401
    for path in ("expenses", "summary?period=2027-01", "suggestions"):
        assert client.get(f"/api/{path}", headers=bad).status_code == 401
    assert len(items(client)) == 1


def test_balances_follow_expenses(client):
    assert balances(client) == {"Bank": 123456, "Cash": 0}
    expense_id = save(client).json()["id"]
    save(client, amount_cents=-250)
    save(client, date="2020-01-01")  # before the starting balance: already in it
    assert balances(client) == {"Bank": 122456, "Cash": 0}
    save(client, expense_id, account_id=CASH)
    assert balances(client) == {"Bank": 123706, "Cash": -1250}


def test_month_summary(client):
    for date, cents, category in [
        ("2026-12-31", 9999, GROCERIES), ("2027-01-01", 1000, GROCERIES),
        ("2027-01-31", 5000, EATING_OUT), ("2027-01-20", -300, GROCERIES),
        ("2027-02-01", 9999, GROCERIES),
    ]:
        save(client, date=date, amount_cents=cents, category_id=category)
    summary = client.get("/api/summary?period=2027-01").json()
    assert summary["total_cents"] == 5700
    assert [(c["name"], c["amount_cents"], c["count"]) for c in summary["categories"]] == [
        ("Eating out", 5000, 1), ("Groceries", 700, 2)]
    assert client.get("/api/summary?period=2028-02").json()["total_cents"] == 0
    for bad in ("2027-13", "2027-1", "x", "20271"):
        assert client.get(f"/api/summary?period={bad}").status_code == 422


def test_year_summary(client):
    for date, cents in [("2026-12-31", 9999), ("2027-01-01", 1000), ("2027-03-10", 500),
                        ("2027-03-11", -200), ("2027-12-31", 2000), ("2028-01-01", 9999)]:
        save(client, date=date, amount_cents=cents)
    year = client.get("/api/summary?period=2027").json()
    assert year["total_cents"] == sum(year["months"]) == 3300
    assert year["months"] == [1000, 0, 300, 0, 0, 0, 0, 0, 0, 0, 0, 2000]
    assert "months" not in client.get("/api/summary?period=2027-03").json()
    assert len(items(client, period="2027")) == 4


def test_search_and_filters(client):
    save(client, description="Farmácia São João", category_id=EATING_OUT)
    save(client, description="100% sumo", date="2027-02-01")
    assert len(items(client, q="FARMACIA joao")) == 1
    assert len(items(client, q="groceries")) == 1
    assert len(items(client, q="%")) == 1
    assert len(items(client, q="_")) == 0
    assert len(items(client, category_id=EATING_OUT)) == 1
    assert len(items(client, period="2027-02")) == 1
    page = client.get("/api/expenses?limit=1").json()
    assert page["has_more"] and page["items"][0]["date"] == "2027-02-01"


def test_suggestions_use_the_latest_choice(client):
    save(client, description="Lidl")
    save(client, description="Café")
    save(client, description="cafe", category_id=EATING_OUT, account_id=CASH)
    save(client, description="")
    found = client.get("/api/suggestions").json()
    assert [(s["description"], s["category_id"], s["account_id"], s["count"]) for s in found] == [
        ("cafe", EATING_OUT, CASH, 2), ("Lidl", GROCERIES, BANK, 1)]
