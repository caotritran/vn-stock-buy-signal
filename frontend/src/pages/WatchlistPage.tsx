import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useWatchlist } from '../hooks/useWatchlist'
import { useLatestSignals } from '../hooks/useLatestSignals'
import { deleteWatchlistItem } from '../api/watchlist'
import { runNow } from '../api/signals'
import { ApiError } from '../api/client'
import { formatPct, formatNumber } from '../lib/format'
import type { RunNowResult, WatchlistItem } from '../api/types'
import AddSymbolForm from '../components/AddSymbolForm'
import EditWatchlistModal from '../components/EditWatchlistModal'
import LayerBadges from '../components/LayerBadges'
import RunNowBanner from '../components/RunNowBanner'
import Toast from '../components/Toast'
import TestEmailModal from '../components/TestEmailModal'

export default function WatchlistPage() {
  const { watchlist, loading, error, reload } = useWatchlist()
  const { latest, reload: reloadLatest } = useLatestSignals()
  const [editingItem, setEditingItem] = useState<WatchlistItem | null>(null)
  const [runResult, setRunResult] = useState<RunNowResult | null>(null)
  const [runError, setRunError] = useState<string | null>(null)
  const [running, setRunning] = useState(false)
  const [testEmailOpen, setTestEmailOpen] = useState(false)

  const latestBySymbol = new Map(latest.map((l) => [l.symbol, l]))

  async function handleDelete(item: WatchlistItem) {
    const confirmed = window.confirm(`Remove ${item.symbol} from the watchlist?`)
    if (!confirmed) return
    try {
      await deleteWatchlistItem(item.id)
      await reload()
    } catch {
      window.alert('Failed to delete symbol. Please try again.')
    }
  }

  async function handleRunNow() {
    setRunning(true)
    setRunError(null)
    setRunResult(null)
    try {
      const result = await runNow()
      setRunResult(result)
      await reloadLatest()
    } catch (err) {
      if (err instanceof ApiError) {
        setRunError(err.message)
      } else {
        setRunError('Failed to trigger run. Please try again.')
      }
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="page">
      <div className="page__header">
        <h1>Watchlist</h1>
        <div className="page__header-actions">
          <button className="btn btn--secondary" onClick={() => setTestEmailOpen(true)}>
            Gửi email thử
          </button>
          <button className="btn btn--primary" onClick={handleRunNow} disabled={running}>
            {running ? 'Running…' : 'Run Now'}
          </button>
        </div>
      </div>

      {runResult && <RunNowBanner result={runResult} onDismiss={() => setRunResult(null)} />}
      {runError && <Toast message={runError} onDismiss={() => setRunError(null)} />}

      <AddSymbolForm onCreated={reload} />

      {loading && <p>Loading watchlist…</p>}
      {error && <p className="form-error">{error}</p>}

      {!loading && !error && watchlist.length === 0 && (
        <p className="empty-state">No symbols yet. Add one above to get started.</p>
      )}

      {!loading && !error && watchlist.length > 0 && (
        <table className="data-table">
          <thead>
            <tr>
              <th>Symbol</th>
              <th>Type</th>
              <th>Layers</th>
              <th>RS %</th>
              <th>Drawdown %</th>
              <th>RSI</th>
              <th>Active</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {watchlist.map((item) => {
              const status = latestBySymbol.get(item.symbol)
              return (
                <tr key={item.id}>
                  <td>
                    <Link to={`/symbols/${item.symbol}`}>{item.symbol}</Link>
                  </td>
                  <td>
                    <span className={`badge badge--${item.asset_type}`}>{item.asset_type.toUpperCase()}</span>
                  </td>
                  <td>
                    <LayerBadges status={status} watchlistItem={item} />
                  </td>
                  <td>{formatPct(status?.rs_return_pct)}</td>
                  <td>{formatPct(status?.drawdown_pct)}</td>
                  <td>{formatNumber(status?.rsi_value)}</td>
                  <td>{item.is_active ? 'Yes' : 'No'}</td>
                  <td className="data-table__actions">
                    <button className="btn btn--small" onClick={() => setEditingItem(item)}>
                      Edit
                    </button>
                    <button className="btn btn--small btn--danger" onClick={() => handleDelete(item)}>
                      Delete
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}

      {editingItem && (
        <EditWatchlistModal
          item={editingItem}
          onClose={() => setEditingItem(null)}
          onUpdated={reload}
        />
      )}

      {testEmailOpen && <TestEmailModal onClose={() => setTestEmailOpen(false)} />}
    </div>
  )
}
