"""Marketplace — buyers browse open listings and place sealed bids."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..bidding import aware, bid_outcome, close_due_listings, is_open, now_utc
from ..constants import CROPS, DISTRICTS
from ..db import get_db
from ..models import Bid, Listing, User
from ..schemas import BidIn, MarketListingOut, MyBidOut, PartyContact
from ..security import audit, require_role

router = APIRouter(prefix="/market", tags=["market"])
buyer_only = require_role("buyer")


def _require_verified(buyer: User):
    if buyer.status != "VERIFIED":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Your account must be verified by a market officer before you can bid.")


def _open_listing(db: Session, listing_id: int) -> Listing:
    listing = db.get(Listing, listing_id)
    if not listing or not is_open(listing):
        # closed, cancelled and unknown listings look the same to buyers
        raise HTTPException(status.HTTP_404_NOT_FOUND, "This listing is not open for bidding.")
    return listing


def _market_out(l: Listing, bid_count: int, my_bid: int | None) -> MarketListingOut:
    return MarketListingOut(
        id=l.id, crop=l.crop, quantity=l.quantity, unit=l.unit, grade=l.grade, min_price=l.min_price,
        district=l.district, description=l.description, has_photo=bool(l.photo), ends_at=aware(l.ends_at),
        bid_count=bid_count, my_bid=my_bid,
    )


@router.get("/listings", response_model=list[MarketListingOut])
def browse(
    crop: Annotated[str | None, Query(max_length=40)] = None,
    district: Annotated[str | None, Query(max_length=60)] = None,
    buyer: User = Depends(buyer_only),
    db: Session = Depends(get_db),
):
    close_due_listings(db)
    q = select(Listing).where(Listing.status == "OPEN", Listing.ends_at > now_utc()).order_by(Listing.ends_at)
    if crop:
        q = q.where(Listing.crop == (crop if crop in CROPS else "\0"))
    if district:
        q = q.where(Listing.district == (district if district in DISTRICTS else "\0"))
    listings = list(db.scalars(q))
    ids = [l.id for l in listings]
    counts = dict(db.execute(select(Bid.listing_id, func.count(Bid.id)).where(Bid.listing_id.in_(ids)).group_by(Bid.listing_id)).all()) if ids else {}
    mine = dict(db.execute(select(Bid.listing_id, Bid.amount).where(Bid.buyer_id == buyer.id, Bid.listing_id.in_(ids))).all()) if ids else {}
    return [_market_out(l, counts.get(l.id, 0), mine.get(l.id)) for l in listings]


@router.put("/listings/{listing_id}/bid", response_model=MarketListingOut)
def place_bid(listing_id: int, body: BidIn, buyer: User = Depends(buyer_only), db: Session = Depends(get_db)):
    """Place or change your sealed bid. Rules are checked here, with the server clock."""
    _require_verified(buyer)
    close_due_listings(db)
    listing = _open_listing(db, listing_id)
    if listing.farmer_id == buyer.id:  # defensive: roles differ, but never bid on your own crop
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You cannot bid on your own listing.")
    if body.amount < listing.min_price:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"Your bid must be at least Rs {listing.min_price:,} (the farmer's minimum).")

    bid = db.scalar(select(Bid).where(Bid.listing_id == listing.id, Bid.buyer_id == buyer.id))
    if bid:
        bid.amount = body.amount
        bid.updated_at = now_utc()
        action = "bid_changed"
    else:
        bid = Bid(listing_id=listing.id, buyer_id=buyer.id, amount=body.amount)
        db.add(bid)
        action = "bid_placed"
    try:
        db.flush()
    except IntegrityError:  # two requests raced to create the same bid
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Your bid was just updated. Please try again.")
    # the amount is not written to the audit detail, keeping it sealed even from log readers
    audit(db, action, actor=buyer, target=f"listing:{listing.id}")
    db.commit()
    count = db.scalar(select(func.count(Bid.id)).where(Bid.listing_id == listing.id))
    return _market_out(listing, count, bid.amount)


@router.delete("/listings/{listing_id}/bid", status_code=status.HTTP_204_NO_CONTENT)
def withdraw_bid(listing_id: int, buyer: User = Depends(buyer_only), db: Session = Depends(get_db)):
    close_due_listings(db)
    listing = _open_listing(db, listing_id)
    bid = db.scalar(select(Bid).where(Bid.listing_id == listing.id, Bid.buyer_id == buyer.id))
    if not bid:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "You have no bid on this listing.")
    db.delete(bid)
    audit(db, "bid_withdrawn", actor=buyer, target=f"listing:{listing.id}")
    db.commit()


@router.get("/my-bids", response_model=list[MyBidOut])
def my_bids(buyer: User = Depends(buyer_only), db: Session = Depends(get_db)):
    close_due_listings(db)
    bids = list(db.scalars(select(Bid).where(Bid.buyer_id == buyer.id).order_by(Bid.updated_at.desc())))
    out = []
    for b in bids:
        l = b.listing
        outcome = bid_outcome(b)
        farmer = None
        if outcome == "WON":
            f = l.farmer
            # the farmer's phone is released only to the winning buyer, only after the deadline
            farmer = PartyContact(name=f.name, phone=f.phone, district=f.district)
        out.append(MyBidOut(
            listing_id=l.id, crop=l.crop, quantity=l.quantity, unit=l.unit, district=l.district,
            min_price=l.min_price, ends_at=aware(l.ends_at), amount=b.amount, updated_at=aware(b.updated_at),
            outcome=outcome, farmer=farmer,
        ))
    return out
