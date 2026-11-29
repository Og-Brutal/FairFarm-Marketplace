"""Password hashing, JWT issuing/verification and role-based access dependencies."""

import hashlib
import hmac
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from .config import get_settings
from .db import get_db
from .models import AuditLog, User

# Used when the user doesn't exist, so a failed login takes the same time
# whether or not the phone/email is registered (no account enumeration by timing).
_DUMMY_HASH = bcrypt.hashpw(b"not-a-real-password", bcrypt.gensalt())


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt(rounds=12)).decode()


def verify_password(password: str, password_hash: str | None) -> bool:
    target = password_hash.encode() if password_hash else _DUMMY_HASH
    ok = bcrypt.checkpw(password.encode(), target)
    return ok and password_hash is not None


def hash_otp(challenge_id: str, code: str) -> str:
    """Keyed hash so OTP codes are never stored in plain text."""
    key = get_settings().jwt_secret.encode()
    return hmac.new(key, f"{challenge_id}:{code}".encode(), hashlib.sha256).hexdigest()


def otp_matches(challenge_id: str, code: str, code_hash: str) -> bool:
    return hmac.compare_digest(hash_otp(challenge_id, code), code_hash)


def create_access_token(user: User) -> str:
    s = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user.id),
        "role": user.role,
        "ver": user.token_version or 0,
        "iat": now,
        "exp": now + timedelta(minutes=s.jwt_minutes),
    }
    return jwt.encode(payload, s.jwt_secret, algorithm=s.jwt_algorithm)


_UNAUTHORIZED = HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")


def token_from_request(request: Request) -> str | None:
    s = get_settings()
    token = request.cookies.get(s.cookie_name)
    if token:
        return token
    # Also accept "Authorization: Bearer <jwt>" so the API can be tested with curl/Postman.
    auth = request.headers.get("authorization", "")
    if auth.lower().startswith("bearer "):
        return auth[7:].strip()
    return None


def user_from_token(token: str | None, db: Session) -> User | None:
    """Return the user for a valid, unrevoked token, else None."""
    if not token:
        return None
    s = get_settings()
    try:
        # algorithms is pinned, so "alg: none" or a swapped algorithm is rejected
        payload = jwt.decode(token, s.jwt_secret, algorithms=[s.jwt_algorithm], options={"require": ["exp", "sub", "ver"]})
        user_id, version = int(payload["sub"]), int(payload["ver"])
    except (jwt.PyJWTError, ValueError, KeyError, TypeError):
        return None
    user = db.get(User, user_id)
    if user is None or user.status == "REJECTED" or version != (user.token_version or 0):
        return None
    return user


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    user = user_from_token(token_from_request(request), db)
    if user is None:
        raise _UNAUTHORIZED
    return user


def require_role(*roles: str):
    """Dependency factory: allow only users whose role (from the DB, not the token) is in `roles`."""

    def checker(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have permission for this action")
        return user

    return checker


def audit(db: Session, action: str, actor: User | None = None, target: str | None = None, detail: str | None = None):
    db.add(AuditLog(actor_id=actor.id if actor else None, action=action, target=target, detail=detail))
