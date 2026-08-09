"""
The daily EOD job:
  1. Fetch VNIndex EOD (incremental).
  2. Fetch each active watchlist symbol's EOD (incremental).
  3. Upsert into `prices`.
  4. Evaluate the 3-layer signal for each symbol.
  5. On a NEW buy signal (not already triggered on the prior session),
     record it in `signals` and send an email.
  6. try/except per symbol so one bad symbol never aborts the whole batch.
"""

import logging
from dataclasses import dataclass
from datetime import date, datetime, timezone

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.watchlist import Watchlist
from app.services import price_repository, signal_repository
from app.services.backfill_service import backfill_signals_for_item
from app.services.email_service import build_signal_email, send_email
from app.services.series_alignment import load_aligned_series
from app.services.signal_engine import SignalResult, evaluate_signal
from app.services.thresholds import resolve_thresholds
from app.services.vnstock_client import VnstockFetchError, fetch_eod_ohlcv, fetch_vnindex_eod

logger = logging.getLogger(__name__)


@dataclass
class SymbolJobOutcome:
    symbol: str
    success: bool
    error: str | None = None
    signal: SignalResult | None = None
    new_signal_recorded: bool = False
    email_sent: bool = False


@dataclass
class JobReport:
    run_date: date
    vnindex_fetch_error: str | None
    outcomes: list[SymbolJobOutcome]


def _fetch_and_store_vnindex(db: Session) -> str | None:
    try:
        last_date = price_repository.get_last_price_date(db, settings.vnindex_symbol)
        records = fetch_vnindex_eod(last_date)
        price_repository.upsert_prices(db, settings.vnindex_symbol, records)
        return None
    except VnstockFetchError as exc:
        logger.error("VNIndex fetch failed: %s", exc)
        return str(exc)


def _fetch_and_store_symbol(db: Session, symbol: str) -> str | None:
    try:
        last_date = price_repository.get_last_price_date(db, symbol)
        records = fetch_eod_ohlcv(symbol, last_date)
        price_repository.upsert_prices(db, symbol, records)
        return None
    except VnstockFetchError as exc:
        logger.error("fetch failed for %s: %s", symbol, exc)
        return str(exc)


def _process_symbol(db: Session, item: Watchlist) -> SymbolJobOutcome:
    fetch_error = _fetch_and_store_symbol(db, item.symbol)
    if fetch_error:
        return SymbolJobOutcome(symbol=item.symbol, success=False, error=fetch_error)

    thresholds = resolve_thresholds(item)
    max_lookback = max(
        thresholds.rs_window_days + 1,
        thresholds.drawdown_lookback_days,
        thresholds.rsi_period + 1,
        thresholds.volume_avg_window,
    )

    try:
        aligned_close, aligned_volume, aligned_vnindex_close, common_dates = load_aligned_series(
            db, item.symbol, max_lookback
        )
        result = evaluate_signal(aligned_close, aligned_volume, aligned_vnindex_close, thresholds)
        latest_trading_date = common_dates[-1]
    except (ValueError, KeyError) as exc:
        logger.error("signal computation failed for %s: %s", item.symbol, exc)
        return SymbolJobOutcome(symbol=item.symbol, success=False, error=str(exc))

    outcome = SymbolJobOutcome(symbol=item.symbol, success=True, signal=result)

    # First time this item has enough history to compute a signal at all,
    # auto-backfill its full available history once so past opportunities
    # show up on the chart/signal history right away, without the user
    # having to remember to click "backfill" manually. Never sends email
    # (backfill_signals_for_item never does) and never repeats.
    if item.backfilled_at is None:
        try:
            backfill_signals_for_item(db, item, exclude_latest_date=True)
        except Exception:  # noqa: BLE001 - auto-backfill must never block the daily signal
            logger.exception("auto-backfill failed for %s", item.symbol)
        item.backfilled_at = datetime.now(timezone.utc)
        db.commit()

    if not result.buy_signal:
        return outcome

    # Determine the previous trading session to avoid re-alerting on an
    # already-signaled condition that is still true today.
    previous_session_date = common_dates[-2] if len(common_dates) >= 2 else None
    already_signaled_yesterday = (
        previous_session_date is not None
        and signal_repository.was_triggered_yesterday_session(db, item.symbol, previous_session_date)
    )

    if already_signaled_yesterday:
        return outcome

    close_price = float(aligned_close.iloc[-1])
    email_sent = False
    try:
        msg = build_signal_email(
            item,
            latest_trading_date,
            close_price,
            result.rs_return_pct,
            result.drawdown_pct,
            result.rsi_value,
        )
        send_email(msg)
        email_sent = True
    except Exception as exc:  # noqa: BLE001 - never let email failure block signal recording
        logger.error("failed to send alert email for %s: %s", item.symbol, exc)

    signal_repository.create_signal(
        db,
        symbol=item.symbol,
        trigger_date=latest_trading_date,
        rs_return_pct=result.rs_return_pct,
        drawdown_pct=result.drawdown_pct,
        rsi_value=result.rsi_value,
        volume_spike_ratio=result.volume_spike_ratio,
        close_price=close_price,
        email_sent=email_sent,
    )
    outcome.new_signal_recorded = True
    outcome.email_sent = email_sent
    return outcome


def run_daily_job(db: Session, watchlist_items: list[Watchlist]) -> JobReport:
    vnindex_error = _fetch_and_store_vnindex(db)

    outcomes: list[SymbolJobOutcome] = []
    for item in watchlist_items:
        if not item.is_active:
            continue
        try:
            outcome = _process_symbol(db, item)
        except Exception as exc:  # noqa: BLE001 - one symbol must never crash the batch
            logger.exception("unexpected error processing %s", item.symbol)
            outcome = SymbolJobOutcome(symbol=item.symbol, success=False, error=str(exc))
        outcomes.append(outcome)

    return JobReport(run_date=date.today(), vnindex_fetch_error=vnindex_error, outcomes=outcomes)
