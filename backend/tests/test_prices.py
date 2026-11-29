import pytest
from sqlalchemy import text


def test_latest_prices_are_public(client):
    rows = client.get("/prices/latest").json()
    assert {r["crop"] for r in rows} == {"Wheat", "Rice (Basmati)", "Cotton", "Sugarcane", "Maize", "Potato"}
    wheat = next(r for r in rows if r["crop"] == "Wheat")
    assert wheat["districts"] == 3 and wheat["previous"] and wheat["change_pct"] is not None


def test_history_filters(client):
    rows = client.get("/prices/history?crop=Wheat&district=Lahore").json()
    assert len(rows) == 8 and all(r["crop"] == "Wheat" and r["district"] == "Lahore" for r in rows)
    assert rows[0]["published_at"] >= rows[-1]["published_at"]  # newest first
    assert client.get("/prices/history?crop=' OR 1=1 --").json() == []
    assert client.get("/prices/history?limit=100000").status_code == 422


def test_officer_publishes_price_and_latest_updates(officer):
    before = next(r for r in officer.get("/prices/latest").json() if r["crop"] == "Maize")
    r = officer.post("/prices", json={"crop": "Maize", "district": "Okara", "price": 3000, "note": "New district"})
    assert r.status_code == 201, r.text
    assert r.json()["published_by"] == "Tariq Mahmood"
    after = next(r for r in officer.get("/prices/latest").json() if r["crop"] == "Maize")
    assert after["districts"] == 4 and after["previous"] == before["price"]


def test_farmer_cannot_publish(farmer):
    r = farmer.post("/prices", json={"crop": "Wheat", "district": "Lahore", "price": 1})
    assert r.status_code == 403


def test_price_validation(officer):
    r = officer.post("/prices", json={"crop": "Gold", "district": "Mars", "price": 10})
    assert r.status_code == 422 and set(r.json()["fields"]) == {"crop", "district", "price"}


def test_no_edit_or_delete_routes(officer):
    pid = officer.get("/prices/history?limit=1").json()[0]["id"]
    assert officer.put(f"/prices/{pid}", json={"price": 1}).status_code in (404, 405)
    assert officer.delete(f"/prices/{pid}").status_code in (404, 405)


def test_database_blocks_tampering_with_history(officer):  # officer login writes an audit row
    from app import db as dbmod

    with dbmod.engine.begin() as conn:
        with pytest.raises(Exception, match="append-only"):
            conn.execute(text("UPDATE price_entries SET price = 1"))
    with dbmod.engine.begin() as conn:
        with pytest.raises(Exception, match="append-only"):
            conn.execute(text("DELETE FROM price_entries"))
    with dbmod.engine.begin() as conn:
        with pytest.raises(Exception, match="append-only"):
            conn.execute(text("DELETE FROM audit_log"))
