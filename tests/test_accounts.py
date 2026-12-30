import uuid
from datetime import date

from test_app import make_client, token  # noqa: F401
from test_movements import BANK, CASH, balances, client, items, save  # noqa: F401


def adjust(client, account_id, cents, movement_id=None):  # noqa: F811
    return client.post(f"/api/accounts/{account_id}/adjust",
                       json={"movement_id": str(movement_id or uuid.uuid4()), "balance_cents": cents})


def test_adjusting_a_balance(client):  # noqa: F811
    today = str(date.today())
    save(client, date=today)
    movement_id = uuid.uuid4()
    for _ in range(2):
        assert adjust(client, BANK, 100000, movement_id).status_code == 204
    assert balances(client)["Bank"] == 100000
    adjustments = items(client, type="adjustment")
    assert [(a["amount_cents"], a["date"]) for a in adjustments] == [(100000 - 122206, today)]
    assert client.get(f"/api/summary?period={today[:7]}").json()["total_cents"] == 1250
    assert save(client, movement_id).status_code == 409
    assert client.delete(f"/api/movements/{movement_id}").status_code == 204
    assert balances(client)["Bank"] == 122206


def test_adjusting_to_the_same_balance_adds_nothing(client):  # noqa: F811
    assert adjust(client, CASH, 0).status_code == 204
    assert items(client) == []
    assert adjust(client, CASH, -500).status_code == 204
    assert balances(client)["Cash"] == -500
    assert adjust(client, 99, 5).status_code == 404


def test_create_rename_and_hide(client):  # noqa: F811
    new = {"name": "Travel card", "type": "bank", "balance_cents": 7000}
    assert client.post("/api/accounts", json=new).status_code == 201
    assert client.post("/api/accounts", json={**new, "name": "TRAVEL card"}).status_code == 409
    assert balances(client) == {"Bank": 123456, "Cash": 0, "Travel card": 7000}
    assert client.put(f"/api/accounts/{CASH}", json={"name": "bank"}).status_code == 409
    assert client.put(f"/api/accounts/{CASH}", json={"name": "Wallet", "hidden": True}).status_code == 204
    assert client.put("/api/accounts/3", json={"name": "Travel card", "hidden": True}).status_code == 204
    last = client.put(f"/api/accounts/{BANK}", json={"name": "Bank", "hidden": True})
    assert last.json()["detail"] == "last_one"


def test_delete_only_when_unused(client):  # noqa: F811
    save(client, type="transfer", category_id=None, to_account_id=CASH)
    assert client.delete(f"/api/accounts/{CASH}").json()["detail"] == "in_use"
    client.post("/api/accounts", json={"name": "Mistake", "type": "cash"})
    assert client.delete("/api/accounts/3").status_code == 204


def test_login_is_required(client):  # noqa: F811
    bad = {"Cf-Access-Jwt-Assertion": "nonsense"}
    r = client.post(f"/api/accounts/{BANK}/adjust", headers=bad,
                    json={"movement_id": str(uuid.uuid4()), "balance_cents": 1})
    assert r.status_code == 401
    assert client.delete(f"/api/accounts/{CASH}", headers=bad).status_code == 401
    assert balances(client) == {"Bank": 123456, "Cash": 0}
