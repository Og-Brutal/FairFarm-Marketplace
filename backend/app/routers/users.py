"""Profile and market-officer user management (role-protected)."""

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import User
from ..schemas import FarmerAdminOut, ProfileOut, mask_cnic, mask_phone
from ..uploads import path_for
from ..security import audit, get_current_user, require_role

router = APIRouter(tags=["users"])


@router.get("/users/me", response_model=ProfileOut)
def my_profile(user: User = Depends(get_current_user)):
    # Even the owner only gets masked values back: the full CNIC/phone are not
    # needed by any farmer screen, so they never leave the server for this role.
    return ProfileOut(
        name=user.name, role=user.role, status=user.status, district=user.district,
        phone_masked=mask_phone(user.phone), cnic_masked=mask_cnic(user.cnic),
    )


officer_only = require_role("officer")


@router.get("/officer/farmers", response_model=list[FarmerAdminOut])
def list_farmers(
    status_filter: Literal["PENDING_VERIFICATION", "VERIFIED", "REJECTED", "all"] = Query("PENDING_VERIFICATION", alias="status"),
    officer: User = Depends(officer_only),
    db: Session = Depends(get_db),
):
    q = select(User).where(User.role == "farmer").order_by(User.created_at.desc())
    if status_filter != "all":
        q = q.where(User.status == status_filter)
    return [
        FarmerAdminOut(
            id=u.id, name=u.name, phone=u.phone, cnic=u.cnic, district=u.district,
            status=u.status, created_at=u.created_at.isoformat(), has_cnic_photo=bool(u.cnic_photo),
        )
        for u in db.scalars(q)
    ]


def _set_status(farmer_id: int, new_status: str, officer: User, db: Session) -> FarmerAdminOut:
    farmer = db.get(User, farmer_id)
    if not farmer or farmer.role != "farmer":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Farmer not found")
    if farmer.status != "PENDING_VERIFICATION":
        raise HTTPException(status.HTTP_409_CONFLICT, "This farmer has already been reviewed.")
    farmer.status = new_status
    audit(db, f"farmer_{new_status.lower()}", actor=officer, target=f"user:{farmer.id}")
    db.commit()
    return FarmerAdminOut(
        id=farmer.id, name=farmer.name, phone=farmer.phone, cnic=farmer.cnic, district=farmer.district,
        status=farmer.status, created_at=farmer.created_at.isoformat(), has_cnic_photo=bool(farmer.cnic_photo),
    )


@router.post("/officer/farmers/{farmer_id}/verify", response_model=FarmerAdminOut)
def verify_farmer(farmer_id: int, officer: User = Depends(officer_only), db: Session = Depends(get_db)):
    return _set_status(farmer_id, "VERIFIED", officer, db)


@router.post("/officer/farmers/{farmer_id}/reject", response_model=FarmerAdminOut)
def reject_farmer(farmer_id: int, officer: User = Depends(officer_only), db: Session = Depends(get_db)):
    return _set_status(farmer_id, "REJECTED", officer, db)


@router.get("/officer/farmers/{farmer_id}/cnic-photo")
def farmer_cnic_photo(farmer_id: int, officer: User = Depends(officer_only), db: Session = Depends(get_db)):
    """CNIC images are never public: only a market officer can open one, and each view is audited."""
    farmer = db.get(User, farmer_id)
    path = path_for("cnic", farmer.cnic_photo) if farmer and farmer.role == "farmer" and farmer.cnic_photo else None
    if not path:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No CNIC photo on file")
    audit(db, "cnic_photo_viewed", actor=officer, target=f"user:{farmer.id}")
    db.commit()
    return FileResponse(path, headers={"Cache-Control": "no-store", "Content-Disposition": "inline"})
