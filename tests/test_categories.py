import pytest
from test_app import make_client, token  # noqa: F401
from test_movements import EATING_OUT, GROCERIES, SALARY, client, items, save  # noqa: F401


def categories(client, kind="expense"):  # noqa: F811
    return [c for c in client.get("/api/categories").json() if c["kind"] == kind]


def names(client):  # noqa: F811
    return [c["name"] for c in categories(client)]


def update(client, category_id, **changes):  # noqa: F811
    body = {"name": "New", "group_name": "Food", "hidden": False, **changes}
    return client.put(f"/api/categories/{category_id}", json=body)


def test_create_goes_last(client):  # noqa: F811
    r = client.post("/api/categories", json={"kind": "expense", "name": " Gifts ", "group_name": "Giving"})
    assert r.status_code == 201
    assert names(client) == ["Groceries", "Eating out", "Gifts"]


def test_rename_keeps_expenses(client):  # noqa: F811
    save(client)
    assert update(client, GROCERIES, name="Food shop").status_code == 204
    assert items(client)[0]["category"] == "Food shop"


@pytest.mark.parametrize("name", ["eating OUT", " Éating out "])
def test_duplicate_names_are_refused(client, name):  # noqa: F811
    assert update(client, GROCERIES, name=name).status_code == 409
    assert client.post("/api/categories", json={
        "kind": "expense", "name": name, "group_name": "x"}).status_code == 409
    assert update(client, EATING_OUT, name=name).status_code == 204


def test_hide_keeps_history_and_removes_suggestion(client):  # noqa: F811
    save(client)
    assert update(client, GROCERIES, name="Groceries", hidden=True).status_code == 204
    assert [c["hidden"] for c in categories(client)] == [True, False]
    assert len(items(client)) == 1
    assert client.get("/api/summary?period=2027-01").json()["total_cents"] == 1250
    assert client.get("/api/suggestions").json() == []
    assert update(client, EATING_OUT, name="Eating out", hidden=True).json()["detail"] == "last_one"


def test_merge_moves_expenses(client):  # noqa: F811
    save(client)
    save(client, category_id=EATING_OUT)
    assert client.post(f"/api/categories/{GROCERIES}/merge", json={"into_id": EATING_OUT}).status_code == 204
    assert [(c["name"], c["used"]) for c in categories(client)] == [("Eating out", 2)]
    assert client.get("/api/summary?period=2027-01").json()["total_cents"] == 2500


@pytest.mark.parametrize("into", [GROCERIES, SALARY, 99])
def test_bad_merges_are_refused(client, into):  # noqa: F811
    save(client)
    r = client.post(f"/api/categories/{GROCERIES}/merge", json={"into_id": into})
    assert r.status_code in (404, 422)
    assert categories(client)[0]["used"] == 1


def test_delete_only_when_unused(client):  # noqa: F811
    save(client)
    assert client.delete(f"/api/categories/{GROCERIES}").json()["detail"] == "in_use"
    assert client.delete(f"/api/categories/{EATING_OUT}").status_code == 204
    assert client.delete(f"/api/categories/{SALARY}").json()["detail"] == "last_one"


def test_order(client):  # noqa: F811
    assert client.put("/api/categories/order", json={"ids": [EATING_OUT, GROCERIES]}).status_code == 204
    assert names(client) == ["Eating out", "Groceries"]


def test_login_is_required(client):  # noqa: F811
    bad = {"Cf-Access-Jwt-Assertion": "nonsense"}
    assert client.delete(f"/api/categories/{EATING_OUT}", headers=bad).status_code == 401
    assert client.post(f"/api/categories/{GROCERIES}/merge", json={"into_id": 2}, headers=bad).status_code == 401
    assert len(names(client)) == 2


def test_rename_group(client):  # noqa: F811
    def rename(name, new_name):
        return client.put("/api/categories/group",
                          json={"kind": "expense", "name": name, "new_name": new_name})

    def groups():
        return [c["group_name"] for c in categories(client)]

    update(client, GROCERIES, name="Groceries", group_name="Food", hidden=True)
    update(client, EATING_OUT, name="Eating out", group_name="Food")
    client.post("/api/categories", json={"kind": "expense", "name": "Gifts", "group_name": "Giving"})
    income = [c["group_name"] for c in categories(client, "income")]
    assert rename("Food", " Meals ").status_code == 204
    assert groups() == ["Meals", "Meals", "Giving"]
    assert rename("Meals", "meals").status_code == 204  # only the capitals change
    assert rename("meals", "GIVING").json()["detail"] == "name_taken"
    assert rename("Food", "Other").status_code == 404
    assert rename("meals", " ").status_code == 422
    assert groups() == ["meals", "meals", "Giving"]
    assert [c["group_name"] for c in categories(client, "income")] == income
