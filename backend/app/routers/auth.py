"""Authentication: register, password login, emailed OTP, JWT cookie, logout."""

import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile, status
from fastapi.exceptions import RequestValidationError
from pydantic import ValidationError
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import get_db
from ..models import LoginThrottle, OtpChallenge, User
from ..schemas import (
    ChallengeOut, DemoAccount, LoginIn, LoginOut, MeOut, RegisterIn, ResendIn, VerifyOtpIn, VerifyResult, mask_email,
)
from ..mailer import send_otp_email
from ..uploads import save_image
from ..security import (
    audit, create_access_token, get_current_user, hash_otp, hash_password, otp_matches, token_from_request,
    user_from_token, verify_password,
)

router = APIRouter(prefix="/auth", tags=["auth"])

GENERIC_LOGIN_ERROR = "Incorrect email or password."


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(dt: datetime | None) -> datetime | None:
    """SQLite returns naive datetimes; treat them as UTC."""
    if dt is not None and dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def _me(u: User) -> MeOut:
    return MeOut(name=u.name, role=u.role, status=u.status, district=u.district)


def _new_code() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def _issue_challenge(db: Session, user: User, purpose: str) -> ChallengeOut:
    s = get_settings()
    cid = secrets.token_urlsafe(24)
    code = _new_code()
    db.add(OtpChallenge(
        id=cid, user_id=user.id, purpose=purpose, code_hash=hash_otp(cid, code),
        expires_at=_now() + timedelta(minutes=s.otp_minutes), last_sent_at=_now(),
    ))
    send_otp_email(user.email, user.name, code, purpose)
    return ChallengeOut(challenge_id=cid, sent_to=mask_email(user.email), dev_otp=code if s.is_dev else None)


@router.post("/register", response_model=ChallengeOut, status_code=status.HTTP_201_CREATED)
async def register(
    role: str = Form("farmer", max_length=20),
    name: str = Form(..., max_length=60),
    email: str = Form(..., max_length=120),
    cnic: str = Form(..., max_length=20),
    district: str = Form(..., max_length=60),
    password: str = Form(..., max_length=128),
    cnic_photo: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    try:
        body = RegisterIn(role=role, name=name, email=email, cnic=cnic, district=district, password=password)
    except ValidationError as e:
        raise RequestValidationError([{**err, "loc": ("body", *err["loc"])} for err in e.errors()])
    exists = db.scalar(select(User.id).where(or_(User.cnic == body.cnic, User.email == body.email)))
    if exists:
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email or CNIC already exists.")
    # Public sign-up can only create farmers or buyers (validated above) — never officers.
    user = User(
        name=body.name, email=body.email, cnic=body.cnic, district=body.district,
        role=body.role, status="PENDING_VERIFICATION", password_hash=hash_password(body.password),
        cnic_photo=await save_image(cnic_photo, "cnic"),
    )
    db.add(user)
    db.flush()
    audit(db, "register", actor=user, target=f"user:{user.id}")
    out = _issue_challenge(db, user, "register")
    db.commit()
    return out


def _start_session(response: Response, user: User) -> None:
    s = get_settings()
    response.set_cookie(
        key=s.cookie_name, value=create_access_token(user), max_age=s.jwt_minutes * 60, path="/",
        httponly=True, samesite="strict", secure=s.cookie_secure,
    )


@router.post("/login", response_model=LoginOut)
def login(body: LoginIn, response: Response, db: Session = Depends(get_db)):
    s = get_settings()
    user = db.scalar(select(User).where(User.email == body.identifier))
    # Count failures per ACCOUNT (not per spelling of the identifier).
    key = f"user:{user.id}" if user else f"id:{body.identifier}"
    throttle = db.get(LoginThrottle, key) or LoginThrottle(identifier=key, failures=0)
    locked_until = _aware(throttle.locked_until)
    if locked_until and locked_until > _now():
        wait = int((locked_until - _now()).total_seconds()) + 1
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, f"Too many failed attempts. Try again in {wait} seconds.")

    ok = verify_password(body.password, user.password_hash if user else None)

    if not ok or user.status == "REJECTED":
        throttle.failures = (throttle.failures or 0) + 1
        if throttle.failures >= s.login_max_failures:
            throttle.failures = 0
            # each lock on this account lasts longer than the previous one
            throttle.lock_count = (throttle.lock_count or 0) + 1
            steps = s.login_lock_steps or [s.login_lock_seconds]
            seconds = steps[min(throttle.lock_count - 1, len(steps) - 1)]
            throttle.locked_until = _now() + timedelta(seconds=seconds)
        db.merge(throttle)
        audit(db, "login_failed", target=f"id:{body.identifier[:4]}…")
        db.commit()
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, GENERIC_LOGIN_ERROR)

    if db.get(LoginThrottle, key):
        db.delete(db.get(LoginThrottle, key))

    if not user.email_verified:
        # The email was never confirmed (e.g. sign-up abandoned before the code):
        # send a fresh verification code instead of signing in.
        ch = _issue_challenge(db, user, "register")
        db.commit()
        return LoginOut(otp_required=True, **ch.model_dump())

    _start_session(response, user)
    audit(db, "login", actor=user)
    db.commit()
    return LoginOut(otp_required=False, user=_me(user))


@router.post("/verify-otp", response_model=VerifyResult)
def verify_otp(body: VerifyOtpIn, response: Response, db: Session = Depends(get_db)):
    s = get_settings()
    ch = db.get(OtpChallenge, body.challenge_id)
    if not ch or ch.consumed or _aware(ch.expires_at) < _now():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This code has expired. Please request a new one.")
    if ch.attempts >= s.otp_max_attempts:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Too many wrong codes. Please request a new one.")

    if not otp_matches(ch.id, body.code, ch.code_hash):
        ch.attempts += 1
        left = s.otp_max_attempts - ch.attempts
        db.commit()
        if left <= 0:
            raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Too many wrong codes. Please request a new one.")
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Wrong code. {left} attempt(s) left.")

    ch.consumed = True
    user = ch.user
    user.email_verified = True
    audit(db, "email_verified", actor=user)
    # The email is now proven to belong to this person, so sign them in.
    # (A pending account can sign in, but can't list crops or bid until an officer verifies it.)
    _start_session(response, user)
    audit(db, "login", actor=user)
    db.commit()
    return VerifyResult(purpose=ch.purpose, user=_me(user))


@router.post("/resend-otp", response_model=ChallengeOut)
def resend_otp(body: ResendIn, db: Session = Depends(get_db)):
    s = get_settings()
    ch = db.get(OtpChallenge, body.challenge_id)
    if not ch or ch.consumed:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This sign-in attempt has expired. Please start again.")
    wait = s.otp_resend_seconds - (_now() - _aware(ch.last_sent_at)).total_seconds()
    if wait > 0:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, f"Please wait {int(wait) + 1} seconds before requesting a new code.")
    code = _new_code()
    ch.code_hash = hash_otp(ch.id, code)
    ch.attempts = 0
    ch.last_sent_at = _now()
    ch.expires_at = _now() + timedelta(minutes=s.otp_minutes)
    send_otp_email(ch.user.email, ch.user.name, code, ch.purpose)
    db.commit()
    return ChallengeOut(challenge_id=ch.id, sent_to=mask_email(ch.user.email), dev_otp=code if s.is_dev else None)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    s = get_settings()
    user = user_from_token(token_from_request(request), db)
    if user:
        # revoke every token issued so far for this user (server-side session end)
        user.token_version = (user.token_version or 0) + 1
        audit(db, "logout", actor=user)
        db.commit()
    response.delete_cookie(s.cookie_name, path="/", httponly=True, samesite="strict", secure=s.cookie_secure)


@router.get("/me", response_model=MeOut)
def me(user: User = Depends(get_current_user)):
    return _me(user)


@router.get("/demo-accounts", response_model=list[DemoAccount])
def demo_accounts():
    """Development only: lets the login page offer one-click demo users without
    shipping any password inside the frontend bundle."""
    s = get_settings()
    if not s.is_dev:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not found")
    return [
        DemoAccount(name="Ahmed Khan", role="farmer", identifier="farmer@fairfarm.pk", password=s.seed_farmer_password),
        DemoAccount(name="Usman Ali", role="buyer", identifier="buyer@fairfarm.pk", password=s.seed_buyer_password),
        DemoAccount(name="Tariq Mahmood", role="officer", identifier="officer@fairfarm.pk", password=s.seed_officer_password),
    ]
