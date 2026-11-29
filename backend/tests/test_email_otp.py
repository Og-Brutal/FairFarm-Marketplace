import re

import pytest

from tests.conftest import register, start_registration


@pytest.fixture()
def outbox(monkeypatch):
    """Capture emails instead of talking to a real SMTP server."""
    from app import mailer
    from app.config import get_settings

    s = get_settings()
    monkeypatch.setattr(s, "smtp_host", "smtp.test")
    monkeypatch.setattr(s, "smtp_from", "noreply@fairfarm.test")
    sent = []
    monkeypatch.setattr(mailer, "_send", lambda msg: sent.append(msg))
    return sent


def _code(msg):
    return re.search(r"\b(\d{6})\b", msg.get_body(("plain",)).get_content()).group(1)


def test_registration_code_is_emailed_and_works(client, outbox):
    data = start_registration(client, email="newfarmer@example.pk")
    assert len(outbox) == 1
    msg = outbox[0]
    assert msg["To"] == "newfarmer@example.pk" and "Your FairFarm code" in msg["Subject"]
    code = _code(msg)
    assert code == data["dev_otp"]  # dev also shows it on screen; production does not
    v = client.post("/auth/verify-otp", json={"challenge_id": data["challenge_id"], "code": code})
    assert v.status_code == 200


def test_verified_login_sends_no_email(client, outbox):
    r = client.post("/auth/login", json={"identifier": "farmer@fairfarm.pk", "password": "Farmer@2026"})
    assert r.status_code == 200 and r.json()["otp_required"] is False and outbox == []


def test_registration_code_is_emailed(client, outbox):
    r = register(client, email="newfarmer@example.pk")
    assert r.status_code == 201
    assert outbox[0]["To"] == "newfarmer@example.pk" and "verify your new FairFarm account" in outbox[0].get_body(("plain",)).get_content()


def test_resend_emails_a_new_code(client, outbox, monkeypatch):
    from app.routers import auth

    r = start_registration(client)
    monkeypatch.setattr(auth.get_settings(), "otp_resend_seconds", 0)
    client.post("/auth/resend-otp", json={"challenge_id": r["challenge_id"]})
    assert len(outbox) == 2 and _code(outbox[1]) != "" and outbox[1]["To"] == "zahid@example.pk"


def test_name_in_email_html_is_escaped(client, outbox):
    from app import mailer

    mailer.send_otp_email("x@example.pk", "<b>Ahmed</b>", "123456", "login")
    html = outbox[-1].get_body(("html",)).get_content()
    assert "<b>Ahmed</b>" not in html and "&lt;b&gt;Ahmed&lt;/b&gt;" in html


def test_production_without_mail_server_fails_safely(client, monkeypatch):
    from app import mailer
    from app.config import Settings
    from app.routers import auth

    prod = Settings(_env_file=None, env="production", jwt_secret="x" * 48)
    monkeypatch.setattr(auth, "get_settings", lambda: prod)
    monkeypatch.setattr(mailer, "get_settings", lambda: prod)
    # a registration whose code can't be delivered is not saved
    r = register(client, email="ghost@example.pk")
    assert r.status_code == 503
    monkeypatch.undo()
    assert register(client, email="ghost@example.pk").status_code == 201


def test_production_never_returns_code_in_response(client, outbox, monkeypatch):
    from app import mailer
    from app.config import Settings
    from app.routers import auth

    prod = Settings(_env_file=None, env="production", jwt_secret="x" * 48, smtp_host="smtp.test", smtp_from="noreply@fairfarm.test")
    monkeypatch.setattr(auth, "get_settings", lambda: prod)
    monkeypatch.setattr(mailer, "get_settings", lambda: prod)
    r = register(client, email="prod@example.pk")
    assert r.status_code == 201 and r.json()["dev_otp"] is None and len(outbox) == 1
