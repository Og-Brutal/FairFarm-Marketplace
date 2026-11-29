from datetime import datetime, timedelta, timezone

import jwt

from tests.conftest import register


def test_security_headers_on_every_response(client):
    for r in (client.get("/health"), client.get("/auth/me"), client.get("/prices/latest")):
        assert r.headers["x-content-type-options"] == "nosniff"
        assert r.headers["x-frame-options"] == "DENY"
        assert "default-src 'none'" in r.headers["content-security-policy"]
        assert r.headers["cache-control"] == "no-store"


def test_cross_site_post_is_blocked(client):
    body = {"identifier": "farmer@fairfarm.pk", "password": "Farmer@2026"}
    evil = client.post("/auth/login", json=body, headers={"Origin": "https://evil.example"})
    assert evil.status_code == 403 and evil.json()["detail"] == "Cross-site request blocked."
    evil_ref = client.post("/auth/login", json=body, headers={"Referer": "https://evil.example/page"})
    assert evil_ref.status_code == 403
    ok = client.post("/auth/login", json=body, headers={"Origin": "http://localhost:3000"})
    assert ok.status_code == 200


def test_cross_site_get_is_not_blocked(client):
    # reads have no side effects; public data stays public
    assert client.get("/prices/latest", headers={"Origin": "https://evil.example"}).status_code == 200


def test_oversized_request_rejected_before_processing(farmer):
    big = b"x" * (3 * 1024 * 1024 + 1)
    r = farmer.post("/listings", content=big, headers={"Content-Type": "application/octet-stream"})
    assert r.status_code == 413


def test_expired_token_is_rejected(client):
    from app.config import get_settings

    s = get_settings()
    past = datetime.now(timezone.utc) - timedelta(minutes=1)
    token = jwt.encode({"sub": "1", "role": "farmer", "iat": past - timedelta(minutes=30), "exp": past}, s.jwt_secret, algorithm="HS256")
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401


def test_token_role_claim_is_not_trusted(client):
    """A valid token for the farmer with role forged to 'officer' still can't use officer routes,
    because the role is read from the database, not from the token."""
    from app.config import get_settings

    s = get_settings()
    now = datetime.now(timezone.utc)
    token = jwt.encode({"sub": "1", "role": "officer", "iat": now, "exp": now + timedelta(minutes=5)}, s.jwt_secret, algorithm="HS256")
    assert client.get("/officer/farmers", headers={"Authorization": f"Bearer {token}"}).status_code == 403


def test_common_password_rejected(client):
    r = register(client, password="Pakistan@123")
    assert r.status_code == 422 and "too common" in r.json()["fields"]["password"]


def test_errors_do_not_leak_internals(client):
    r = client.post("/auth/login", content=b"{not json", headers={"Content-Type": "application/json"})
    assert r.status_code == 422
    assert "Traceback" not in r.text and "sqlalchemy" not in r.text.lower()
    assert client.get("/does-not-exist").json() == {"detail": "Not Found"}


def test_production_hides_demo_accounts_and_dev_otp(client, monkeypatch):
    from app.config import Settings
    from app.routers import auth

    prod = Settings(env="production", jwt_secret="x" * 48)
    monkeypatch.setattr(auth, "get_settings", lambda: prod)
    assert client.get("/auth/demo-accounts").status_code == 404
    r = client.post("/auth/login", json={"identifier": "farmer@fairfarm.pk", "password": "Farmer@2026"})
    assert r.status_code == 200 and r.json()["dev_otp"] is None


def test_production_requires_jwt_secret(monkeypatch):
    import pytest

    from app import config

    monkeypatch.setenv("ENV", "production")
    monkeypatch.setenv("JWT_SECRET", "")
    config.get_settings.cache_clear()
    try:
        with pytest.raises(RuntimeError, match="JWT_SECRET"):
            config.get_settings()
    finally:
        monkeypatch.undo()
        config.get_settings.cache_clear()
