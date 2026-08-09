from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.signal import Signal


def get_latest_signal(db: Session, symbol: str) -> Signal | None:
    stmt = (
        select(Signal)
        .where(Signal.symbol == symbol)
        .order_by(Signal.trigger_date.desc())
        .limit(1)
    )
    return db.execute(stmt).scalar_one_or_none()


def was_triggered_yesterday_session(db: Session, symbol: str, previous_session_date: date) -> bool:
    """Whether this symbol already had a signal on the prior trading session."""
    latest = get_latest_signal(db, symbol)
    return latest is not None and latest.trigger_date == previous_session_date


def create_signal(
    db: Session,
    symbol: str,
    trigger_date: date,
    rs_return_pct: float,
    drawdown_pct: float,
    rsi_value: float,
    volume_spike_ratio: float,
    close_price: float,
    email_sent: bool,
) -> Signal:
    signal = Signal(
        symbol=symbol,
        trigger_date=trigger_date,
        rs_return_pct=rs_return_pct,
        drawdown_pct=drawdown_pct,
        rsi_value=rsi_value,
        volume_spike_ratio=volume_spike_ratio,
        close_price=close_price,
        email_sent=email_sent,
    )
    db.add(signal)
    db.commit()
    db.refresh(signal)
    return signal


def list_signals(db: Session, symbol: str | None, start: date | None, end: date | None) -> list[Signal]:
    stmt = select(Signal)
    if symbol:
        stmt = stmt.where(Signal.symbol == symbol)
    if start:
        stmt = stmt.where(Signal.trigger_date >= start)
    if end:
        stmt = stmt.where(Signal.trigger_date <= end)
    stmt = stmt.order_by(Signal.trigger_date.desc())
    return list(db.execute(stmt).scalars().all())
