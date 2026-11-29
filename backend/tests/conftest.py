import os
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

# Isolated settings for tests (set before the app is imported).
os.environ["ENV"] = "development"
os.environ["JWT_SECRET"] = "test-secret-" + "x" * 40
os.environ["DATABASE_URL"] = "sqlite:///:memory:"
# Never use the real mail server from backend/.env in tests
for _k in ("SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD", "SMTP_FROM"):
    os.environ[_k] = ""


@pytest.fixture()
def client(tmp_path, monkeypatch):
    from fastapi.testclient import TestClient
    from sqlalchemy.orm import sessionmaker

    from app import db as dbmod
    from app.main import app

    engine = dbmod.make_engine(f"sqlite:///{tmp_path / 'test.db'}")
    TestSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    monkeypatch.setattr(dbmod, "engine", engine)
    monkeypatch.setattr(dbmod, "SessionLocal", TestSession)
    import app.main as mainmod
    import app.uploads as uploads

    monkeypatch.setattr(uploads, "UPLOAD_DIR", tmp_path / "uploads")


    def override_db():
        db = TestSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[dbmod.get_db] = override_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def login(client, identifier, password):
    """Password sign-in; if the email is still unverified, finish the emailed code step."""
    r = client.post("/auth/login", json={"identifier": identifier, "password": password})
    assert r.status_code == 200, r.text
    data = r.json()
    if data["otp_required"]:
        r = client.post("/auth/verify-otp", json={"challenge_id": data["challenge_id"], "code": data["dev_otp"]})
        assert r.status_code == 200, r.text
    return r


def start_registration(client, **overrides):
    """Register and return the email-verification challenge (with the dev code)."""
    r = register(client, **overrides)
    assert r.status_code == 201, r.text
    return r.json()


@pytest.fixture()
def farmer(client):
    login(client, "farmer@fairfarm.pk", "Farmer@2026")
    return client


@pytest.fixture()
def officer(client):
    login(client, "officer@fairfarm.pk", "Officer@2026")
    return client


def png_bytes(size=(8, 8)):
    import io

    from PIL import Image

    buf = io.BytesIO()
    Image.new("RGB", size, (120, 160, 90)).save(buf, "PNG")
    return buf.getvalue()


def register(client, photo=None, **overrides):
    data = {
        "name": "Zahid Iqbal", "email": "zahid@example.pk", "cnic": "35202-7654321-3",
        "district": "Lahore", "password": "Strong@Pass1", **overrides,
    }
    files = {"cnic_photo": photo or ("cnic.png", png_bytes(), "image/png")}
    return client.post("/auth/register", data=data, files=files)


@pytest.fixture()
def buyer(client):
    login(client, "buyer@fairfarm.pk", "Buyer@2026x")
    return client


def switch_user(client, identifier, password):
    client.post("/auth/logout")
    client.cookies.clear()
    login(client, identifier, password)
