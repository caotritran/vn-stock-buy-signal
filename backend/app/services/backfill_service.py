"""
Backfill historical buy signals for a watchlist item.

Unlike the daily job (which only evaluates the latest trading session),
this walks every trading day already stored in `prices` and evaluates the
3-layer signal as if that day were "today" - using only price history up to
and including that day (no look-ahead). Any day whose signal matches gets
recorded in `signals` (skipping dates that already have a signal row), so
past opportunities can be cross-referenced against how the price moved
afterwards.

Backfilled signals never send email - only the daily job's "newly
triggered" path does that, to avoid a flood of alerts for old, already-past
opportunities the first time backfill runs.
"""

from dataclasses import dataclass
from datetime import date

import pandas as pd
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.price import Price
from app.models.watchlist import Watchlist
from app.services import signal_repository
from app.services.signal_engine import evaluate_signal
from app.services.thresholds import resolve_thresholds


@dataclass
class BackfillResult:
    symbol: str
    days_scanned: int
    signals_found: int
    signals_created: int


def _load_full_series(db: Session, symbol: str) -> tuple[pd.Series, pd.Series, list[date]]:
    """All stored (close, volume, date) for a symbol, ascending by date - no lookback limit."""
    stmt = select(Price.date, Price.close, Price.volume).where(Price.symbol == symbol).order_by(Price.date.asc())
    rows = db.execute(stmt).all()
    dates = [r.date for r in rows]
    close = pd.Series([r.close for r in rows], dtype=float)
    volume = pd.Series([r.volume for r in rows], dtype=float)
    return close, volume, dates


def backfill_signals_for_item(
    db: Session,
    item: Watchlist,
    scan_lookback_days: int | None = None,
    exclude_latest_date: bool = False,
) -> BackfillResult:
    """
    scan_lookback_days: how many of the most recent trading days to scan for
    signals. None (default) scans the full stored history. Does not affect
    how much history is available to compute each day's indicators (RS
    window, drawdown lookback, etc. still need their own full lookback per
    day) - it only limits which *trigger dates* get evaluated/recorded.

    exclude_latest_date: skip the most recent trading day entirely. Used by
    the daily job's auto-backfill so it never races with that same job's own
    "newly triggered" signal/email logic for today's session, which would
    otherwise create a duplicate `signals` row for today (no unique
    constraint on (symbol, trigger_date)) and one of the two copies would
    incorrectly have email_sent=False.
    """
    thresholds = resolve_thresholds(item)
    max_lookback = max(
        thresholds.rs_window_days + 1,
        thresholds.drawdown_lookback_days,
        thresholds.rsi_period + 1,
        thresholds.volume_avg_window,
    )

    symbol_close, symbol_volume, symbol_dates = _load_full_series(db, item.symbol)
    vnindex_close, _, vnindex_dates = _load_full_series(db, settings.vnindex_symbol)

    if not symbol_dates or not vnindex_dates:
        return BackfillResult(symbol=item.symbol, days_scanned=0, signals_found=0, signals_created=0)

    common_dates = sorted(set(symbol_dates) & set(vnindex_dates))
    if len(common_dates) < max_lookback:
        return BackfillResult(symbol=item.symbol, days_scanned=0, signals_found=0, signals_created=0)

    symbol_idx = {d: i for i, d in enumerate(symbol_dates)}
    vnindex_idx = {d: i for i, d in enumerate(vnindex_dates)}

    # Reindex both series onto the common trading-date axis once, then slice
    # growing windows off of that - avoids re-filtering per iteration.
    aligned_close = symbol_close.iloc[[symbol_idx[d] for d in common_dates]].reset_index(drop=True)
    aligned_volume = symbol_volume.iloc[[symbol_idx[d] for d in common_dates]].reset_index(drop=True)
    aligned_vnindex_close = vnindex_close.iloc[[vnindex_idx[d] for d in common_dates]].reset_index(drop=True)

    existing_signal_dates = {
        s.trigger_date for s in signal_repository.list_signals(db, item.symbol, None, None)
    }

    days_scanned = 0
    signals_found = 0
    signals_created = 0

    start_i = max_lookback - 1
    if scan_lookback_days is not None:
        start_i = max(start_i, len(common_dates) - scan_lookback_days)

    end_i = len(common_dates) - 1 if exclude_latest_date else len(common_dates)

    for i in range(start_i, end_i):
        trigger_date = common_dates[i]
        days_scanned += 1

        window_close = aligned_close.iloc[: i + 1]
        window_volume = aligned_volume.iloc[: i + 1]
        window_vnindex_close = aligned_vnindex_close.iloc[: i + 1]

        try:
            result = evaluate_signal(window_close, window_volume, window_vnindex_close, thresholds)
        except (ValueError, KeyError):
            continue

        if not result.buy_signal:
            continue

        signals_found += 1
        if trigger_date in existing_signal_dates:
            continue

        signal_repository.create_signal(
            db,
            symbol=item.symbol,
            trigger_date=trigger_date,
            rs_return_pct=result.rs_return_pct,
            drawdown_pct=result.drawdown_pct,
            rsi_value=result.rsi_value,
            volume_spike_ratio=result.volume_spike_ratio,
            close_price=float(window_close.iloc[-1]),
            email_sent=False,
        )
        existing_signal_dates.add(trigger_date)
        signals_created += 1

    return BackfillResult(
        symbol=item.symbol,
        days_scanned=days_scanned,
        signals_found=signals_found,
        signals_created=signals_created,
    )
