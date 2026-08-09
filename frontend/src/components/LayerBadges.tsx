import type { LatestSignalStatus, WatchlistItem } from '../api/types'
import { SYSTEM_DEFAULTS } from '../api/types'
import './LayerBadges.css'

interface LayerBadgesProps {
  status: LatestSignalStatus | undefined
  watchlistItem?: WatchlistItem
}

type DotState = 'pass' | 'fail' | 'unknown'

function Dot({ label, state, title }: { label: string; state: DotState; title: string }) {
  return (
    <span className={`layer-dot layer-dot--${state}`} title={title} aria-label={title}>
      {label}
    </span>
  )
}

function stateFor(pass: boolean | null): DotState {
  if (pass === null) return 'unknown'
  return pass ? 'pass' : 'fail'
}

/**
 * Renders the 3 layer pass/fail dots plus an overall BUY SIGNAL indicator.
 * Used on both the Watchlist table and the Symbol Detail info panel so the
 * two pages stay visually consistent.
 */
export default function LayerBadges({ status, watchlistItem }: LayerBadgesProps) {
  const rsWindow = watchlistItem?.rs_window_days ?? SYSTEM_DEFAULTS.rs_window_days
  const rsThreshold = watchlistItem?.rs_threshold_pct ?? SYSTEM_DEFAULTS.rs_threshold_pct
  const ddLookback = watchlistItem?.drawdown_lookback_days ?? SYSTEM_DEFAULTS.drawdown_lookback_days
  const ddThreshold = watchlistItem?.drawdown_threshold_pct ?? SYSTEM_DEFAULTS.drawdown_threshold_pct
  const rsiThreshold = watchlistItem?.rsi_threshold ?? SYSTEM_DEFAULTS.rsi_threshold
  const volMultiplier = watchlistItem?.volume_multiplier ?? SYSTEM_DEFAULTS.volume_multiplier

  if (!status || status.error) {
    const title = status?.error ? `Insufficient data: ${status.error}` : 'No signal data available'
    return (
      <div className="layer-badges">
        <Dot label="L1" state="unknown" title={title} />
        <Dot label="L2" state="unknown" title={title} />
        <Dot label="L3" state="unknown" title={title} />
        <span className="buy-signal buy-signal--unknown" title={title}>
          —
        </span>
      </div>
    )
  }

  return (
    <div className="layer-badges">
      <Dot
        label="L1"
        state={stateFor(status.layer1_pass)}
        title={`Layer 1: Relative Strength vs VNIndex (${rsWindow}d) <= ${rsThreshold}%`}
      />
      <Dot
        label="L2"
        state={stateFor(status.layer2_pass)}
        title={`Layer 2: Absolute Drawdown (${ddLookback}d lookback) <= ${ddThreshold}%`}
      />
      <Dot
        label="L3"
        state={stateFor(status.layer3_pass)}
        title={`Layer 3: RSI(14) < ${rsiThreshold} AND worst-day volume <= ${volMultiplier}x 20d avg volume`}
      />
      {status.buy_signal ? (
        <span className="buy-signal buy-signal--yes" title="BUY SIGNAL: all 3 layers triggered">
          ✓ BUY
        </span>
      ) : (
        <span className="buy-signal buy-signal--no" title="Not all layers triggered">
          –
        </span>
      )}
    </div>
  )
}
