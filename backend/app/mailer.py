"""Sends one-time codes by email (SMTP). Configure SMTP_* in backend/.env.

Gmail: turn on 2-Step Verification, create an App Password
(Google Account → Security → App passwords) and use:
    SMTP_HOST=smtp.gmail.com  SMTP_PORT=587  SMTP_USER=you@gmail.com
    SMTP_PASSWORD=<16-char app password>  SMTP_FROM=you@gmail.com
"""

import logging
import smtplib
import ssl
from email.message import EmailMessage

from fastapi import HTTPException, status

from .config import get_settings

log = logging.getLogger("fairfarm.mail")

PURPOSE_TEXT = {
    "login": "sign in to FairFarm",
    "register": "verify your new FairFarm account",
}


def smtp_configured() -> bool:
    s = get_settings()
    return bool(s.smtp_host and s.smtp_from)


def _send(msg: EmailMessage) -> None:
    s = get_settings()
    if s.smtp_port == 465:
        with smtplib.SMTP_SSL(s.smtp_host, s.smtp_port, context=ssl.create_default_context(), timeout=15) as smtp:
            if s.smtp_user:
                smtp.login(s.smtp_user, s.smtp_password)
            smtp.send_message(msg)
    else:
        with smtplib.SMTP(s.smtp_host, s.smtp_port, timeout=15) as smtp:
            if s.smtp_starttls:
                smtp.starttls(context=ssl.create_default_context())
            if s.smtp_user:
                smtp.login(s.smtp_user, s.smtp_password)
            smtp.send_message(msg)


def send_otp_email(to: str, name: str, code: str, purpose: str) -> None:
    """Email the code. In production a delivery failure is reported to the user
    (they would otherwise wait for a code that never comes); in development the
    code is also shown on screen, so a missing mail server is only logged."""
    s = get_settings()
    if not smtp_configured():
        if s.is_dev:
            log.info("SMTP not configured — dev OTP for %s is shown on screen only", to)
            return
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "We couldn't send the verification email. Please try again later.")

    msg = EmailMessage()
    msg["Subject"] = f"Your FairFarm code: {code}"
    msg["From"] = f"FairFarm <{s.smtp_from}>"
    msg["To"] = to
    action = PURPOSE_TEXT.get(purpose, "continue")
    msg.set_content(
        f"Assalam-o-Alaikum {name},\n\n"
        f"Use this code to {action}:\n\n    {code}\n\n"
        f"It expires in {s.otp_minutes} minutes and can be used once.\n"
        "If you didn't request it, ignore this email — your account stays safe.\n\n"
        "— FairFarm"
    )
    msg.add_alternative(
        f"""<div style="font-family:Arial,sans-serif;color:#3d2c1e;max-width:420px">
<p>Assalam-o-Alaikum {_esc(name)},</p>
<p>Use this code to {action}:</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:6px;background:#f2efe8;padding:12px 16px;border-radius:8px;text-align:center">{code}</p>
<p style="font-size:13px;color:#555424">It expires in {s.otp_minutes} minutes and can be used once.
If you didn't request it, ignore this email — your account stays safe.</p>
<p style="font-size:13px;color:#853d25">— FairFarm</p></div>""",
        subtype="html",
    )
    try:
        _send(msg)
    except (smtplib.SMTPException, OSError) as e:
        log.error("OTP email to %s failed: %s", to, type(e).__name__)
        if not s.is_dev:
            raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "We couldn't send the verification email. Please try again later.")


def _esc(v: str) -> str:
    return v.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")
