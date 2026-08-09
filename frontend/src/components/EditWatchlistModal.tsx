import { useState } from 'react'
import type { FormEvent } from 'react'
import Modal from './Modal'
import type { AssetType, WatchlistItem, WatchlistUpdate } from '../api/types'
import { SYSTEM_DEFAULTS } from '../api/types'
import { ApiError } from '../api/client'
import { updateWatchlistItem } from '../api/watchlist'
import InfoTooltip from './InfoTooltip'
import { THRESHOLD_HELP } from '../lib/thresholdHelp'

interface EditWatchlistModalProps {
  item: WatchlistItem
  onClose: () => void
  onUpdated: () => void
}

function toInputValue(value: number | null): string {
  return value === null ? '' : String(value)
}

export default function EditWatchlistModal({ item, onClose, onUpdated }: EditWatchlistModalProps) {
  const [assetType, setAssetType] = useState<AssetType>(item.asset_type)
  const [alertEmail, setAlertEmail] = useState(item.alert_email ?? '')
  const [isActive, setIsActive] = useState(item.is_active)
  const [rsWindow, setRsWindow] = useState(toInputValue(item.rs_window_days))
  const [rsThreshold, setRsThreshold] = useState(toInputValue(item.rs_threshold_pct))
  const [ddLookback, setDdLookback] = useState(toInputValue(item.drawdown_lookback_days))
  const [ddThreshold, setDdThreshold] = useState(toInputValue(item.drawdown_threshold_pct))
  const [rsiThreshold, setRsiThreshold] = useState(toInputValue(item.rsi_threshold))
  const [volMultiplier, setVolMultiplier] = useState(toInputValue(item.volume_multiplier))
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  function parseNullable(raw: string): number | null {
    if (raw.trim() === '') return null
    const n = Number(raw)
    return Number.isNaN(n) ? null : n
  }

  function buildPatch(): WatchlistUpdate {
    const patch: WatchlistUpdate = {}
    if (assetType !== item.asset_type) patch.asset_type = assetType
    const trimmedEmail = alertEmail.trim() === '' ? null : alertEmail.trim()
    if (trimmedEmail !== item.alert_email) patch.alert_email = trimmedEmail
    if (isActive !== item.is_active) patch.is_active = isActive

    const rsWindowVal = parseNullable(rsWindow)
    if (rsWindowVal !== item.rs_window_days) patch.rs_window_days = rsWindowVal

    const rsThresholdVal = parseNullable(rsThreshold)
    if (rsThresholdVal !== item.rs_threshold_pct) patch.rs_threshold_pct = rsThresholdVal

    const ddLookbackVal = parseNullable(ddLookback)
    if (ddLookbackVal !== item.drawdown_lookback_days) patch.drawdown_lookback_days = ddLookbackVal

    const ddThresholdVal = parseNullable(ddThreshold)
    if (ddThresholdVal !== item.drawdown_threshold_pct) patch.drawdown_threshold_pct = ddThresholdVal

    const rsiThresholdVal = parseNullable(rsiThreshold)
    if (rsiThresholdVal !== item.rsi_threshold) patch.rsi_threshold = rsiThresholdVal

    const volMultiplierVal = parseNullable(volMultiplier)
    if (volMultiplierVal !== item.volume_multiplier) patch.volume_multiplier = volMultiplierVal

    return patch
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const patch = buildPatch()
    if (Object.keys(patch).length === 0) {
      onClose()
      return
    }
    setSubmitting(true)
    try {
      await updateWatchlistItem(item.id, patch)
      onUpdated()
      onClose()
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message)
      } else {
        setError('Failed to update. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal title={`Edit ${item.symbol}`} onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <label className="field">
          <span>Asset type</span>
          <select value={assetType} onChange={(e) => setAssetType(e.target.value as AssetType)}>
            <option value="stock">Stock</option>
            <option value="etf">ETF</option>
          </select>
        </label>
        <label className="field">
          <span>Alert email</span>
          <input
            type="email"
            value={alertEmail}
            onChange={(e) => setAlertEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </label>
        <label className="field field--checkbox">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          <span>Active</span>
        </label>

        <div className="add-symbol-form__advanced">
          <label className="field field--inline">
            <span className="field__label">
              RS window (days)
              <InfoTooltip text={THRESHOLD_HELP.rsWindowDays} />
            </span>
            <input
              type="number"
              value={rsWindow}
              onChange={(e) => setRsWindow(e.target.value)}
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
              value={rsThreshold}
              onChange={(e) => setRsThreshold(e.target.value)}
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
              value={ddLookback}
              onChange={(e) => setDdLookback(e.target.value)}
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
              value={ddThreshold}
              onChange={(e) => setDdThreshold(e.target.value)}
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
              value={rsiThreshold}
              onChange={(e) => setRsiThreshold(e.target.value)}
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
              value={volMultiplier}
              onChange={(e) => setVolMultiplier(e.target.value)}
              placeholder={String(SYSTEM_DEFAULTS.volume_multiplier)}
            />
          </label>
        </div>

        {error && <div className="form-error">{error}</div>}

        <div className="modal__actions">
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn--primary" disabled={submitting}>
            {submitting ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
