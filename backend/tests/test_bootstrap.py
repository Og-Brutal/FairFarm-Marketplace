import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import sessionmaker

GOOD = dict(officer_email="Officer@Example.pk", officer_password="Mandi#Officer-2026",
            officer_cnic="35202-7654321-3", officer_name="Saima Iqbal", officer_district="Lahore")


@pytest.fixture()
def db(tmp_path):
    from app import db as dbmod
    from app import models  # noqa: F401  (registers the tables)
    from app.db import Base, install_triggers

    engine = dbmod.make_engine(f"sqlite:///{tmp_path / 'boot.db'}")
    Base.metadata.create_all(engine)
    install_triggers(engine)
    with sessionmaker(bind=engine, expire_on_commit=False)() as s:
        yield s


def settings(**kw):
    from app.config import Settings

    return Settings(_env_file=None, env="production", jwt_secret="x" * 48, **kw)


def test_nothing_happens_without_env(db):
    from app.bootstrap import bootstrap
    from app.models import PriceEntry, User

    bootstrap(db, settings())
    assert db.scalar(select(func.count(User.id))) == 0
    assert db.scalar(select(func.count(PriceEntry.id))) == 0


def test_creates_verified_officer_and_sample_prices_once(db):
    from app.bootstrap import bootstrap
    from app.models import PriceEntry, User
    from app.security import verify_password

    s = settings(**GOOD, seed_reference_prices=True)
    bootstrap(db, s)
    bootstrap(db, s)  # second start-up: no duplicates
    officers = db.scalars(select(User).where(User.role == "officer")).all()
    assert len(officers) == 1
    o = officers[0]
    assert o.email == "officer@example.pk" and o.status == "VERIFIED" and o.email_verified
    assert verify_password("Mandi#Officer-2026", o.password_hash) and o.password_hash != "Mandi#Officer-2026"
    n = db.scalar(select(func.count(PriceEntry.id)))
    assert n > 0
    bootstrap(db, s)
    assert db.scalar(select(func.count(PriceEntry.id))) == n


def test_changed_password_rotates_and_revokes_sessions(db):
    from app.bootstrap import bootstrap
    from app.models import User
    from app.security import verify_password

    bootstrap(db, settings(**GOOD))
    before = db.scalar(select(User)).token_version or 0
    bootstrap(db, settings(**{**GOOD, "officer_password": "New#Mandi-Pass-2027"}))
    o = db.scalar(select(User))
    assert verify_password("New#Mandi-Pass-2027", o.password_hash) and o.token_version == before + 1


@pytest.mark.parametrize("bad", [
    {"officer_password": "weakpass"},
    {"officer_cnic": "123"},
    {"officer_email": "not-an-email"},
    {"officer_district": "Atlantis"},
])
def test_invalid_env_is_skipped(db, bad):
    from app.bootstrap import bootstrap
    from app.models import User

    bootstrap(db, settings(**{**GOOD, **bad}))
    assert db.scalar(select(func.count(User.id))) == 0


def test_never_turns_a_farmer_into_an_officer(db):
    from app.bootstrap import bootstrap
    from app.models import User
    from app.security import hash_password

    db.add(User(name="Ali Raza", email="officer@example.pk", cnic="35202-1111111-1", district="Lahore",
                role="farmer", status="VERIFIED", email_verified=True, password_hash=hash_password("Farmer#Pass-2026")))
    db.commit()
    bootstrap(db, settings(**GOOD))
    assert db.scalar(select(User)).role == "farmer"
    assert db.scalar(select(func.count(User.id))) == 1
