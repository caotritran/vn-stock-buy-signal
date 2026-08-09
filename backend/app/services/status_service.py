"""Computes the current (as-of-latest-stored-data) 3-layer status for a watchlist item, without writing signals/sending email. Used by GET /signals/latest."""

from app.models.watchlist import Watchlist
from app.schemas.signal import LatestSignalStatus
from app.services.series_alignment import load_aligned_series
from app.services.signal_engine import evaluate_signal
from app.services.thresholds import resolve_thresholds


def compute_latest_status(db, item: Watchlist) -> LatestSignalStatus:
    thresholds = resolve_thresholds(item)
    max_lookback = max(
        thresholds.rs_window_days + 1,
        thresholds.drawdown_lookback_days,
        thresholds.rsi_period + 1,
        thresholds.volume_avg_window,
    )

    base = LatestSignalStatus(
        symbol=item.symbol,
        asset_type=item.asset_type.value,
        layer1_pass=None,
        layer2_pass=None,
        layer3_pass=None,
        buy_signal=None,
        rs_return_pct=None,
        drawdown_pct=None,
        rsi_value=None,
        volume_spike_ratio=None,
    )

    try:
        aligned_close, aligned_volume, aligned_vnindex_close, _ = load_aligned_series(
            db, item.symbol, max_lookback
        )
        result = evaluate_signal(aligned_close, aligned_volume, aligned_vnindex_close, thresholds)
    except (ValueError, KeyError) as exc:
        base.error = str(exc)
        return base

    base.layer1_pass = result.layer1_pass
    base.layer2_pass = result.layer2_pass
    base.layer3_pass = result.layer3_pass
    base.buy_signal = result.buy_signal
    base.rs_return_pct = result.rs_return_pct
    base.drawdown_pct = result.drawdown_pct
    base.rsi_value = result.rsi_value
    base.volume_spike_ratio = result.volume_spike_ratio
    return base
