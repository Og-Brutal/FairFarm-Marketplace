"""The lockout gets longer each time an account is re-locked (progressive backoff)."""
import re

from app.models import LoginThrottle


def _wait_seconds(resp):
    return int(re.search(r"in (\d+) seconds", resp.json()["detail"]).group(1))


def lock_once(client):
    """Drive one account to a lock and return the 429 response."""
    for _ in range(5):
        client.post("/auth/login", json={"identifier": "farmer@fairfarm.pk", "password": "bad"})
    return client.post("/auth/login", json={"identifier": "farmer@fairfarm.pk", "password": "bad"})


def _clear_lock(client):
    """Remove the time lock (keep lock_count) so we can trigger the next lock immediately."""
    from app import db as dbmod

    with dbmod.SessionLocal() as s:
        row = s.query(LoginThrottle).first()
        row.locked_until = None
        row.failures = 0
        s.commit()


def test_each_lock_lasts_longer_than_the_previous(client):
    first = lock_once(client)
    assert first.status_code == 429
    w1 = _wait_seconds(first)
    assert 55 <= w1 <= 61  # first lock ≈ 60 s

    _clear_lock(client)
    second = lock_once(client)
    w2 = _wait_seconds(second)
    assert w2 > w1 and w2 >= 290  # second lock ≈ 5 min

    _clear_lock(client)
    third = lock_once(client)
    assert _wait_seconds(third) >= 890  # third lock ≈ 15 min


def test_successful_login_clears_the_escalation(client):
    # lock, then wait it out by clearing the time lock, then log in correctly
    lock_once(client)
    _clear_lock(client)
    ok = client.post("/auth/login", json={"identifier": "farmer@fairfarm.pk", "password": "Farmer@2026"})
    assert ok.status_code == 200
    # the throttle row is gone, so a fresh lock starts again at 60 s
    again = lock_once(client)
    assert 55 <= _wait_seconds(again) <= 61
