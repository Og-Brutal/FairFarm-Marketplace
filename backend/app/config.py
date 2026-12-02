"""Application settings, read from environment variables / backend/.env."""

import secrets
import warnings
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    env: str = "development"  # "development" | "production"
    database_url: str = "sqlite:///./fairfarm.db"

    jwt_secret: str = ""  # REQUIRED in production; random per process in development
    jwt_algorithm: str = "HS256"
    jwt_minutes: int = 30

    cookie_name: str = "ff_token"
    cookie_secure: bool = False  # set true when served over HTTPS

    # Browser origins allowed to send state-changing requests (CSRF defence in depth)
    allowed_origins: list[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]
    max_body_bytes: int = 3 * 1024 * 1024  # largest request accepted (2 MB image + form fields)

    # Outgoing email for one-time codes (see app/mailer.py)
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = ""
    smtp_starttls: bool = True

    otp_minutes: int = 5
    otp_max_attempts: int = 3
    otp_resend_seconds: int = 30

    login_max_failures: int = 5
    login_lock_seconds: int = 60  # first lock
    # Progressive lockout: each further lock on the same account lasts longer,
    # so a sustained guessing attack slows to a crawl while a genuine user who
    # mistyped once only waits 60 s (a successful login clears the counter).
    login_lock_steps: list[int] = [60, 300, 900, 3600]  # 1 min → 5 min → 15 min → 1 hr

    # Optional start-up bootstrap (see app/bootstrap.py) for hosts without a shell
    # or a persistent disk: creates this officer and, if asked, sample prices.
    officer_email: str = ""
    officer_password: str = ""
    officer_cnic: str = ""
    officer_name: str = "Market Officer"
    officer_district: str = "Lahore"
    seed_reference_prices: bool = False

    # dev-only seed passwords (never used in production)
    seed_farmer_password: str = "Farmer@2026"
    seed_officer_password: str = "Officer@2026"
    seed_buyer_password: str = "Buyer@2026x"

    @property
    def is_dev(self) -> bool:
        return self.env != "production"


@lru_cache
def get_settings() -> Settings:
    s = Settings()
    if not s.jwt_secret:
        if not s.is_dev:
            raise RuntimeError("JWT_SECRET must be set in production")
        warnings.warn("JWT_SECRET not set — using a random secret; tokens reset on restart.", stacklevel=1)
        s.jwt_secret = secrets.token_urlsafe(48)
    return s
