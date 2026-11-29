"""Sealed-bid auction rules, enforced on the server with the server clock."""

from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Bid, Listing
from .security import audit


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def aware(dt: datetime | None) -> datetime | None:
    if dt is not None and dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def is_open(listing: Listing) -> bool:
    return listing.status == "OPEN" and aware(listing.ends_at) > now_utc()


def close_due_listings(db: Session) -> int:
    """Close every OPEN listing whose deadline has passed.

    The highest bid at or above the minimum price wins (ties: the earliest bid).
    With no valid bid the listing EXPIRES. Runs lazily before any listing/bid
    read or write, so results never depend on a background job or the browser."""
    due = list(db.scalars(select(Listing).where(Listing.status == "OPEN", Listing.ends_at <= now_utc())))
    for listing in due:
        valid = [b for b in listing.bids if b.amount >= listing.min_price]
        winner = max(valid, key=lambda b: (b.amount, -aware(b.created_at).timestamp()), default=None)
        listing.closed_at = now_utc()
        if winner:
            listing.status = "SOLD"
            listing.winner_bid = winner
            audit(db, "listing_sold", target=f"listing:{listing.id}", detail=f"bid:{winner.id}")
        else:
            listing.status = "EXPIRED"
            audit(db, "listing_expired", target=f"listing:{listing.id}")
    if due:
        db.commit()
    return len(due)


def bid_outcome(bid: Bid) -> str:
    """What a buyer may know about their own bid."""
    listing = bid.listing
    if listing.status == "OPEN":
        return "SEALED"
    if listing.status == "CANCELLED":
        return "CANCELLED"
    if listing.status == "SOLD" and listing.winner_bid_id == bid.id:
        return "WON"
    return "LOST"
