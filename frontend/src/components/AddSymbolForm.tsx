import { useState } from 'react'
import type { FormEvent } from 'react'
import type { AssetType, WatchlistCreate } from '../api/types'
import { SYSTEM_DEFAULTS } from '../api/types'
import { ApiError } from '../api/client'
import { createWatchlistItem } from '../api/watchlist'
import InfoTooltip from './InfoTooltip'
import { THRESHOLD_HELP } from '../lib/thresholdHelp'

interface AddSymbolFormProps {
  onCreated: () => void
}

interface AdvancedFields {
  rs_window_days: string
  rs_threshold_pct: string
  drawdown_lookback_days: string
  drawdown_threshold_pct: string
  rsi_threshold: string
  volume_multiplier: string
}

const emptyAdvanced: AdvancedFields = {
  rs_window_days: '',
  rs_threshold_pct: '',
  drawdown_lookback_days: '',
  drawdown_threshold_pct: '',
  rsi_threshold: '',
  volume_multiplier: '',
}

function parseOptionalNumber(raw: string): number | null | undefined {
  if (raw.trim() === '') return undefined
  const n = Number(raw)
  return Number.isNaN(n) ? undefined : n
}

export default function AddSymbolForm({ onCreated }: AddSymbolFormProps) {
  const [symbol, setSymbol] = useState('')
  const [assetType, setAssetType] = useState<AssetType>('stock')
  const [alertEmail, setAlertEmail] = useState('')
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [advanced, setAdvanced] = useState<AdvancedFields>(emptyAdvanced)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  function updateAdvanced(field: keyof AdvancedFields, value: string) {
    setAdvanced((prev) => ({ ...prev, [field]: value }))
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    const trimmedSymbol = symbol.trim().toUpperCase()
    if (!trimmedSymbol) {
      setError('Symbol is required.')
      return
    }

    const payload: WatchlistCreate = {
      symbol: trimmedSymbol,
      asset_type: assetType,
      alert_email: alertEmail.trim() === '' ? undefined : alertEmail.trim(),
      rs_window_days: parseOptionalNumber(advanced.rs_window_days),
      rs_threshold_pct: parseOptionalNumber(advanced.rs_threshold_pct),
      drawdown_lookback_days: parseOptionalNumber(advanced.drawdown_lookback_days),
      drawdown_threshold_pct: parseOptionalNumber(advanced.drawdown_threshold_pct),
      rsi_threshold: parseOptionalNumber(advanced.rsi_threshold),
      volume_multiplier: parseOptionalNumber(advanced.volume_multiplier),
    }

    setSubmitting(true)
    try {
      await createWatchlistItem(payload)
      setSymbol('')
      setAssetType('stock')
      setAlertEmail('')
      setAdvanced(emptyAdvanced)
      setAdvancedOpen(false)
      onCreated()
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setError(`Symbol "${trimmedSymbol}" is already in the watchlist.`)
      } else if (err instanceof ApiError) {
        setError(err.message)
      } else {
        setError('Failed to add symbol. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="add-symbol-form" onSubmit={handleSubmit}>
      <div className="add-symbol-form__row">
        <label className="field field--inline">
          <span>Symbol</span>
          <input
            type="text"
            value={symbol}
            onChange={(e) => setSymbol(e.target.value.toUpperCase())}
            placeholder="e.g. FPT"
            maxLength={20}
            required
          />
        </label>
        <label className="field field--inline">
          <span>Type</span>
          <select value={assetType} onChange={(e) => setAssetType(e.target.value as AssetType)}>
            <option value="stock">Stock</option>
            <option value="etf">ETF</option>
          </select>
        </label>
        <label className="field field--inline">
          <span>Alert email (optional)</span>
          <input
            type="email"
            value={alertEmail}
            onChange={(e) => setAlertEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </label>
        <button type="submit" className="btn btn--primary" disabled={submitting}>
          {submitting ? 'Adding…' : 'Add symbol'}
        </button>
      </div>

      <button
        type="button"
        className="advanced-toggle"
        onClick={() => setAdvancedOpen((open) => !open)}
      >
        {advancedOpen ? '▾' : '▸'} Advanced (optional overrides)
      </button>

      {advancedOpen && (
        <div className="add-symbol-form__advanced">
          <label className="field field--inline">
            <span className="field__label">
              RS window (days)
              <InfoTooltip text={THRESHOLD_HELP.rsWindowDays} />
            </span>
            <input
              type="number"
              value={advanced.rs_window_days}
              onChange={(e) => updateAdvanced('rs_window_days', e.target.value)}
              placeholder={String(SYSTEM_DEFAULTS.rs_window_days)}
            />
          </label>
          <label className="field field--inline">
            <span className="field__label">
              RS threshold (%)
              <InfoTooltip text={THRESHOLD_HELP.rsThresholdPct} />
            </span>
            <input
              type="number"
              step="0.1"
              value={advanced.rs_threshold_pct}
              onChange={(e) => updateAdvanced('rs_threshold_pct', e.target.value)}
              placeholder={String(SYSTEM_DEFAULTS.rs_threshold_pct)}
            />
          </label>
          <label className="field field--inline">
            <span className="field__label">
              Drawdown lookback (days)
              <InfoTooltip text={THRESHOLD_HELP.drawdownLookbackDays} />
            </span>
            <input
              type="number"
              value={advanced.drawdown_lookback_days}
              onChange={(e) => updateAdvanced('drawdown_lookback_days', e.target.value)}
              placeholder={String(SYSTEM_DEFAULTS.drawdown_lookback_days)}
            />
          </label>
          <label className="field field--inline">
            <span className="field__label">
              Drawdown threshold (%)
              <InfoTooltip text={THRESHOLD_HELP.drawdownThresholdPct} />
            </span>
            <input
              type="number"
              step="0.1"
              value={advanced.drawdown_threshold_pct}
              onChange={(e) => updateAdvanced('drawdown_threshold_pct', e.target.value)}
              placeholder={String(SYSTEM_DEFAULTS.drawdown_threshold_pct)}
            />
          </label>
          <label className="field field--inline">
            <span className="field__label">
              RSI threshold
              <InfoTooltip text={THRESHOLD_HELP.rsiThreshold} />
            </span>
            <input
              type="number"
              step="0.1"
              value={advanced.rsi_threshold}
              onChange={(e) => updateAdvanced('rsi_threshold', e.target.value)}
              placeholder={String(SYSTEM_DEFAULTS.rsi_threshold)}
            />
          </label>
          <label className="field field--inline">
            <span className="field__label">
              Volume multiplier
              <InfoTooltip text={THRESHOLD_HELP.volumeMultiplier} />
            </span>
            <input
              type="number"
              step="0.1"
              value={advanced.volume_multiplier}
              onChange={(e) => updateAdvanced('volume_multiplier', e.target.value)}
              placeholder={String(SYSTEM_DEFAULTS.volume_multiplier)}
            />
          </label>
        </div>
      )}

      {error && <div className="form-error">{error}</div>}
    </form>
  )
}
