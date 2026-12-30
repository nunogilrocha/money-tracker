import sys
import time
from pathlib import Path

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import create_app  # noqa: E402
from config import Settings  # noqa: E402
from database import to_cents  # noqa: E402

KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
OTHER_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
TEAM, AUD = "team.example.com", "app-aud"
SEED = """
[[accounts]]
name = "Bank"
type = "bank"
starting_balance = 1234.56
[[accounts]]
name = "Cash"
type = "cash"
[expense_categories]
"Food" = ["Groceries", "Eating out"]
[income_categories]
"Income" = ["Salary"]
"""


@pytest.fixture
def make_client(tmp_path, monkeypatch):
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("PAGE %APP_NAME%")
    (dist / "assets" / "a.js").write_text("SCRIPT")
    (dist / "sw.js").write_text("WORKER")
    (tmp_path / "secret.txt").write_text("SECRET")
    (tmp_path / "seed.toml").write_text(SEED)
    monkeypatch.setattr(
        jwt.PyJWKClient, "get_signing_key_from_jwt",
        lambda self, token: type("K", (), {"key": KEY.public_key()})(),
    )

    def make(team=TEAM, aud=AUD, dev=""):
        return TestClient(create_app(Settings(
            app_name="Test App", db_file=tmp_path / "test.db", seed_file=tmp_path / "seed.toml",
            access_team_domain=team, access_aud=aud, dev_user_email=dev,
        ), dist))
    return make


def token(key=KEY, **changes):
    claims = {"email": "a@example.com", "aud": [AUD], "iss": f"https://{TEAM}",
              "exp": time.time() + 60, **changes}
    return {"Cf-Access-Jwt-Assertion": jwt.encode(claims, key, algorithm="RS256")}


def test_valid_login(make_client):
    with make_client() as c:
        assert c.get("/api/me", headers=token()).json() == {
            "email": "a@example.com", "app_name": "Test App"}


@pytest.mark.parametrize("headers", [
    {},
    {"Cf-Access-Jwt-Assertion": "nonsense"},
    {"Cf-Access-Authenticated-User-Email": "a@example.com"},
    token(OTHER_KEY),
    token(aud=["another-app"]),
    token(iss="https://evil.example.com"),
    token(exp=time.time() - 60),
])
@pytest.mark.parametrize("path", ["/api/me", "/api/accounts", "/api/categories", "/api/nope"])
def test_bad_login_is_refused(make_client, headers, path):
    with make_client() as c:
        assert c.get(path, headers=headers).status_code == 401


def test_refuses_everyone_when_not_configured(make_client):
    with make_client(team="", aud="") as c:
        assert c.get("/api/accounts", headers=token()).status_code == 401


def test_dev_user_only_works_locally_and_without_access(make_client):
    with make_client(team="", aud="", dev="dev@example.com") as c:
        assert c.get("/api/me").json()["email"] == "dev@example.com"
        assert c.get("/api/me", headers={"CF-Ray": "x"}).status_code == 401
    with make_client(dev="dev@example.com") as c:
        assert c.get("/api/me").status_code == 401


def test_seed_is_loaded_once(make_client):
    for _ in range(2):
        with make_client() as c:
            accounts = c.get("/api/accounts", headers=token()).json()
            assert [(a["name"], a["balance_cents"]) for a in accounts] == [
                ("Bank", 123456), ("Cash", 0)]
            categories = c.get("/api/categories", headers=token()).json()
            assert [x["name"] for x in categories] == ["Groceries", "Eating out", "Salary"]


@pytest.mark.parametrize("path", [
    "/..%2fsecret.txt", "/%2e%2e/secret.txt", "/assets/..%2f..%2fsecret.txt",
    "/public/..%2f..%2fsecret.txt", "/%00", "/docs", "/openapi.json",
])
def test_files_outside_dist_are_never_served(make_client, tmp_path, path):
    with make_client() as c:
        for p in (path, f"/{tmp_path}/secret.txt", f"/%2f{str(tmp_path)[1:]}/secret.txt"):
            r = c.get("http://testserver" + p)
            assert r.status_code in (200, 404) and "SECRET" not in r.text
            assert r.status_code == 404 or r.text == "PAGE Test App"


def test_frontend_and_manifest(make_client):
    with make_client() as c:
        assert c.get("/").text == "PAGE Test App"
        assert c.get("/assets/a.js").text == "SCRIPT"
        assert "immutable" in c.get("/assets/a.js").headers["cache-control"]
        # A stale service worker would keep phones on an old version.
        assert c.get("/sw.js").text == "WORKER"
        assert c.get("/sw.js").headers["cache-control"] == "no-cache"
        assert c.get("/assets/missing.js").status_code == 404
        assert c.get("/public/manifest.webmanifest").json()["name"] == "Test App"


def test_to_cents():
    assert to_cents("0.29") == 29
    assert to_cents(50000) == 5000000
    with pytest.raises(ValueError):
        to_cents("1.234")
