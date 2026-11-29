from datetime import datetime, timezone

from tests.conftest import login, png_bytes, register

GOOD = {
    "crop": "Wheat", "quantity": "50", "unit": "40kg (maund)", "grade": "A",
    "min_price": "3800", "district": "Lahore", "duration_hours": "24", "description": "Fresh harvest",
}


def create(client, photo=None, **overrides):
    files = {"photo": photo} if photo else None
    return client.post("/listings", data={**GOOD, **overrides}, files=files)


def test_seeded_listings_show_bid_count_but_not_amounts(farmer):
    rows = farmer.get("/listings/mine").json()
    assert len(rows) == 5
    open_wheat = next(r for r in rows if r["crop"] == "Wheat")
    assert open_wheat["bid_count"] == 2 and open_wheat["highest_bid"] is None and open_wheat["winner"] is None  # sealed
    sold_cotton = next(r for r in rows if r["crop"] == "Cotton")
    assert sold_cotton["status"] == "SOLD" and sold_cotton["highest_bid"] >= 8300  # revealed after deadline
    assert sold_cotton["winner"]["email"].endswith("@fairfarm.pk")  # buyer contact released after the sale
    rice = next(r for r in rows if r["crop"] == "Rice (Basmati)")
    assert rice["status"] == "EXPIRED" and rice["highest_bid"] is None


def test_create_listing_with_photo(farmer):
    r = create(farmer, photo=("wheat.png", png_bytes(), "image/png"))
    assert r.status_code == 201, r.text
    data = r.json()
    assert data["has_photo"] and data["bid_count"] == 0 and data["status"] == "OPEN"
    # deadline set by the server: ~24h from now regardless of what the browser thinks
    hours = (datetime.fromisoformat(data["ends_at"]) - datetime.now(timezone.utc)).total_seconds() / 3600
    assert 23.9 < hours <= 24
    photo = farmer.get(f"/listings/{data['id']}/photo")
    assert photo.status_code == 200 and photo.headers["content-type"] == "image/png"
    assert farmer.get("/listings/mine").json()[0]["id"] == data["id"]


def test_listing_validation(farmer):
    r = create(farmer, crop="Gold", quantity="0", unit="kg", grade="Z", min_price="-5", district="Mars", duration_hours="5")
    assert r.status_code == 422
    assert set(r.json()["fields"]) == {"crop", "quantity", "unit", "grade", "min_price", "district", "duration_hours"}
    assert create(farmer, description="x" * 700).status_code == 422


def test_listing_rejects_bad_photo(farmer):
    assert create(farmer, photo=("a.gif", b"GIF89a", "image/gif")).status_code == 422
    assert create(farmer, photo=("a.jpg", b"not really a jpeg", "image/jpeg")).status_code == 422


def test_xss_payload_is_stored_as_plain_text(farmer):
    payload = '<img src=x onerror="alert(1)"><script>alert(2)</script>'
    r = create(farmer, description=payload)
    assert r.status_code == 201
    # returned as JSON text, exactly as typed; the frontend renders it as text, never as HTML
    assert r.json()["description"] == payload
    assert r.headers["content-type"].startswith("application/json")


def test_officer_and_anonymous_cannot_create(officer):
    assert create(officer).status_code == 403
    officer.post("/auth/logout")
    officer.cookies.clear()
    assert create(officer).status_code == 401


def test_pending_farmer_cannot_create(client):
    login(client, "rashid@fairfarm.pk", "Farmer@2026")  # Mohammad Rashid, pending
    r = create(client)
    assert r.status_code == 403 and "verified" in r.json()["detail"]


def test_idor_other_farmers_listing_is_404(client):
    # A second verified farmer tries to read and cancel Ahmed's listing by id
    data = register(client).json()
    client.post("/auth/verify-otp", json={"challenge_id": data["challenge_id"], "code": data["dev_otp"]})
    login(client, "officer@fairfarm.pk", "Officer@2026")
    zahid = next(r for r in client.get("/officer/users?role=farmer&status=PENDING_VERIFICATION").json() if r["name"] == "Zahid Iqbal")
    client.post(f"/officer/users/{zahid['id']}/verify")
    client.post("/auth/logout")
    client.cookies.clear()
    login(client, "zahid@example.pk", "Strong@Pass1")
    for listing_id in (1, 2, 3):
        assert client.get(f"/listings/{listing_id}").status_code == 404
        assert client.post(f"/listings/{listing_id}/cancel").status_code == 404
        assert client.get(f"/listings/{listing_id}/photo").status_code == 404
    assert client.get("/listings/mine").json() == []


def test_cancel_rules(farmer):
    new = create(farmer).json()
    assert farmer.post(f"/listings/{new['id']}/cancel").json()["status"] == "CANCELLED"
    assert farmer.post(f"/listings/{new['id']}/cancel").status_code == 409  # already cancelled
    wheat = next(r for r in farmer.get("/listings/mine").json() if r["crop"] == "Wheat" and r["bid_count"])
    assert farmer.post(f"/listings/{wheat['id']}/cancel").status_code == 409  # has bids


def test_extra_form_field_cannot_set_owner_or_deadline(farmer):
    r = create(farmer, farmer_id="2", ends_at="2099-01-01T00:00:00Z", status="SOLD")
    assert r.status_code == 201
    assert r.json()["status"] == "OPEN"
    assert r.json()["ends_at"] < "2099"
