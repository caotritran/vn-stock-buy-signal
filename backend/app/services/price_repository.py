from datetime import date

import pandas as pd
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models.price import Price


def get_last_price_date(db: Session, symbol: str) -> date | None:
    stmt = select(Price.date).where(Price.symbol == symbol).order_by(Price.date.desc()).limit(1)
    return db.execute(stmt).scalar_one_or_none()


def upsert_prices(db: Session, symbol: str, records: list[dict]) -> int:
    """Upsert OHLCV rows for a symbol. Returns number of rows written."""
    if not records:
        return 0

    rows = [{"symbol": symbol, **r} for r in records]
    stmt = insert(Price).values(rows)
    stmt = stmt.on_conflict_do_update(
        index_elements=[Price.symbol, Price.date],
        set_={
            "open": stmt.excluded.open,
            "high": stmt.excluded.high,
            "low": stmt.excluded.low,
            "close": stmt.excluded.close,
            "volume": stmt.excluded.volume,
        },
    )
    db.execute(stmt)
    db.commit()
    return len(rows)


def get_close_and_volume_series(
    db: Session, symbol: str, lookback_days: int
) -> tuple[pd.Series, pd.Series, list[date]]:
    """
    Return (close_series, volume_series, dates) sorted ascending by date,
    limited to the most recent `lookback_days` sessions available.
    """
    stmt = (
        select(Price.date, Price.close, Price.volume)
        .where(Price.symbol == symbol)
        .order_by(Price.date.desc())
        .limit(lookback_days)
    )
    rows = db.execute(stmt).all()
    rows = list(reversed(rows))
    dates = [r.date for r in rows]
    close = pd.Series([r.close for r in rows], dtype=float)
    volume = pd.Series([r.volume for r in rows], dtype=float)
    return close, volume, dates


def get_price_history(db: Session, symbol: str, start: date | None, end: date | None) -> list[Price]:
    stmt = select(Price).where(Price.symbol == symbol)
    if start is not None:
        stmt = stmt.where(Price.date >= start)
    if end is not None:
        stmt = stmt.where(Price.date <= end)
    stmt = stmt.order_by(Price.date.asc())
    return list(db.execute(stmt).scalars().all())
