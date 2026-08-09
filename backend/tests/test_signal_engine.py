"""
Unit tests for the 3-layer buy-signal algorithm.

Test data is fully synthetic and constructed so each case isolates the
behavior under test:
  - test_all_layers_pass: RS weak, deep drawdown, oversold RSI, no volume spike
    -> BUY_SIGNAL = True
  - test_fails_layer1_rs: symbol tracks VNIndex closely (RS not weak enough)
    -> BUY_SIGNAL = False (layer1 fails, even though price also falls)
  - test_fails_layer2_drawdown: symbol underperforms RS-wise but hasn't
    actually dropped much in absolute terms (VNIndex rallied hard instead)
    -> BUY_SIGNAL = False (layer2 fails)
  - test_fails_layer3_rsi: deep RS underperformance + drawdown, but RSI is not
    oversold (price recovered before evaluation date)
    -> BUY_SIGNAL = False (layer3 RSI fails)
  - test_fails_layer3_volume_spike: deep RS underperformance + drawdown +
    oversold RSI, but the worst drop day had an outsized volume spike
    -> BUY_SIGNAL = False (layer3 volume fails)
"""

import numpy as np
import pandas as pd
import pytest

from app.services.signal_engine import (
    SignalThresholds,
    compute_drawdown,
    compute_rs_return,
    compute_rsi_wilder,
    compute_volume_spike_ratio,
    evaluate_signal,
    pct_change_n,
)

DEFAULT_THRESHOLDS = SignalThresholds(
    rs_window_days=20,
    rs_threshold_pct=-10.0,
    drawdown_lookback_days=60,
    drawdown_threshold_pct=-15.0,
    rsi_threshold=35.0,
    volume_multiplier=2.0,
    rsi_period=14,
    volume_avg_window=20,
)


def _flat_volume(n: int, base: int = 1_000_000) -> pd.Series:
    return pd.Series([base] * n, dtype=float)


def _steady_decline_series(n: int, start: float, total_pct_drop: float) -> pd.Series:
    """Monotonic daily decline totalling total_pct_drop percent over n-1 steps."""
    end = start * (1 + total_pct_drop / 100.0)
    return pd.Series(np.linspace(start, end, n))


def _steady_rise_series(n: int, start: float, total_pct_gain: float) -> pd.Series:
    end = start * (1 + total_pct_gain / 100.0)
    return pd.Series(np.linspace(start, end, n))


class TestPctChangeAndBuildingBlocks:
    def test_pct_change_n_basic(self):
        close = pd.Series([100.0, 105.0, 95.0, 90.0])
        # last=90, n=3 -> ref=close[0]=100
        assert pct_change_n(close, 3) == pytest.approx(-10.0)

    def test_pct_change_n_insufficient_data_raises(self):
        close = pd.Series([100.0, 90.0])
        with pytest.raises(ValueError):
            pct_change_n(close, 5)

    def test_compute_drawdown_basic(self):
        close = pd.Series([100.0, 120.0, 90.0, 80.0])
        # window highest = 120, current = 80 -> (80-120)/120 = -33.33%
        dd = compute_drawdown(close, lookback=4)
        assert dd == pytest.approx(-33.3333, rel=1e-3)

    def test_compute_rsi_wilder_all_gains_is_100(self):
        close = pd.Series(np.linspace(100, 130, 20))
        rsi = compute_rsi_wilder(close, period=14)
        assert rsi == pytest.approx(100.0)

    def test_compute_rsi_wilder_all_losses_is_0(self):
        close = pd.Series(np.linspace(130, 100, 20))
        rsi = compute_rsi_wilder(close, period=14)
        assert rsi == pytest.approx(0.0)


class TestThreeLayerSignal:
    def test_all_layers_pass(self):
        n = 65
        # Symbol falls steadily and hard: -25% over 60d lookback, RSI stays low.
        symbol_close = _steady_decline_series(n, start=100.0, total_pct_drop=-25.0)
        # VNIndex is flat/up slightly over the same period -> big RS underperformance.
        vnindex_close = _steady_rise_series(n, start=1000.0, total_pct_gain=5.0)
        # Flat volume everywhere -> no spike.
        volume = _flat_volume(n)

        result = evaluate_signal(symbol_close, volume, vnindex_close, DEFAULT_THRESHOLDS)

        assert bool(result.layer1_pass) is True
        assert bool(result.layer2_pass) is True
        assert bool(result.layer3_pass) is True
        assert bool(result.buy_signal) is True
        assert result.rsi_value < 35.0
        assert result.drawdown_pct <= -15.0
        assert result.rs_return_pct <= -10.0

    def test_fails_layer1_rs(self):
        n = 65
        # Symbol and VNIndex fall by the same amount -> RS underperformance ~0.
        symbol_close = _steady_decline_series(n, start=100.0, total_pct_drop=-25.0)
        vnindex_close = _steady_decline_series(n, start=1000.0, total_pct_drop=-25.0)
        volume = _flat_volume(n)

        result = evaluate_signal(symbol_close, volume, vnindex_close, DEFAULT_THRESHOLDS)

        assert bool(result.layer1_pass) is False
        assert bool(result.buy_signal) is False
        # Sanity: drawdown alone would have passed layer 2.
        assert result.drawdown_pct <= -15.0

    def test_fails_layer2_drawdown(self):
        n = 65
        # Symbol dips modestly (-10% end-to-end), but VNIndex rallies hard
        # (+25%), producing RS underperformance past -10% while the symbol's
        # own 60d drawdown stays well short of -15%.
        symbol_close = _steady_decline_series(n, start=100.0, total_pct_drop=-10.0)
        vnindex_close = _steady_rise_series(n, start=1000.0, total_pct_gain=25.0)
        volume = _flat_volume(n)

        result = evaluate_signal(symbol_close, volume, vnindex_close, DEFAULT_THRESHOLDS)

        assert bool(result.layer1_pass) is True
        assert bool(result.layer2_pass) is False
        assert bool(result.buy_signal) is False

    def test_fails_layer3_rsi(self):
        # First, a hard decline to build up drawdown and RS underperformance...
        decline = _steady_decline_series(61, start=100.0, total_pct_drop=-42.0)
        # ...then a short, sharp rebound into the evaluation date so RSI(14)
        # -- which only looks at the most recent 14 sessions -- is no longer
        # oversold, while the 60d drawdown/20d RS windows still capture the
        # earlier drop (rebound is too short to erase either).
        rebound = _steady_rise_series(5, start=decline.iloc[-1], total_pct_gain=8.0)
        symbol_close = pd.concat([decline, rebound.iloc[1:]], ignore_index=True)
        n = len(symbol_close)
        assert n == 65

        vnindex_close = _steady_rise_series(n, start=1000.0, total_pct_gain=5.0)
        volume = _flat_volume(n)

        result = evaluate_signal(symbol_close, volume, vnindex_close, DEFAULT_THRESHOLDS)

        assert bool(result.layer1_pass) is True
        assert bool(result.layer2_pass) is True
        assert result.rsi_value >= 35.0
        assert bool(result.layer3_pass) is False
        assert bool(result.buy_signal) is False

    def test_fails_layer3_volume_spike(self):
        n = 65
        symbol_close = _steady_decline_series(n, start=100.0, total_pct_drop=-25.0)
        vnindex_close = _steady_rise_series(n, start=1000.0, total_pct_gain=5.0)

        volume = _flat_volume(n, base=1_000_000)
        # Identify the single worst daily drop within the 60d lookback window
        # (steady linear decline -> every day drops the same amount, so the
        # worst-drop day is effectively the last one to have a computable
        # diff; pandas idxmin returns the first occurrence of the minimum).
        window = symbol_close.iloc[-60:]
        diffs = window.diff()
        worst_idx = diffs.idxmin()
        # Spike volume on that day to > 2x the 20d average.
        volume.iloc[worst_idx] = 5_000_000

        result = evaluate_signal(symbol_close, volume, vnindex_close, DEFAULT_THRESHOLDS)

        assert bool(result.layer1_pass) is True
        assert bool(result.layer2_pass) is True
        assert result.rsi_value < 35.0
        assert result.volume_spike_ratio > 2.0
        assert bool(result.layer3_pass) is False
        assert bool(result.buy_signal) is False


class TestVolumeSpikeRatio:
    def test_no_spike_ratio_near_one(self):
        n = 65
        close = _steady_decline_series(n, start=100.0, total_pct_drop=-10.0)
        volume = _flat_volume(n)
        ratio = compute_volume_spike_ratio(close, volume, lookback=60, avg_window=20)
        assert ratio == pytest.approx(1.0, rel=1e-6)

    def test_spike_detected(self):
        n = 65
        close = _steady_decline_series(n, start=100.0, total_pct_drop=-10.0)
        volume = _flat_volume(n)
        worst_idx = close.iloc[-60:].diff().idxmin()
        volume.iloc[worst_idx] = 10_000_000
        ratio = compute_volume_spike_ratio(close, volume, lookback=60, avg_window=20)
        assert ratio > 2.0


class TestEdgeCases:
    def test_insufficient_history_raises(self):
        short_close = pd.Series(np.linspace(100, 90, 10))
        short_vnindex = pd.Series(np.linspace(1000, 990, 10))
        short_volume = _flat_volume(10)
        with pytest.raises(ValueError):
            evaluate_signal(short_close, short_volume, short_vnindex, DEFAULT_THRESHOLDS)

    def test_boundary_exact_threshold_triggers(self):
        # RS return exactly -10% and drawdown exactly -15% should still count
        # as triggering (<=, not strictly <).
        # Build the 60-day drawdown window directly: 5 flat "padding" days at
        # the front (outside relevance, just to give RSI/RS enough history),
        # then a window whose high is the first value and whose last value is
        # exactly -15% below that high.
        padding = pd.Series([100.0] * 5)
        window_high = 100.0
        window_last = window_high * 0.85  # exactly -15%
        window = pd.Series(np.linspace(window_high, window_last, 60))
        symbol_close = pd.concat([padding, window], ignore_index=True)
        n = len(symbol_close)
        assert n == 65

        # VNIndex flat over the RS window -> RS_return_20d equals the
        # symbol's own 20d pct change. Make that pct change exactly -10%
        # while keeping the last value (index 64 = 85.0, fixing the -15%
        # drawdown built above) unchanged: rewrite indices 44..64 as a
        # straight line from a computed starting point down to 85.0.
        last_value = symbol_close.iloc[-1]
        target_20d_ago = last_value / 0.9  # so (last - target)/target == -10%
        tail = pd.Series(np.linspace(target_20d_ago, last_value, 21))
        symbol_close = pd.concat([symbol_close.iloc[:44], tail], ignore_index=True)
        assert len(symbol_close) == n
        vnindex_close = pd.Series([1000.0] * n)

        thresholds = SignalThresholds(
            rs_window_days=20,
            rs_threshold_pct=-10.0,
            drawdown_lookback_days=60,
            drawdown_threshold_pct=-15.0,
            rsi_threshold=100.0,  # force layer3 RSI condition to always pass
            volume_multiplier=1e9,  # force layer3 volume condition to always pass
        )
        volume = _flat_volume(n)
        result = evaluate_signal(symbol_close, volume, vnindex_close, thresholds)
        assert result.rs_return_pct == pytest.approx(-10.0, rel=1e-6)
        assert bool(result.layer1_pass) is True
        assert bool(result.layer2_pass) is True
        assert bool(result.buy_signal) is True
