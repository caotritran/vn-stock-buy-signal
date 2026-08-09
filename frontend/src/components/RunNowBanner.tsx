import type { RunNowResult } from '../api/types'
import './RunNowBanner.css'

interface RunNowBannerProps {
  result: RunNowResult
  onDismiss: () => void
}

export default function RunNowBanner({ result, onDismiss }: RunNowBannerProps) {
  const buySignalCount = result.results.filter((r) => r.buy_signal === true).length
  const errorEntries = result.results.filter((r) => r.error)

  return (
    <div className="run-now-banner">
      <button className="run-now-banner__close" onClick={onDismiss} aria-label="Dismiss">
        ×
      </button>
      <div className="run-now-banner__summary">
        <strong>Run completed:</strong> {result.run_date} — {buySignalCount} buy signal
        {buySignalCount === 1 ? '' : 's'} found, {errorEntries.length} error
        {errorEntries.length === 1 ? '' : 's'}.
      </div>
      {result.vnindex_fetch_error && (
        <div className="run-now-banner__error">VNIndex fetch error: {result.vnindex_fetch_error}</div>
      )}
      {errorEntries.length > 0 && (
        <ul className="run-now-banner__error-list">
          {errorEntries.map((entry) => (
            <li key={entry.symbol}>
              {entry.symbol}: {entry.error}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
