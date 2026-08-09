"""
3-layer buy-signal algorithm.

Layer 1 - Relative Strength (RS) vs VNIndex (core condition):
    RS_return_Nd = pct_change(close, N) - pct_change(vnindex_close, N)
    Trigger: RS_return_Nd <= -threshold_rs

Layer 2 - Absolute drawdown filter:
    drawdown = (close_current - highest_close_in_lookback) / highest_close_in_lookback
    Trigger: drawdown <= -threshold_dd

Layer 3 - Trend/context filter (avoid catching a falling knife):
    RSI(14, Wilder) < rsi_threshold
    AND max volume on the worst-drop day in the lookback window <= volume_multiplier * avg_volume_20d

BUY_SIGNAL = layer1 AND layer2 AND layer3

All thresholds are parameters so callers can apply per-watchlist-item overrides
falling back to system defaults.
"""

from dataclasses import dataclass

import pandas as pd


@dataclass(frozen=True)
class SignalThresholds:
    rs_window_days: int
    rs_threshold_pct: float
    drawdown_lookback_days: int
    drawdown_threshold_pct: float
    rsi_threshold: float
    volume_multiplier: float
    rsi_period: int = 14
    volume_avg_window: int = 20


@dataclass(frozen=True)
class LayerResult:
    passed: bool
    value: float


@dataclass(frozen=True)
class SignalResult:
    buy_signal: bool
    rs_return_pct: float
    drawdown_pct: float
    rsi_value: float
    volume_spike_ratio: float
    layer1_pass: bool
    layer2_pass: bool
    layer3_pass: bool


def pct_change_n(close: pd.Series, n: int) -> float:
    """% change of the latest close vs the close N sessions ago."""
    if len(close) < n + 1:
        raise ValueError(f"need at least {n + 1} closing prices, got {len(close)}")
    current = close.iloc[-1]
    past = close.iloc[-(n + 1)]
    if past == 0:
        raise ValueError("reference price is zero, cannot compute pct change")
    return (current - past) / past * 100.0


def compute_rs_return(symbol_close: pd.Series, vnindex_close: pd.Series, n: int) -> float:
    """Layer 1 raw metric: RS_return_Nd in percent."""
    symbol_pct = pct_change_n(symbol_close, n)
    vnindex_pct = pct_change_n(vnindex_close, n)
    return symbol_pct - vnindex_pct


def compute_drawdown(close: pd.Series, lookback: int) -> float:
    """Layer 2 raw metric: drawdown in percent (negative = below the recent high)."""
    if len(close) < lookback:
        raise ValueError(f"need at least {lookback} closing prices, got {len(close)}")
    window = close.iloc[-lookback:]
    highest = window.max()
    current = window.iloc[-1]
    if highest == 0:
        raise ValueError("highest close in lookback window is zero")
    return (current - highest) / highest * 100.0


def compute_rsi_wilder(close: pd.Series, period: int = 14) -> float:
    """Wilder-smoothed RSI (EMA-based, not simple moving average)."""
    if len(close) < period + 1:
        raise ValueError(f"need at least {period + 1} closing prices, got {len(close)}")

    delta = close.diff().dropna()
    gain = delta.clip(lower=0.0)
    loss = -delta.clip(upper=0.0)

    avg_gain = gain.iloc[:period].mean()
    avg_loss = loss.iloc[:period].mean()

    for i in range(period, len(delta)):
        avg_gain = (avg_gain * (period - 1) + gain.iloc[i]) / period
        avg_loss = (avg_loss * (period - 1) + loss.iloc[i]) / period

    if avg_loss == 0:
        return 100.0
    rs = avg_gain / avg_loss
    return 100.0 - (100.0 / (1.0 + rs))


def compute_volume_spike_ratio(
    close: pd.Series,
    volume: pd.Series,
    lookback: int,
    avg_window: int,
) -> float:
    """
    Ratio of "volume on the worst single-day drop within the drawdown lookback
    window" to the average volume of the most recent `avg_window` sessions.

    A high ratio means the biggest price drop in the window came with an
    outsized volume spike (idiosyncratic bad news), which layer 3 uses to
    exclude such symbols.
    """
    if len(close) < lookback or len(volume) < lookback:
        raise ValueError(f"need at least {lookback} sessions of close/volume data")
    if len(volume) < avg_window:
        raise ValueError(f"need at least {avg_window} sessions of volume data")

    close_window = close.iloc[-lookback:]
    volume_window = volume.iloc[-lookback:]

    daily_returns = close_window.diff()
    if daily_returns.isna().all() or len(daily_returns.dropna()) == 0:
        raise ValueError("not enough data to compute daily returns in lookback window")

    worst_drop_idx = daily_returns.idxmin()
    volume_on_worst_drop = volume_window.loc[worst_drop_idx]

    avg_volume = volume.iloc[-avg_window:].mean()
    if avg_volume == 0:
        return float("inf") if volume_on_worst_drop > 0 else 0.0

    return volume_on_worst_drop / avg_volume


def evaluate_signal(
    symbol_close: pd.Series,
    symbol_volume: pd.Series,
    vnindex_close: pd.Series,
    thresholds: SignalThresholds,
) -> SignalResult:
    """
    Evaluate the full 3-layer buy-signal for one symbol.

    Series must be sorted ascending by date (oldest first, latest last) and
    aligned so the last element of each series corresponds to the same
    trading date.
    """
    rs_return_pct = compute_rs_return(symbol_close, vnindex_close, thresholds.rs_window_days)
    drawdown_pct = compute_drawdown(symbol_close, thresholds.drawdown_lookback_days)
    rsi_value = compute_rsi_wilder(symbol_close, thresholds.rsi_period)
    volume_spike_ratio = compute_volume_spike_ratio(
        symbol_close,
        symbol_volume,
        thresholds.drawdown_lookback_days,
        thresholds.volume_avg_window,
    )

    layer1_pass = bool(rs_return_pct <= -abs(thresholds.rs_threshold_pct))
    layer2_pass = bool(drawdown_pct <= -abs(thresholds.drawdown_threshold_pct))
    layer3_pass = bool(
        (rsi_value < thresholds.rsi_threshold) and (volume_spike_ratio <= thresholds.volume_multiplier)
    )

    buy_signal = layer1_pass and layer2_pass and layer3_pass

    return SignalResult(
        buy_signal=buy_signal,
        rs_return_pct=float(rs_return_pct),
        drawdown_pct=float(drawdown_pct),
        rsi_value=float(rsi_value),
        volume_spike_ratio=float(volume_spike_ratio),
        layer1_pass=layer1_pass,
        layer2_pass=layer2_pass,
        layer3_pass=layer3_pass,
    )
