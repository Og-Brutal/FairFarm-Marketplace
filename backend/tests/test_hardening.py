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
    token = jwt.encode({"sub": "1", "role": "farmer", "ver": 0, "iat": past - timedelta(minutes=30), "exp": past}, s.jwt_secret, algorithm="HS256")
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401


def test_token_role_claim_is_not_trusted(client):
    """A valid token for the farmer with role forged to 'officer' still can't use officer routes,
    because the role is read from the database, not from the token."""
    from app.config import get_settings

    s = get_settings()
    now = datetime.now(timezone.utc)
    token = jwt.encode({"sub": "1", "role": "officer", "ver": 0, "iat": now, "exp": now + timedelta(minutes=5)}, s.jwt_secret, algorithm="HS256")
    assert client.get("/officer/users", headers={"Authorization": f"Bearer {token}"}).status_code == 403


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

    prod = Settings(_env_file=None, env="production", jwt_secret="x" * 48)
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


# ---- Final Activity 8: regression tests for the weaknesses found by the security probe ----


def test_logout_revokes_copied_token(client):
    from tests.conftest import login

    login(client, "farmer@fairfarm.pk", "Farmer@2026")
    stolen = client.cookies.get("ff_token")
    assert client.post("/auth/logout").status_code == 204
    client.cookies.clear()
    r = client.get("/auth/me", headers={"Authorization": f"Bearer {stolen}"})
    assert r.status_code == 401
    # a fresh login works again
    login(client, "farmer@fairfarm.pk", "Farmer@2026")
    assert client.get("/auth/me").status_code == 200


def test_token_without_version_is_rejected(client):
    from app.config import get_settings

    now = datetime.now(timezone.utc)
    old_style = jwt.encode({"sub": "1", "role": "farmer", "iat": now, "exp": now + timedelta(minutes=5)}, get_settings().jwt_secret, algorithm="HS256")
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {old_style}"}).status_code == 401


def test_lockout_counts_per_account_not_per_identifier(client):
    for _ in range(5):
        client.post("/auth/login", json={"identifier": "farmer@fairfarm.pk", "password": "wrong-pass"})
    r = client.post("/auth/login", json={"identifier": "FARMER@fairfarm.pk", "password": "Farmer@2026"})
    assert r.status_code == 429


def test_uploaded_photo_has_gps_and_exif_removed(farmer):
    import io

    from PIL import Image

    img = Image.new("RGB", (40, 30), (10, 120, 30))
    exif = Image.Exif()
    exif[0x010F] = "PhoneMaker"
    gps = exif.get_ifd(0x8825)
    gps[1], gps[2] = "N", (31.0, 25.0, 12.0)
    buf = io.BytesIO()
    img.save(buf, "JPEG", exif=exif)
    data = {"crop": "Wheat", "quantity": "5", "unit": "40kg (maund)", "grade": "A",
            "min_price": "3800", "district": "Lahore", "duration_hours": "24"}
    r = farmer.post("/listings", data=data, files={"photo": ("farm.jpg", buf.getvalue(), "image/jpeg")})
    assert r.status_code == 201
    served = farmer.get(f"/listings/{r.json()['id']}/photo").content
    with Image.open(io.BytesIO(served)) as out:
        assert out.size == (40, 30)
        exif_out = out.getexif()
        assert not exif_out.get_ifd(0x8825) and 0x010F not in exif_out


def test_decompression_bomb_rejected(farmer):
    import io

    from PIL import Image

    buf = io.BytesIO()
    Image.new("1", (6000, 6000)).save(buf, "PNG")  # tiny file, 36 megapixels
    data = {"crop": "Wheat", "quantity": "5", "unit": "40kg (maund)", "grade": "A",
            "min_price": "3800", "district": "Lahore", "duration_hours": "24"}
    r = farmer.post("/listings", data=data, files={"photo": ("bomb.png", buf.getvalue(), "image/png")})
    assert r.status_code == 422


def test_health_reports_database_status(client, monkeypatch):
    assert client.get("/health").json() == {"status": "ok", "database": "ok"}
    from app import db as dbmod

    class Broken:
        def connect(self):
            raise RuntimeError("disk I/O error")

    monkeypatch.setattr(dbmod, "engine", Broken())
    r = client.get("/health")
    assert r.status_code == 503 and r.json()["database"] == "down" and "disk" not in r.text


def test_backup_script_creates_verified_copy(tmp_path):
    import sqlite3

    from scripts.backup_db import main

    db = tmp_path / "live.db"
    with sqlite3.connect(db) as c:
        c.execute("create table t(x)")
        c.execute("insert into t values (42)")
    out = main(db, tmp_path / "backups")
    with sqlite3.connect(out) as c:
        assert c.execute("select x from t").fetchone()[0] == 42
