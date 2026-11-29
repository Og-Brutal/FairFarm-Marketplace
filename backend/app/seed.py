"""Development seed data. Each part runs only when its table is empty, and never in production."""

import random
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .config import get_settings
from .models import Bid, Listing, PriceEntry, User
from .security import hash_password

# Latest reference price per crop (PKR / 40kg) and its weekly drift for the seed history
BASE_PRICES = {
    "Wheat": (3900, 35), "Rice (Basmati)": (9800, -60), "Cotton": (8450, 45),
    "Sugarcane": (475, 2), "Maize": (2650, 30), "Potato": (2200, -50),
}
SEED_DISTRICTS = {"Faisalabad": 0, "Lahore": 1.5, "Multan": -2}  # % offset per district
WEEKS = 8


def _seed_users(db: Session) -> None:
    s = get_settings()
    farmer_pw = hash_password(s.seed_farmer_password)
    db.add_all([
        User(name="Ahmed Khan", phone="03001234567", email="farmer@fairfarm.pk", cnic="35202-1234567-1",
             district="Faisalabad", role="farmer", status="VERIFIED", phone_verified=True, password_hash=farmer_pw),
        User(name="Tariq Mahmood", phone="03219988776", email="officer@fairfarm.pk", cnic="35201-5554321-9",
             district="Faisalabad", role="officer", status="VERIFIED", phone_verified=True,
             password_hash=hash_password(s.seed_officer_password)),
        User(name="Mohammad Rashid", phone="03019876543", email=None, cnic="36302-9876543-5",
             district="Multan", role="farmer", status="PENDING_VERIFICATION", phone_verified=True, password_hash=farmer_pw),
        User(name="Bilal Ahmed", phone="03334567890", email=None, cnic="35401-2468135-7",
             district="Okara", role="farmer", status="PENDING_VERIFICATION", phone_verified=True, password_hash=farmer_pw),
    ])
    db.commit()
    _seed_buyers(db)


def _seed_buyers(db: Session) -> None:
    s = get_settings()
    buyer_pw = hash_password(s.seed_buyer_password)
    db.add_all([
        User(name="Usman Ali", phone="03451234567", email="buyer@fairfarm.pk", cnic="35202-3344556-7",
             district="Lahore", role="buyer", status="VERIFIED", phone_verified=True, password_hash=buyer_pw),
        User(name="Sana Rafiq", phone="03111222333", email=None, cnic="34101-1122334-6",
             district="Faisalabad", role="buyer", status="VERIFIED", phone_verified=True, password_hash=buyer_pw),
        User(name="Kamran Shah", phone="03007654321", email=None, cnic="36103-5566778-9",
             district="Multan", role="buyer", status="VERIFIED", phone_verified=True, password_hash=buyer_pw),
        User(name="Nadia Hussain", phone="03229876543", email=None, cnic="35404-9988776-2",
             district="Sahiwal", role="buyer", status="PENDING_VERIFICATION", phone_verified=True, password_hash=buyer_pw),
    ])
    db.commit()


def _seed_prices(db: Session, officer: User) -> None:
    now = datetime.now(timezone.utc)
    rng = random.Random(42)
    entries = []
    for week in range(WEEKS - 1, -1, -1):  # oldest first, so ids grow with time
        when = now - timedelta(days=7 * week, hours=rng.randint(0, 5))
        for crop, (latest, drift) in BASE_PRICES.items():
            base = latest - drift * week
            for district, pct in SEED_DISTRICTS.items():
                noise = rng.uniform(-0.6, 0.6)
                price = round(base * (1 + (pct + noise) / 100))
                entries.append(PriceEntry(crop=crop, district=district, price=price, note="Weekly mandi rate",
                                          published_by=officer.id, published_at=when))
    db.add_all(entries)
    db.commit()


def _seed_listings(db: Session, farmer: User) -> None:
    now = datetime.now(timezone.utc)
    rng = random.Random(7)
    buyers = list(db.scalars(select(User).where(User.role == "buyer", User.status == "VERIFIED").order_by(User.id)))
    rows = [
        # crop, qty, unit, grade, min_price, district, hours until deadline, number of bids, description
        ("Wheat", 120, "40kg (maund)", "A", 3850, "Faisalabad", 26, 2, "Clean, dry wheat from this season. Stored in a covered godown."),
        ("Maize", 80, "40kg (maund)", "B", 2550, "Okara", 0.8, 2, "Yellow maize, machine-shelled."),
        ("Potato", 40, "100kg bag", "A", 5200, "Sahiwal", 5, 3, "Cardinal variety, graded and bagged."),
        ("Cotton", 25, "40kg (maund)", "B", 8300, "Multan", -30, 3, "Seed cotton (phutti), hand-picked."),
        ("Rice (Basmati)", 60, "40kg (maund)", "A", 9600, "Sheikhupura", -3, 0, "Super Basmati, aged six months."),
    ]
    for crop, qty, unit, grade, minp, district, hours, nbids, desc in rows:
        ends = now + timedelta(hours=hours)
        listing = Listing(farmer_id=farmer.id, crop=crop, quantity=qty, unit=unit, grade=grade, min_price=minp,
                          district=district, description=desc, status="OPEN", ends_at=ends,
                          created_at=min(now, ends) - timedelta(hours=48))
        # buyers are ordered by id, so Usman Ali (the demo buyer) bids on every listing that has bids
        listing.bids = [Bid(buyer_id=b.id, amount=minp + rng.randint(0, 40) * 10) for b in buyers[:nbids]]
        db.add(listing)
    db.commit()
    # past deadlines are settled by the normal auction rules (Cotton → SOLD, Rice → EXPIRED)
    from .bidding import close_due_listings

    close_due_listings(db)


def seed(db: Session) -> None:
    if not get_settings().is_dev:
        return
    if not db.scalar(select(func.count(User.id))):
        _seed_users(db)
    elif not db.scalar(select(func.count(User.id)).where(User.role == "buyer")):
        _seed_buyers(db)
        db.commit()
    officer = db.scalar(select(User).where(User.email == "officer@fairfarm.pk"))
    farmer = db.scalar(select(User).where(User.email == "farmer@fairfarm.pk"))
    if officer and not db.scalar(select(func.count(PriceEntry.id))):
        _seed_prices(db, officer)
    if farmer and not db.scalar(select(func.count(Listing.id))):
        _seed_listings(db, farmer)
