from datetime import datetime, timedelta, timezone

from sqlalchemy import update

from tests.conftest import register, switch_user

FARMER = ("farmer@fairfarm.pk", "Farmer@2026")
BUYER = ("buyer@fairfarm.pk", "Buyer@2026x")
SANA = ("sana@fairfarm.pk", "Buyer@2026x")
OFFICER = ("officer@fairfarm.pk", "Officer@2026")


def open_listing(client, crop="Wheat"):
    return next(l for l in client.get("/market/listings").json() if l["crop"] == crop)


def expire(listing_id):
    """Move a listing's deadline into the past (simulates time passing)."""
    from app import db as dbmod
    from app.models import Listing

    with dbmod.SessionLocal() as db:
        db.execute(update(Listing).where(Listing.id == listing_id).values(ends_at=datetime.now(timezone.utc) - timedelta(seconds=1)))
        db.commit()


def test_buyer_sees_only_open_listings_without_farmer_identity(buyer):
    rows = buyer.get("/market/listings").json()
    assert {r["crop"] for r in rows} == {"Wheat", "Maize", "Potato"}  # sold/expired ones are hidden
    for r in rows:
        assert "farmer" not in r and "farmer_id" not in r and "highest_bid" not in r
    wheat = open_listing(buyer)
    assert wheat["my_bid"] is not None  # Usman already bid on Wheat in the seed


def test_place_change_and_withdraw_bid(buyer):
    maize = open_listing(buyer, "Maize")
    r = buyer.put(f"/market/listings/{maize['id']}/bid", json={"amount": maize["min_price"] + 100})
    assert r.status_code == 200 and r.json()["my_bid"] == maize["min_price"] + 100
    r = buyer.put(f"/market/listings/{maize['id']}/bid", json={"amount": maize["min_price"] + 250})
    assert r.json()["my_bid"] == maize["min_price"] + 250 and r.json()["bid_count"] == maize["bid_count"]  # changed, not duplicated
    assert buyer.delete(f"/market/listings/{maize['id']}/bid").status_code == 204
    assert open_listing(buyer, "Maize")["my_bid"] is None


def test_bid_rules_enforced_on_server(buyer):
    wheat = open_listing(buyer)
    r = buyer.put(f"/market/listings/{wheat['id']}/bid", json={"amount": wheat["min_price"] - 1})
    assert r.status_code == 422 and "at least" in r.json()["detail"]
    assert buyer.put(f"/market/listings/{wheat['id']}/bid", json={"amount": -5}).status_code == 422
    assert buyer.put(f"/market/listings/{wheat['id']}/bid", json={"amount": "abc"}).status_code == 422
    assert buyer.put("/market/listings/99999/bid", json={"amount": 5000}).status_code == 404


def test_bidding_after_deadline_is_rejected(buyer):
    wheat = open_listing(buyer)
    expire(wheat["id"])
    r = buyer.put(f"/market/listings/{wheat['id']}/bid", json={"amount": wheat["min_price"] + 999})
    assert r.status_code == 404  # closed by the server clock, whatever the browser shows


def test_only_verified_buyers_can_bid(client):
    data = register(client, role="buyer", name="New Trader", email="trader@example.pk", cnic="35202-1112223-4").json()
    client.post("/auth/verify-otp", json={"challenge_id": data["challenge_id"], "code": data["dev_otp"]})
    from tests.conftest import login

    login(client, "trader@example.pk", "Strong@Pass1")
    wheat = open_listing(client)
    r = client.put(f"/market/listings/{wheat['id']}/bid", json={"amount": wheat["min_price"]})
    assert r.status_code == 403 and "verified" in r.json()["detail"]


def test_farmer_and_officer_cannot_bid_or_browse(farmer):
    assert farmer.get("/market/listings").status_code == 403
    assert farmer.put("/market/listings/1/bid", json={"amount": 5000}).status_code == 403
    switch_user(farmer, *OFFICER)
    assert farmer.get("/market/my-bids").status_code == 403


def test_other_bids_stay_sealed(buyer):
    wheat = open_listing(buyer)
    mine = next(b for b in buyer.get("/market/my-bids").json() if b["listing_id"] == wheat["id"])
    assert mine["outcome"] == "SEALED" and mine["farmer"] is None
    text = buyer.get("/market/listings").text + buyer.get("/market/my-bids").text
    assert "highest" not in text and "winner" not in text
    # the farmer and the officer see a count, never the amounts, before the deadline
    switch_user(buyer, *FARMER)
    assert next(l for l in buyer.get("/listings/mine").json() if l["id"] == wheat["id"])["highest_bid"] is None
    switch_user(buyer, *OFFICER)
    row = next(l for l in buyer.get("/officer/listings").json() if l["id"] == wheat["id"])
    assert row["bid_count"] == wheat["bid_count"] and row["winning_bid"] is None


def test_highest_valid_bid_wins_and_contacts_are_released(buyer):
    potato = open_listing(buyer, "Potato")
    top = potato["min_price"] + 5000
    buyer.put(f"/market/listings/{potato['id']}/bid", json={"amount": top})
    expire(potato["id"])

    won = next(b for b in buyer.get("/market/my-bids").json() if b["listing_id"] == potato["id"])
    assert won["outcome"] == "WON" and won["farmer"]["name"] == "Ahmed Khan" and won["farmer"]["email"] == "farmer@fairfarm.pk"

    switch_user(buyer, *SANA)
    lost = next(b for b in buyer.get("/market/my-bids").json() if b["listing_id"] == potato["id"])
    assert lost["outcome"] == "LOST" and lost["farmer"] is None  # losers never get the farmer's contact

    switch_user(buyer, *FARMER)
    sold = next(l for l in buyer.get("/listings/mine").json() if l["id"] == potato["id"])
    assert sold["status"] == "SOLD" and sold["highest_bid"] == top and sold["winner"]["name"] == "Usman Ali"


def test_edit_listing_rules(farmer):
    new = farmer.post("/listings", data={
        "crop": "Maize", "quantity": "10", "unit": "40kg (maund)", "grade": "B",
        "min_price": "2500", "district": "Okara", "duration_hours": "24",
    }).json()
    r = farmer.patch(f"/listings/{new['id']}", json={"min_price": 2600, "description": "Updated"})
    assert r.status_code == 200 and r.json()["min_price"] == 2600 and r.json()["description"] == "Updated"
    assert farmer.patch(f"/listings/{new['id']}", json={"min_price": 0}).status_code == 422
    assert farmer.patch(f"/listings/{new['id']}", json={"farmer_id": 2}).status_code == 422  # unknown field
    assert farmer.patch(f"/listings/{new['id']}", json={}).status_code == 422
    # once someone bids, the terms are frozen
    switch_user(farmer, *BUYER)
    farmer.put(f"/market/listings/{new['id']}/bid", json={"amount": 2700})
    switch_user(farmer, *FARMER)
    r = farmer.patch(f"/listings/{new['id']}", json={"min_price": 9999})
    assert r.status_code == 409


def test_buyer_can_register_and_officer_can_verify(client):
    data = register(client, role="buyer", name="Hamza Traders", email="hamza@example.pk", cnic="35202-5550001-1").json()
    v = client.post("/auth/verify-otp", json={"challenge_id": data["challenge_id"], "code": data["dev_otp"]})
    assert v.json()["user"]["role"] == "buyer"
    from tests.conftest import login

    login(client, *OFFICER)
    pending = client.get("/officer/users?role=buyer&status=PENDING_VERIFICATION").json()
    hamza = next(u for u in pending if u["name"] == "Hamza Traders")
    assert client.post(f"/officer/users/{hamza['id']}/verify").json()["status"] == "VERIFIED"


def test_buyer_photo_access(buyer):
    # a buyer may not see photos of a listing they did not win once it is closed
    from app import db as dbmod
    from app.models import Listing

    with dbmod.SessionLocal() as db:
        cotton = db.query(Listing).filter(Listing.crop == "Cotton").one()
    r = buyer.get(f"/listings/{cotton.id}/photo")
    assert r.status_code == 404
