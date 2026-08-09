from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_auth
from app.core.database import get_db
from app.models.watchlist import Watchlist
from app.schemas.signal import LatestSignalStatus, SignalOut
from app.services import signal_repository
from app.services.status_service import compute_latest_status

router = APIRouter(prefix="/signals", tags=["signals"], dependencies=[Depends(require_auth)])


@router.get("", response_model=list[SignalOut])
def list_signals(
    symbol: str | None = Query(default=None),
    start: date | None = Query(default=None),
    end: date | None = Query(default=None),
    db: Session = Depends(get_db),
):
    return signal_repository.list_signals(db, symbol.upper() if symbol else None, start, end)


@router.get("/latest", response_model=list[LatestSignalStatus])
def latest_signal_status(db: Session = Depends(get_db)):
    items = list(db.execute(select(Watchlist).where(Watchlist.is_active.is_(True))).scalars().all())
    return [compute_latest_status(db, item) for item in items]
