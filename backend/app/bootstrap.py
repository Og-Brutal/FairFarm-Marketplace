"""Start-up bootstrap for hosts whose disk is wiped on restart (e.g. Render free).

Public sign-up can never create an officer, and such hosts give no shell to run
scripts/create_officer.py. So, when OFFICER_EMAIL / OFFICER_PASSWORD / OFFICER_CNIC
are set in the host's environment, the officer account is (re)created at start-up.
SEED_REFERENCE_PRICES=true also fills an empty price board with sample mandi
rates so the public charts are not blank after a wipe. Nothing here creates
farmer/buyer accounts, listings or bids.
"""

import logging

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .config import Settings
from .constants import DISTRICTS
from .models import PriceEntry, User
from .schemas import CNIC_RE, EMAIL_RE, NAME_RE, check_password_strength
from .security import audit, hash_password, verify_password

log = logging.getLogger("fairfarm")


def _officer_from_env(db: Session, s: Settings) -> User | None:
    email = s.officer_email.strip().lower()
    if not email:
        return None
    problems = []
    if not EMAIL_RE.fullmatch(email):
        problems.append("OFFICER_EMAIL is not a valid email")
    if not CNIC_RE.fullmatch(s.officer_cnic.strip()):
        problems.append("OFFICER_CNIC must look like 12345-1234567-1")
    if not NAME_RE.fullmatch(s.officer_name.strip()):
        problems.append("OFFICER_NAME must be letters only")
    if s.officer_district not in DISTRICTS:
        problems.append("OFFICER_DISTRICT is not a known district")
    try:
        check_password_strength(s.officer_password)
    except ValueError as e:
        problems.append(f"OFFICER_PASSWORD rejected: {e}")
    if problems:
        log.warning("Officer bootstrap skipped: %s", "; ".join(problems))
        return None

    user = db.scalar(select(User).where(User.email == email))
    if user and user.role != "officer":
        log.warning("Officer bootstrap skipped: %s belongs to a %s account", email, user.role)
        return None
    if user:
        if not verify_password(s.officer_password, user.password_hash):
            user.password_hash = hash_password(s.officer_password)
            user.token_version = (user.token_version or 0) + 1  # old sessions stop working
            audit(db, "officer_password_reset", actor=user, detail="from environment")
            db.commit()
        return user
    if db.scalar(select(User.id).where(User.cnic == s.officer_cnic.strip())):
        log.warning("Officer bootstrap skipped: OFFICER_CNIC is already used by another account")
        return None

    user = User(name=s.officer_name.strip(), email=email, cnic=s.officer_cnic.strip(), district=s.officer_district,
                role="officer", status="VERIFIED", email_verified=True, password_hash=hash_password(s.officer_password))
    db.add(user)
    db.flush()
    audit(db, "officer_created", actor=user, target=f"user:{user.id}", detail="from environment")
    db.commit()
    log.info("Officer account %s created from environment", email)
    return user


def bootstrap(db: Session, s: Settings) -> None:
    officer = _officer_from_env(db, s)
    if s.seed_reference_prices and not db.scalar(select(func.count(PriceEntry.id))):
        officer = officer or db.scalar(select(User).where(User.role == "officer"))
        if officer:
            from .seed import _seed_prices

            _seed_prices(db, officer)
            log.info("Sample reference prices added")
