from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.deps import require_auth
from app.core.config import settings
from app.core.database import get_db
from app.schemas.price import PriceOut, PriceSeriesOut
from app.services import price_repository

router = APIRouter(prefix="/prices", tags=["prices"], dependencies=[Depends(require_auth)])

RANGE_TO_DAYS = {
    "1m": 30,
    "3m": 90,
    "6m": 180,
    "1y": 365,
    "2y": 730,
}


@router.get("/{symbol}", response_model=PriceSeriesOut)
def get_prices(
    symbol: str,
    range: str = Query(default="6m", description="one of 1m,3m,6m,1y,2y,all"),
    db: Session = Depends(get_db),
):
    start = None
    if range != "all":
        days = RANGE_TO_DAYS.get(range)
        if days is None:
            raise HTTPException(status_code=400, detail=f"invalid range: {range}")
        start = date.today() - timedelta(days=days)

    symbol_prices = price_repository.get_price_history(db, symbol.upper(), start, None)
    vnindex_prices = price_repository.get_price_history(db, settings.vnindex_symbol, start, None)

    return PriceSeriesOut(
        symbol=symbol.upper(),
        prices=[PriceOut.model_validate(p) for p in symbol_prices],
        vnindex=[PriceOut.model_validate(p) for p in vnindex_prices],
    )
