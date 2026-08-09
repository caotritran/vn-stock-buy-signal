import { useEffect, useState } from 'react'
import type { Signal, WatchlistItem } from '../api/types'
import { getSignals } from '../api/signals'
import { getWatchlist } from '../api/watchlist'
import { formatPct, formatNumber } from '../lib/format'

export default function SignalHistoryPage() {
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([])
  const [symbolFilter, setSymbolFilter] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [signals, setSignals] = useState<Signal[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    getWatchlist()
      .then(setWatchlist)
      .catch(() => setWatchlist([]))
  }, [])

  async function loadSignals() {
    setLoading(true)
    setError(null)
    try {
      const data = await getSignals({
        symbol: symbolFilter || undefined,
        start: startDate || undefined,
        end: endDate || undefined,
      })
      setSignals(data)
    } catch {
      setError('Failed to load signal history.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadSignals()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const assetTypeBySymbol = new Map(watchlist.map((w) => [w.symbol, w.asset_type]))

  return (
    <div className="page">
      <div className="page__header">
        <h1>Signal History</h1>
      </div>

      <div className="filter-bar">
        <label className="field field--inline">
          <span>Symbol</span>
          <select value={symbolFilter} onChange={(e) => setSymbolFilter(e.target.value)}>
            <option value="">All symbols</option>
            {watchlist.map((item) => (
              <option key={item.id} value={item.symbol}>
                {item.symbol}
              </option>
            ))}
          </select>
        </label>
        <label className="field field--inline">
          <span>Start date</span>
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </label>
        <label className="field field--inline">
          <span>End date</span>
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </label>
        <button className="btn btn--primary" onClick={loadSignals} disabled={loading}>
          {loading ? 'Loading…' : 'Apply filters'}
        </button>
      </div>

      {error && <p className="form-error">{error}</p>}

      {!loading && !error && signals.length === 0 && (
        <p className="empty-state">No signals found for the selected filters.</p>
      )}

      {!loading && !error && signals.length > 0 && (
        <table className="data-table">
          <thead>
            <tr>
              <th>Symbol</th>
              <th>Type</th>
              <th>Trigger date</th>
              <th>Close price</th>
              <th>RS %</th>
              <th>Drawdown %</th>
              <th>RSI</th>
              <th>Volume spike</th>
              <th>Email sent</th>
            </tr>
          </thead>
          <tbody>
            {signals.map((s) => (
              <tr key={s.id}>
                <td>{s.symbol}</td>
                <td>{assetTypeBySymbol.get(s.symbol)?.toUpperCase() ?? '—'}</td>
                <td>{s.trigger_date}</td>
                <td>{formatNumber(s.close_price)}</td>
                <td>{formatPct(s.rs_return_pct)}</td>
                <td>{formatPct(s.drawdown_pct)}</td>
                <td>{formatNumber(s.rsi_value)}</td>
                <td>{formatNumber(s.volume_spike_ratio)}x</td>
                <td>{s.email_sent ? '✓' : '✗'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
