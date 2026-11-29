"""Development seed data. Runs only when the users table is empty and never in production."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .config import get_settings
from .models import User
from .security import hash_password


def seed(db: Session) -> None:
    s = get_settings()
    if not s.is_dev or db.scalar(select(func.count(User.id))):
        return

    farmer_pw = hash_password(s.seed_farmer_password)
    users = [
        User(name="Ahmed Khan", phone="03001234567", email="farmer@fairfarm.pk", cnic="35202-1234567-1",
             district="Faisalabad", role="farmer", status="VERIFIED", phone_verified=True, password_hash=farmer_pw),
        User(name="Tariq Mahmood", phone="03219988776", email="officer@fairfarm.pk", cnic="35201-5554321-9",
             district="Faisalabad", role="officer", status="VERIFIED", phone_verified=True,
             password_hash=hash_password(s.seed_officer_password)),
        User(name="Mohammad Rashid", phone="03019876543", email=None, cnic="36302-9876543-5",
             district="Multan", role="farmer", status="PENDING_VERIFICATION", phone_verified=True, password_hash=farmer_pw),
        User(name="Bilal Ahmed", phone="03334567890", email=None, cnic="35401-2468135-7",
             district="Okara", role="farmer", status="PENDING_VERIFICATION", phone_verified=True, password_hash=farmer_pw),
    ]
    db.add_all(users)
    db.commit()
