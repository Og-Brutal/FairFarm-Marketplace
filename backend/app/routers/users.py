"""Profile and market-officer user/listing management (role-protected)."""

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..bidding import aware, close_due_listings
from ..db import get_db
from ..models import Bid, Listing, User
from ..schemas import OfficerListingOut, ProfileOut, UserAdminOut, mask_cnic, mask_email
from ..security import audit, get_current_user, require_role
from ..uploads import path_for

router = APIRouter(tags=["users"])


@router.get("/users/me", response_model=ProfileOut)
def my_profile(user: User = Depends(get_current_user)):
    # Even the owner only gets masked values back: no screen needs the full
    # CNIC/email, so they never leave the server for this request.
    return ProfileOut(
        name=user.name, role=user.role, status=user.status, district=user.district,
        email_masked=mask_email(user.email), cnic_masked=mask_cnic(user.cnic),
    )


officer_only = require_role("officer")


def _admin_out(u: User) -> UserAdminOut:
    return UserAdminOut(
        id=u.id, role=u.role, name=u.name, email=u.email, cnic=u.cnic, district=u.district,
        status=u.status, created_at=aware(u.created_at).isoformat(), has_cnic_photo=bool(u.cnic_photo),
    )


@router.get("/officer/users", response_model=list[UserAdminOut])
def list_users(
    role: Literal["farmer", "buyer", "all"] = "all",
    status_filter: Literal["PENDING_VERIFICATION", "VERIFIED", "REJECTED", "all"] = Query("all", alias="status"),
    officer: User = Depends(officer_only),
    db: Session = Depends(get_db),
):
    q = select(User).where(User.role.in_(("farmer", "buyer"))).order_by(User.created_at.desc())
    if role != "all":
        q = q.where(User.role == role)
    if status_filter != "all":
        q = q.where(User.status == status_filter)
    return [_admin_out(u) for u in db.scalars(q)]


def _set_status(user_id: int, new_status: str, officer: User, db: Session) -> UserAdminOut:
    u = db.get(User, user_id)
    if not u or u.role not in ("farmer", "buyer"):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    if u.status != "PENDING_VERIFICATION":
        raise HTTPException(status.HTTP_409_CONFLICT, "This account has already been reviewed.")
    u.status = new_status
    audit(db, f"{u.role}_{new_status.lower()}", actor=officer, target=f"user:{u.id}")
    db.commit()
    return _admin_out(u)


@router.post("/officer/users/{user_id}/verify", response_model=UserAdminOut)
def verify_user(user_id: int, officer: User = Depends(officer_only), db: Session = Depends(get_db)):
    return _set_status(user_id, "VERIFIED", officer, db)


@router.post("/officer/users/{user_id}/reject", response_model=UserAdminOut)
def reject_user(user_id: int, officer: User = Depends(officer_only), db: Session = Depends(get_db)):
    return _set_status(user_id, "REJECTED", officer, db)


@router.get("/officer/users/{user_id}/cnic-photo")
def user_cnic_photo(user_id: int, officer: User = Depends(officer_only), db: Session = Depends(get_db)):
    """CNIC images are never public: only a market officer can open one, and each view is audited."""
    u = db.get(User, user_id)
    path = path_for("cnic", u.cnic_photo) if u and u.role in ("farmer", "buyer") and u.cnic_photo else None
    if not path:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No CNIC photo on file")
    audit(db, "cnic_photo_viewed", actor=officer, target=f"user:{u.id}")
    db.commit()
    return FileResponse(path, headers={"Cache-Control": "no-store", "Content-Disposition": "inline"})


@router.get("/officer/listings", response_model=list[OfficerListingOut])
def monitor_listings(
    status_filter: Literal["OPEN", "SOLD", "EXPIRED", "CANCELLED", "all"] = Query("all", alias="status"),
    officer: User = Depends(officer_only),
    db: Session = Depends(get_db),
):
    """Marketplace oversight: every listing with its bid count. Amounts stay sealed
    until the deadline — even for officers — so nobody can leak them to a bidder."""
    close_due_listings(db)
    q = select(Listing).order_by(Listing.created_at.desc())
    if status_filter != "all":
        q = q.where(Listing.status == status_filter)
    listings = list(db.scalars(q))
    counts = {}
    if listings:
        rows = db.execute(
            select(Bid.listing_id, func.count(Bid.id)).where(Bid.listing_id.in_([l.id for l in listings])).group_by(Bid.listing_id)
        )
        counts = dict(rows.all())
    return [
        OfficerListingOut(
            id=l.id, farmer_name=l.farmer.name, crop=l.crop, quantity=l.quantity, unit=l.unit, min_price=l.min_price,
            district=l.district, status=l.status, ends_at=aware(l.ends_at), created_at=aware(l.created_at),
            bid_count=counts.get(l.id, 0), winning_bid=l.winner_bid.amount if l.winner_bid else None,
        )
        for l in listings
    ]
