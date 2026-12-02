"""ORM models. All queries go through SQLAlchemy, so values are always bound parameters."""

from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(60))
    # Email is the login and contact identity (OTP codes are emailed).
    email: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    phone: Mapped[str | None] = mapped_column(String(11), nullable=True)  # legacy, no longer collected
    cnic: Mapped[str] = mapped_column(String(15), unique=True)  # 12345-1234567-1
    district: Mapped[str] = mapped_column(String(60))
    role: Mapped[str] = mapped_column(String(20))  # farmer | buyer | officer
    status: Mapped[str] = mapped_column(String(30), default="PENDING_VERIFICATION")
    email_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    password_hash: Mapped[str] = mapped_column(String(100))
    cnic_photo: Mapped[str | None] = mapped_column(String(64), nullable=True)  # stored file name, officer-only
    # Bumped on logout: every JWT carries the version it was issued with, so all
    # earlier tokens (including stolen copies) stop working immediately.
    token_version: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class OtpChallenge(Base):
    __tablename__ = "otp_challenges"

    id: Mapped[str] = mapped_column(String(43), primary_key=True)  # random url-safe token
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    purpose: Mapped[str] = mapped_column(String(20))  # login | register
    code_hash: Mapped[str] = mapped_column(String(64))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    last_sent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    consumed: Mapped[bool] = mapped_column(Boolean, default=False)

    user: Mapped[User] = relationship()


class LoginThrottle(Base):
    __tablename__ = "login_throttle"

    identifier: Mapped[str] = mapped_column(String(120), primary_key=True)
    failures: Mapped[int] = mapped_column(Integer, default=0)
    locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # how many times this account has been locked — each lock lasts longer than the last
    lock_count: Mapped[int] = mapped_column(Integer, default=0)


class AuditLog(Base):
    __tablename__ = "audit_log"

    id: Mapped[int] = mapped_column(primary_key=True)
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    action: Mapped[str] = mapped_column(String(40))
    target: Mapped[str | None] = mapped_column(String(120), nullable=True)
    detail: Mapped[str | None] = mapped_column(Text, nullable=True)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Listing(Base):
    __tablename__ = "listings"

    id: Mapped[int] = mapped_column(primary_key=True)
    farmer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    crop: Mapped[str] = mapped_column(String(40))
    quantity: Mapped[int] = mapped_column(Integer)
    unit: Mapped[str] = mapped_column(String(20))
    grade: Mapped[str] = mapped_column(String(1))
    min_price: Mapped[int] = mapped_column(Integer)  # PKR per unit
    district: Mapped[str] = mapped_column(String(60))
    description: Mapped[str] = mapped_column(Text, default="")
    photo: Mapped[str | None] = mapped_column(String(64), nullable=True)  # stored file name
    # OPEN → SOLD (highest valid bid won) | EXPIRED (deadline passed, no valid bid) | CANCELLED (by farmer)
    status: Mapped[str] = mapped_column(String(20), default="OPEN")
    winner_bid_id: Mapped[int | None] = mapped_column(ForeignKey("bids.id", use_alter=True), nullable=True)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    farmer: Mapped[User] = relationship()
    bids: Mapped[list["Bid"]] = relationship(back_populates="listing", cascade="all, delete-orphan", foreign_keys="Bid.listing_id")
    winner_bid: Mapped["Bid | None"] = relationship(foreign_keys=[winner_bid_id], post_update=True)


class Bid(Base):
    """Sealed bid: one per buyer per listing. Other bidders' amounts are never
    returned by the API, and nobody sees any amount before the deadline."""

    __tablename__ = "bids"
    __table_args__ = (UniqueConstraint("listing_id", "buyer_id", name="one_bid_per_buyer"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    listing_id: Mapped[int] = mapped_column(ForeignKey("listings.id", ondelete="CASCADE"), index=True)
    buyer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    amount: Mapped[int] = mapped_column(Integer)  # PKR per unit
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    listing: Mapped[Listing] = relationship(back_populates="bids", foreign_keys=[listing_id])
    buyer: Mapped[User] = relationship()


class PriceEntry(Base):
    """Market reference price. Append-only: there is no update/delete route and
    database triggers (see db.install_triggers) refuse UPDATE and DELETE."""

    __tablename__ = "price_entries"

    id: Mapped[int] = mapped_column(primary_key=True)
    crop: Mapped[str] = mapped_column(String(40), index=True)
    district: Mapped[str] = mapped_column(String(60), index=True)
    price: Mapped[int] = mapped_column(Integer)  # PKR per 40 kg
    note: Mapped[str] = mapped_column(String(200), default="")
    published_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    published_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)

    officer: Mapped[User] = relationship()
