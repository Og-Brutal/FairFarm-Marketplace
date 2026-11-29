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


def check_password_strength(pw: str) -> str:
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
    name: Str
    phone: Str
    cnic: Str
    district: Str
    password: str

    @field_validator("name")
    @classmethod
    def _name(cls, v):
        if not NAME_RE.fullmatch(v):
            raise ValueError("Use letters only (2–60 characters).")
        return v

    @field_validator("phone")
    @classmethod
    def _phone(cls, v):
        v = normalize_phone(v)
        if not PHONE_RE.fullmatch(v):
            raise ValueError("Phone must look like 0300-1234567.")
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
    identifier: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=120)]
    password: Annotated[str, StringConstraints(min_length=1, max_length=128)]

    @field_validator("identifier")
    @classmethod
    def _identifier(cls, v):
        if EMAIL_RE.fullmatch(v):
            return v.lower()
        phone = normalize_phone(v)
        if PHONE_RE.fullmatch(phone):
            return phone
        raise ValueError("Enter a valid email or phone number.")


class ChallengeOut(BaseModel):
    challenge_id: str
    phone_hint: str  # masked, e.g. 0300•••••67
    dev_otp: str | None = None  # only in development (stands in for the SMS gateway)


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
    phone_masked: str
    cnic_masked: str


class FarmerAdminOut(BaseModel):
    """Full farmer record — returned only to market officers."""

    id: int
    name: str
    phone: str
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


def mask_phone(p: str) -> str:
    return f"{p[:4]}•••••{p[-2:]}" if len(p) >= 6 else "•••"


def mask_cnic(c: str) -> str:
    return f"{c[:5]}-•••••••-{c[-1]}" if len(c) == 15 else "•••"
