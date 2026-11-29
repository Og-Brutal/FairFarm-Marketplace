"""Create (or reset the password of) a Market Officer account.

Public sign-up can only create farmers and buyers, so in production the first
officer is created by whoever runs the server:

    cd backend && .venv/bin/python -m scripts.create_officer

The password is typed in (never passed on the command line, so it can't end up
in shell history) and stored only as a bcrypt hash.
"""

import getpass
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import select  # noqa: E402

from app.constants import DISTRICTS  # noqa: E402
from app.db import Base, SessionLocal, engine, install_triggers  # noqa: E402
from app.models import User  # noqa: E402
from app.schemas import CNIC_RE, EMAIL_RE, NAME_RE, check_password_strength  # noqa: E402
from app.security import audit, hash_password  # noqa: E402


def ask(prompt, check, error):
    while True:
        v = input(prompt).strip()
        if check(v):
            return v
        print(f"  ✗ {error}")


def main():
    Base.metadata.create_all(engine)
    install_triggers(engine)

    print("Create a FairFarm Market Officer\n")
    email = ask("Email: ", lambda v: bool(EMAIL_RE.fullmatch(v.lower())), "Enter a valid email.").lower()
    with SessionLocal() as db:
        existing = db.scalar(select(User).where(User.email == email))
        if existing and existing.role != "officer":
            sys.exit("✗ That email belongs to a farmer/buyer account. Use another email.")

        while True:
            pw = getpass.getpass("Password (10+ chars, upper/lower, number, symbol): ")
            try:
                check_password_strength(pw)
            except ValueError as e:
                print(f"  ✗ {e}")
                continue
            if getpass.getpass("Repeat password: ") != pw:
                print("  ✗ Passwords do not match.")
                continue
            break

        if existing:
            existing.password_hash = hash_password(pw)
            existing.token_version = (existing.token_version or 0) + 1  # sign out old sessions
            audit(db, "officer_password_reset", actor=existing)
            db.commit()
            print(f"\n✓ Password updated for officer {existing.name} <{email}>.")
            return

        name = ask("Full name: ", lambda v: bool(NAME_RE.fullmatch(v)), "Letters only, 2–60 characters.")
        cnic = ask("CNIC (12345-1234567-1): ", lambda v: bool(CNIC_RE.fullmatch(v)), "Format 12345-1234567-1.")
        if db.scalar(select(User.id).where(User.cnic == cnic)):
            sys.exit("✗ An account with that CNIC already exists.")
        district = ask(f"District ({', '.join(DISTRICTS[:3])}, …): ", lambda v: v in DISTRICTS, "Choose a district from the list.")

        officer = User(name=name, email=email, cnic=cnic, district=district, role="officer",
                       status="VERIFIED", email_verified=True, password_hash=hash_password(pw))
        db.add(officer)
        db.flush()
        audit(db, "officer_created", actor=officer, target=f"user:{officer.id}")
        db.commit()
        print(f"\n✓ Officer {name} <{email}> created. They can now sign in (the code is emailed).")


if __name__ == "__main__":
    main()
