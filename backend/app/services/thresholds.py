from app.core.config import settings
from app.models.watchlist import Watchlist
from app.services.signal_engine import SignalThresholds


def resolve_thresholds(item: Watchlist) -> SignalThresholds:
    """Merge per-watchlist-item threshold overrides with system defaults."""
    return SignalThresholds(
        rs_window_days=item.rs_window_days or settings.default_rs_window_days,
        rs_threshold_pct=item.rs_threshold_pct
        if item.rs_threshold_pct is not None
        else settings.default_rs_threshold_pct,
        drawdown_lookback_days=item.drawdown_lookback_days or settings.default_drawdown_lookback_days,
        drawdown_threshold_pct=item.drawdown_threshold_pct
        if item.drawdown_threshold_pct is not None
        else settings.default_drawdown_threshold_pct,
        rsi_threshold=item.rsi_threshold if item.rsi_threshold is not None else settings.default_rsi_threshold,
        volume_multiplier=item.volume_multiplier
        if item.volume_multiplier is not None
        else settings.default_volume_multiplier,
        rsi_period=settings.default_rsi_period,
        volume_avg_window=settings.default_volume_avg_window,
    )
