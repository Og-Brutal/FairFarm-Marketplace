"""Request/response models. Every field is validated on the server, whatever the browser checked."""

import re
from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints, field_validator

from .constants import DISTRICTS

PHONE_RE = re.compile(r"^03\d{9}$")
CNIC_RE = re.compile(r"^\d{5}-\d{7}-\d$")
NAME_RE = re.compile(r"^[A-Za-z][A-Za-z .'-]{1,59}$")
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")

Str = Annotated[str, StringConstraints(strip_whitespace=True)]


def normalize_phone(v: str) -> str:
    return re.sub(r"\D", "", v)


COMMON_PASSWORDS = {
    "password@123", "password@1234", "pakistan@123", "pakistan@1234", "welcome@123", "admin@12345",
    "qwerty@12345", "abcd@123456", "farmer@12345", "fairfarm@123", "p@ssw0rd123", "iloveyou@123",
}


def check_password_strength(pw: str) -> str:
    if pw.strip().lower() in COMMON_PASSWORDS:
        raise ValueError("This password is too common. Choose another one.")
    if not 10 <= len(pw) <= 128:
        raise ValueError("Password must be 10–128 characters.")
    if not (re.search(r"[a-z]", pw) and re.search(r"[A-Z]", pw)):
        raise ValueError("Password needs upper and lower case letters.")
    if not re.search(r"\d", pw):
        raise ValueError("Password needs a number.")
    if not re.search(r"[^A-Za-z0-9]", pw):
        raise ValueError("Password needs a symbol.")
    return pw


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")  # unknown fields (e.g. "role") are rejected


class RegisterIn(Strict):
    role: Str = "farmer"
    name: Str
    email: Str
    cnic: Str
    district: Str
    password: str

    @field_validator("role")
    @classmethod
    def _role(cls, v):
        if v not in ("farmer", "buyer"):  # officers are never created through public sign-up
            raise ValueError("You can register as a farmer or a buyer.")
        return v

    @field_validator("name")
    @classmethod
    def _name(cls, v):
        if not NAME_RE.fullmatch(v):
            raise ValueError("Use letters only (2–60 characters).")
        return v

    @field_validator("email")
    @classmethod
    def _email(cls, v):
        v = v.lower()
        if len(v) > 120 or not EMAIL_RE.fullmatch(v):
            raise ValueError("Enter a valid email address.")
        return v

    @field_validator("cnic")
    @classmethod
    def _cnic(cls, v):
        if not CNIC_RE.fullmatch(v):
            raise ValueError("CNIC must look like 12345-1234567-1.")
        return v

    @field_validator("district")
    @classmethod
    def _district(cls, v):
        if v not in DISTRICTS:
            raise ValueError("Unknown district.")
        return v

    @field_validator("password")
    @classmethod
    def _password(cls, v):
        return check_password_strength(v)


class LoginIn(Strict):
    identifier: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=120)]  # email
    password: Annotated[str, StringConstraints(min_length=1, max_length=128)]

    @field_validator("identifier")
    @classmethod
    def _identifier(cls, v):
        v = v.lower()
        if not EMAIL_RE.fullmatch(v):
            raise ValueError("Enter a valid email address.")
        return v


class ChallengeOut(BaseModel):
    challenge_id: str
    sent_to: str  # masked email, e.g. ah•••@gmail.com
    dev_otp: str | None = None  # only in development (stands in for the SMS gateway)


class LoginOut(BaseModel):
    """Either signed in straight away, or the email still needs verifying first."""

    otp_required: bool
    user: "MeOut | None" = None
    challenge_id: str | None = None
    sent_to: str | None = None
    dev_otp: str | None = None


class VerifyOtpIn(Strict):
    challenge_id: Annotated[str, StringConstraints(min_length=10, max_length=43)]
    code: Annotated[str, StringConstraints(pattern=r"^\d{6}$")]


class ResendIn(Strict):
    challenge_id: Annotated[str, StringConstraints(min_length=10, max_length=43)]


class MeOut(BaseModel):
    name: str
    role: str
    status: str
    district: str


class VerifyResult(BaseModel):
    purpose: str  # login | register
    user: MeOut


class ProfileOut(MeOut):
    email_masked: str
    cnic_masked: str


class UserAdminOut(BaseModel):
    """Full farmer/buyer record — returned only to market officers."""

    id: int
    role: str
    name: str
    email: str
    cnic: str
    district: str
    status: str
    created_at: str
    has_cnic_photo: bool = False


class DemoAccount(BaseModel):
    name: str
    role: str
    identifier: str
    password: str


def mask_email(e: str) -> str:
    """ahmed.khan@gmail.com → ah•••@gmail.com"""
    local, _, domain = (e or "").partition("@")
    return f"{local[:2]}•••@{domain}" if domain else "•••"


def mask_cnic(c: str) -> str:
    return f"{c[:5]}-•••••••-{c[-1]}" if len(c) == 15 else "•••"


# ---------------- Crop listings ----------------

from datetime import datetime  # noqa: E402

from .constants import CROPS, DURATIONS_HOURS, GRADES, UNITS  # noqa: E402

DESC_MAX = 500


class ListingIn(Strict):
    crop: Str
    quantity: int
    unit: Str
    grade: Str
    min_price: int
    district: Str
    duration_hours: int
    description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=DESC_MAX)] = ""

    @field_validator("crop")
    @classmethod
    def _crop(cls, v):
        if v not in CROPS:
            raise ValueError("Unknown crop.")
        return v

    @field_validator("unit")
    @classmethod
    def _unit(cls, v):
        if v not in UNITS:
            raise ValueError("Unknown unit.")
        return v

    @field_validator("grade")
    @classmethod
    def _grade(cls, v):
        if v not in GRADES:
            raise ValueError("Grade must be A, B or C.")
        return v

    @field_validator("district")
    @classmethod
    def _district(cls, v):
        if v not in DISTRICTS:
            raise ValueError("Unknown district.")
        return v

    @field_validator("quantity")
    @classmethod
    def _qty(cls, v):
        if not 1 <= v <= 100_000:
            raise ValueError("Quantity must be between 1 and 100,000.")
        return v

    @field_validator("min_price")
    @classmethod
    def _price(cls, v):
        if not 1 <= v <= 10_000_000:
            raise ValueError("Minimum price must be between 1 and 10,000,000.")
        return v

    @field_validator("duration_hours")
    @classmethod
    def _duration(cls, v):
        if v not in DURATIONS_HOURS:
            raise ValueError("Choose a bidding duration from the list.")
        return v

    @field_validator("description")
    @classmethod
    def _desc(cls, v):
        # plain text only; control characters are stripped (rendering is escaped by React anyway)
        return "".join(ch for ch in v if ch == "\n" or ch >= " ")


class ListingOut(BaseModel):
    id: int
    crop: str
    quantity: int
    unit: str
    grade: str
    min_price: int
    district: str
    description: str
    has_photo: bool
    status: str  # OPEN | SOLD | EXPIRED | CANCELLED
    ends_at: datetime
    created_at: datetime
    bid_count: int
    # only filled in after the deadline (sealed until then)
    highest_bid: int | None = None
    # revealed to the farmer only once the listing is SOLD (contact after the deal)
    winner: "PartyContact | None" = None


class PartyContact(BaseModel):
    name: str
    email: str
    district: str


class ListingEditIn(Strict):
    """Fields a farmer may change while the listing is open and has no bids."""

    quantity: int | None = None
    min_price: int | None = None
    grade: Str | None = None
    description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=DESC_MAX)] | None = None

    @field_validator("quantity")
    @classmethod
    def _qty(cls, v):
        if v is not None and not 1 <= v <= 100_000:
            raise ValueError("Quantity must be between 1 and 100,000.")
        return v

    @field_validator("min_price")
    @classmethod
    def _price(cls, v):
        if v is not None and not 1 <= v <= 10_000_000:
            raise ValueError("Minimum price must be between 1 and 10,000,000.")
        return v

    @field_validator("grade")
    @classmethod
    def _grade(cls, v):
        if v is not None and v not in GRADES:
            raise ValueError("Grade must be A, B or C.")
        return v

    @field_validator("description")
    @classmethod
    def _desc(cls, v):
        return None if v is None else "".join(ch for ch in v if ch == "\n" or ch >= " ")


# ---------------- Marketplace / sealed bidding ----------------


class MarketListingOut(BaseModel):
    """What a buyer sees: no farmer identity or contact, no other bids."""

    id: int
    crop: str
    quantity: int
    unit: str
    grade: str
    min_price: int
    district: str
    description: str
    has_photo: bool
    ends_at: datetime
    bid_count: int
    my_bid: int | None = None


class BidIn(Strict):
    amount: int

    @field_validator("amount")
    @classmethod
    def _amount(cls, v):
        if not 1 <= v <= 10_000_000:
            raise ValueError("Bid must be between 1 and 10,000,000 rupees.")
        return v


class MyBidOut(BaseModel):
    listing_id: int
    crop: str
    quantity: int
    unit: str
    district: str
    min_price: int
    ends_at: datetime
    amount: int
    updated_at: datetime
    outcome: str  # SEALED | WON | LOST | CANCELLED
    # only for the winner, after the deadline: who to contact for delivery
    farmer: PartyContact | None = None


class OfficerListingOut(BaseModel):
    """Monitoring view for officers. Bid amounts stay sealed until the deadline."""

    id: int
    farmer_name: str
    crop: str
    quantity: int
    unit: str
    min_price: int
    district: str
    status: str
    ends_at: datetime
    created_at: datetime
    bid_count: int
    winning_bid: int | None = None


# ---------------- Price transparency ----------------


class PriceIn(Strict):
    crop: Str
    district: Str
    price: int
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] = ""

    @field_validator("crop")
    @classmethod
    def _crop(cls, v):
        if v not in CROPS:
            raise ValueError("Unknown crop.")
        return v

    @field_validator("district")
    @classmethod
    def _district(cls, v):
        if v not in DISTRICTS:
            raise ValueError("Unknown district.")
        return v

    @field_validator("price")
    @classmethod
    def _price(cls, v):
        if not 50 <= v <= 1_000_000:
            raise ValueError("Price must be between Rs 50 and Rs 1,000,000 per 40kg.")
        return v

    @field_validator("note")
    @classmethod
    def _note(cls, v):
        return "".join(ch for ch in v if ch >= " ")


class PriceOut(BaseModel):
    id: int
    crop: str
    district: str
    price: int
    note: str
    published_by: str
    published_at: datetime


class LatestPriceOut(BaseModel):
    crop: str
    price: int  # average of each district's latest price
    previous: int | None
    change_pct: float | None
    districts: int
    updated_at: datetime


ListingOut.model_rebuild()

LoginOut.model_rebuild()
