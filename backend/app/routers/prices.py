"""Module B — Price Transparency (officers publish, everyone reads an append-only history)."""

from datetime import timezone
from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..constants import CROPS, DISTRICTS
from ..db import get_db
from ..models import PriceEntry, User
from ..schemas import LatestPriceOut, PriceIn, PriceOut
from ..security import audit, require_role

router = APIRouter(prefix="/prices", tags=["prices"])


def _aware(dt):
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _out(p: PriceEntry) -> PriceOut:
    return PriceOut(
        id=p.id, crop=p.crop, district=p.district, price=p.price, note=p.note,
        published_by=p.officer.name, published_at=_aware(p.published_at),
    )


@router.post("", response_model=PriceOut, status_code=status.HTTP_201_CREATED)
def publish_price(body: PriceIn, officer: User = Depends(require_role("officer")), db: Session = Depends(get_db)):
    # There is deliberately no edit or delete route: a correction is a new entry.
    entry = PriceEntry(crop=body.crop, district=body.district, price=body.price, note=body.note, published_by=officer.id)
    db.add(entry)
    db.flush()
    audit(db, "price_published", actor=officer, target=f"price:{entry.id}", detail=f"{body.crop}/{body.district}={body.price}")
    db.commit()
    db.refresh(entry)
    return _out(entry)


def _district_snapshot(db: Session, crop: str, before_id: int | None = None) -> tuple[int | None, int, object]:
    """Average of each district's latest price for a crop (optionally as it was before entry `before_id`)."""
    q = select(PriceEntry.district, func.max(PriceEntry.id)).where(PriceEntry.crop == crop)
    if before_id is not None:
        q = q.where(PriceEntry.id < before_id)
    latest_ids = [i for _, i in db.execute(q.group_by(PriceEntry.district))]
    if not latest_ids:
        return None, 0, None
    rows = list(db.scalars(select(PriceEntry).where(PriceEntry.id.in_(latest_ids))))
    avg = round(sum(r.price for r in rows) / len(rows))
    updated = max(_aware(r.published_at) for r in rows)
    return avg, len(rows), updated


@router.get("/latest", response_model=list[LatestPriceOut])
def latest_prices(db: Session = Depends(get_db)):
    out = []
    for crop in CROPS:
        price, n, updated = _district_snapshot(db, crop)
        if price is None:
            continue
        newest_id = db.scalar(select(func.max(PriceEntry.id)).where(PriceEntry.crop == crop))
        previous, _, _ = _district_snapshot(db, crop, before_id=newest_id)
        change = round((price - previous) / previous * 100, 1) if previous else None
        out.append(LatestPriceOut(crop=crop, price=price, previous=previous, change_pct=change, districts=n, updated_at=updated))
    return out


@router.get("/history", response_model=list[PriceOut])
def price_history(
    crop: Annotated[str | None, Query(max_length=40)] = None,
    district: Annotated[str | None, Query(max_length=60)] = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 200,
    db: Session = Depends(get_db),
):
    q = select(PriceEntry).order_by(PriceEntry.published_at.desc(), PriceEntry.id.desc()).limit(limit)
    # unknown values simply match nothing (no error details, no injection surface)
    if crop:
        q = q.where(PriceEntry.crop == (crop if crop in CROPS else "\0"))
    if district:
        q = q.where(PriceEntry.district == (district if district in DISTRICTS else "\0"))
    return [_out(p) for p in db.scalars(q)]


@router.get("/options")
def price_options():
    """Allowed crops and districts, so the UI stays in sync with server validation."""
    return {"crops": CROPS, "districts": DISTRICTS}
