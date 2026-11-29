"""Module A — Crop Listings (farmer creates and manages their own listings)."""

from datetime import timedelta

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse
from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..bidding import aware, close_due_listings, is_open, now_utc
from ..db import get_db
from ..models import Bid, Listing, User
from ..schemas import ListingEditIn, ListingIn, ListingOut, PartyContact
from ..security import audit, get_current_user, require_role
from ..uploads import path_for, save_image

router = APIRouter(prefix="/listings", tags=["listings"])
farmer_only = require_role("farmer")


def _out(l: Listing, bid_count: int, highest: int | None) -> ListingOut:
    closed = l.status != "OPEN" or aware(l.ends_at) <= now_utc()
    winner = None
    if l.status == "SOLD" and l.winner_bid:
        b = l.winner_bid.buyer
        # contact details are released to the farmer only after the deal is decided
        winner = PartyContact(name=b.name, phone=b.phone, district=b.district)
    return ListingOut(
        id=l.id, crop=l.crop, quantity=l.quantity, unit=l.unit, grade=l.grade, min_price=l.min_price,
        district=l.district, description=l.description, has_photo=bool(l.photo), status=l.status,
        ends_at=aware(l.ends_at), created_at=aware(l.created_at), bid_count=bid_count,
        # sealed bidding: the amount is revealed only once the server-side deadline has passed
        highest_bid=(l.winner_bid.amount if l.winner_bid else highest) if closed and l.status != "CANCELLED" else None,
        winner=winner,
    )


def _bid_stats(db: Session, listing_ids: list[int]) -> dict[int, tuple[int, int | None]]:
    if not listing_ids:
        return {}
    rows = db.execute(
        select(Bid.listing_id, func.count(Bid.id), func.max(Bid.amount))
        .where(Bid.listing_id.in_(listing_ids))
        .group_by(Bid.listing_id)
    )
    return {lid: (n, mx) for lid, n, mx in rows}


def _own_listing(db: Session, listing_id: int, user: User) -> Listing:
    listing = db.get(Listing, listing_id)
    # Same 404 for "doesn't exist" and "not yours" so IDs can't be probed (IDOR protection).
    if not listing or listing.farmer_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Listing not found")
    return listing


@router.post("", response_model=ListingOut, status_code=status.HTTP_201_CREATED)
async def create_listing(
    crop: str = Form(..., max_length=40),
    quantity: int = Form(...),
    unit: str = Form(..., max_length=20),
    grade: str = Form(..., max_length=2),
    min_price: int = Form(...),
    district: str = Form(..., max_length=60),
    duration_hours: int = Form(...),
    description: str = Form("", max_length=600),
    photo: UploadFile | None = File(None),
    farmer: User = Depends(farmer_only),
    db: Session = Depends(get_db),
):
    if farmer.status != "VERIFIED":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Your account must be verified by a market officer before you can list crops.")
    try:
        body = ListingIn(
            crop=crop, quantity=quantity, unit=unit, grade=grade, min_price=min_price,
            district=district, duration_hours=duration_hours, description=description,
        )
    except ValidationError as e:
        raise RequestValidationError([{**err, "loc": ("body", *err["loc"])} for err in e.errors()])

    stored = await save_image(photo, "listings") if photo and photo.filename else None
    listing = Listing(
        farmer_id=farmer.id, crop=body.crop, quantity=body.quantity, unit=body.unit, grade=body.grade,
        min_price=body.min_price, district=body.district, description=body.description, photo=stored,
        # deadline comes from the server clock, never from the browser
        ends_at=now_utc() + timedelta(hours=body.duration_hours),
    )
    db.add(listing)
    db.flush()
    audit(db, "listing_created", actor=farmer, target=f"listing:{listing.id}")
    db.commit()
    return _out(listing, 0, None)


@router.get("/mine", response_model=list[ListingOut])
def my_listings(farmer: User = Depends(farmer_only), db: Session = Depends(get_db)):
    close_due_listings(db)
    listings = list(db.scalars(select(Listing).where(Listing.farmer_id == farmer.id).order_by(Listing.created_at.desc())))
    stats = _bid_stats(db, [l.id for l in listings])
    return [_out(l, *stats.get(l.id, (0, None))) for l in listings]


@router.get("/{listing_id}", response_model=ListingOut)
def get_listing(listing_id: int, farmer: User = Depends(farmer_only), db: Session = Depends(get_db)):
    close_due_listings(db)
    listing = _own_listing(db, listing_id, farmer)
    return _out(listing, *_bid_stats(db, [listing.id]).get(listing.id, (0, None)))


@router.patch("/{listing_id}", response_model=ListingOut)
def edit_listing(listing_id: int, body: ListingEditIn, farmer: User = Depends(farmer_only), db: Session = Depends(get_db)):
    """Correct an open listing. Once a buyer has bid, the terms are frozen so a bid
    can't be made 'invalid' after the fact (e.g. by raising the minimum price)."""
    close_due_listings(db)
    listing = _own_listing(db, listing_id, farmer)
    bid_count, highest = _bid_stats(db, [listing.id]).get(listing.id, (0, None))
    if not is_open(listing):
        raise HTTPException(status.HTTP_409_CONFLICT, "Only an open listing can be edited.")
    if bid_count:
        raise HTTPException(status.HTTP_409_CONFLICT, "This listing already has bids, so its terms can no longer change.")
    changes = body.model_dump(exclude_none=True)
    if not changes:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Nothing to update.")
    for field, value in changes.items():
        setattr(listing, field, value)
    audit(db, "listing_edited", actor=farmer, target=f"listing:{listing.id}", detail=",".join(sorted(changes)))
    db.commit()
    return _out(listing, bid_count, highest)


@router.post("/{listing_id}/cancel", response_model=ListingOut)
def cancel_listing(listing_id: int, farmer: User = Depends(farmer_only), db: Session = Depends(get_db)):
    close_due_listings(db)
    listing = _own_listing(db, listing_id, farmer)
    bid_count, highest = _bid_stats(db, [listing.id]).get(listing.id, (0, None))
    if not is_open(listing):
        raise HTTPException(status.HTTP_409_CONFLICT, "Only an open listing can be cancelled.")
    if bid_count:
        raise HTTPException(status.HTTP_409_CONFLICT, "This listing already has bids and can no longer be cancelled.")
    listing.status = "CANCELLED"
    listing.closed_at = now_utc()
    audit(db, "listing_cancelled", actor=farmer, target=f"listing:{listing.id}")
    db.commit()
    return _out(listing, bid_count, highest)


@router.get("/{listing_id}/photo")
def listing_photo(listing_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    listing = db.get(Listing, listing_id)
    allowed = listing is not None and (
        listing.farmer_id == user.id
        or user.role == "officer"
        # buyers may see photos of listings they can bid on, or ones they won
        or (user.role == "buyer" and (is_open(listing) or (listing.winner_bid and listing.winner_bid.buyer_id == user.id)))
    )
    path = path_for("listings", listing.photo) if allowed and listing.photo else None
    if not path:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Photo not found")
    return FileResponse(path, headers={"Cache-Control": "private, max-age=300"})
