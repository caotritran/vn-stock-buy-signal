from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import require_auth
from app.core.database import get_db
from app.models.watchlist import Watchlist
from app.schemas.backfill import BackfillResultOut
from app.schemas.watchlist import WatchlistCreate, WatchlistOut, WatchlistUpdate
from app.services.backfill_service import backfill_signals_for_item

router = APIRouter(prefix="/watchlist", tags=["watchlist"], dependencies=[Depends(require_auth)])


@router.get("", response_model=list[WatchlistOut])
def list_watchlist(db: Session = Depends(get_db)):
    return list(db.execute(select(Watchlist).order_by(Watchlist.symbol)).scalars().all())


@router.post("", response_model=WatchlistOut, status_code=status.HTTP_201_CREATED)
def create_watchlist_item(payload: WatchlistCreate, db: Session = Depends(get_db)):
    item = Watchlist(**payload.model_dump())
    db.add(item)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail=f"symbol {payload.symbol} already in watchlist") from exc
    db.refresh(item)
    return item


@router.patch("/{item_id}", response_model=WatchlistOut)
def update_watchlist_item(item_id: int, payload: WatchlistUpdate, db: Session = Depends(get_db)):
    item = db.get(Watchlist, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="watchlist item not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(item, field, value)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_watchlist_item(item_id: int, db: Session = Depends(get_db)):
    item = db.get(Watchlist, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="watchlist item not found")
    db.delete(item)
    db.commit()


@router.post("/{item_id}/backfill-signals", response_model=BackfillResultOut)
def backfill_signals(
    item_id: int,
    months: int | None = Query(
        default=None,
        ge=1,
        le=60,
        description="Only scan the most recent N months of trading days. Omit to scan full stored history.",
    ),
    db: Session = Depends(get_db),
):
    """
    Scan the symbol's stored price history and record any day whose 3-layer
    signal would have matched, using thresholds as currently configured for
    this watchlist item. Does not send email for the resulting signals -
    only lets past opportunities show up on the price chart and in signal
    history for reference.
    """
    item = db.get(Watchlist, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="watchlist item not found")
    scan_lookback_days = months * 21 if months is not None else None  # ~21 trading days/month
    result = backfill_signals_for_item(db, item, scan_lookback_days)
    return BackfillResultOut(
        symbol=result.symbol,
        days_scanned=result.days_scanned,
        signals_found=result.signals_found,
        signals_created=result.signals_created,
    )
