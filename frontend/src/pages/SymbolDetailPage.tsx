import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { MouseHandlerDataParam } from 'recharts'
import type { PriceHistory, PriceRange, Signal, WatchlistItem } from '../api/types'
import { SYSTEM_DEFAULTS } from '../api/types'
import { getPrices } from '../api/prices'
import { getSignals, getLatestSignals } from '../api/signals'
import { getWatchlist, backfillSignals } from '../api/watchlist'
import { ApiError } from '../api/client'
import { computeRSI } from '../lib/rsi'
import { formatPct, formatNumber, formatOrDash, thresholdOrDefault } from '../lib/format'
import LayerBadges from '../components/LayerBadges'
import type { LatestSignalStatus } from '../api/types'

const RANGES: { value: PriceRange; label: string }[] = [
  { value: '1m', label: '1M' },
  { value: '3m', label: '3M' },
  { value: '6m', label: '6M' },
  { value: '1y', label: '1Y' },
  { value: '2y', label: '2Y' },
  { value: 'all', label: 'All' },
]

interface ChartPoint {
  date: string
  close: number
  symbolPct: number | null
  vnindexPct: number | null
  rsi: number | null
  signalTriggered: boolean
}

function buildChartData(priceData: PriceHistory, signals: Signal[]): ChartPoint[] {
  const { prices, vnindex } = priceData
  if (prices.length === 0) return []

  const baseClose = prices[0].close
  const vnindexByDate = new Map(vnindex.map((p) => [p.date, p]))
  const firstVnindexClose = vnindex.length > 0 ? vnindex[0].close : null
  const signalDates = new Set(signals.map((s) => s.trigger_date))

  const closes = prices.map((p) => p.close)
  const rsiValues = computeRSI(closes, 14)

  return prices.map((p, i) => {
    const symbolPct = baseClose !== 0 ? (p.close / baseClose - 1) * 100 : null
    const vnPoint = vnindexByDate.get(p.date)
    const vnindexPct =
      vnPoint && firstVnindexClose && firstVnindexClose !== 0
        ? (vnPoint.close / firstVnindexClose - 1) * 100
        : null
    return {
      date: p.date,
      close: p.close,
      symbolPct,
      vnindexPct,
      rsi: rsiValues[i],
      signalTriggered: signalDates.has(p.date),
    }
  })
}

// Custom dot renderer for the close-price line: draws a red marker only on
// dates where a buy signal was triggered, so past signals can be visually
// cross-referenced against how the price moved afterwards. Every other
// point renders nothing (the line itself stays dot-free, matching the
// existing chart style).
function SignalDot(props: {
  cx?: number
  cy?: number
  payload?: ChartPoint
}) {
  const { cx, cy, payload } = props
  if (!payload?.signalTriggered || cx === undefined || cy === undefined) return null
  return (
    <circle cx={cx} cy={cy} r={5} fill="#dc2626" stroke="#fff" strokeWidth={1.5}>
      <title>Tín hiệu mua trigger ngày {payload.date}</title>
    </circle>
  )
}

interface MeasurePoint {
  index: number
  date: string
  close: number
}

function calendarDaysBetween(dateA: string, dateB: string): number {
  const msPerDay = 24 * 60 * 60 * 1000
  return Math.round((new Date(dateB).getTime() - new Date(dateA).getTime()) / msPerDay)
}

export default function SymbolDetailPage() {
  const { symbol = '' } = useParams<{ symbol: string }>()
  const [range, setRange] = useState<PriceRange>('6m')
  const [priceData, setPriceData] = useState<PriceHistory | null>(null)
  const [priceLoading, setPriceLoading] = useState(true)
  const [priceError, setPriceError] = useState<string | null>(null)

  const [watchlistItem, setWatchlistItem] = useState<WatchlistItem | null>(null)
  const [latestStatus, setLatestStatus] = useState<LatestSignalStatus | undefined>(undefined)
  const [signals, setSignals] = useState<Signal[]>([])
  const [signalsLoading, setSignalsLoading] = useState(true)
  const [signalsReloadNonce, setSignalsReloadNonce] = useState(0)

  const [backfilling, setBackfilling] = useState(false)
  const [backfillMessage, setBackfillMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const [measureMode, setMeasureMode] = useState(false)
  // At most 2 points: [start] while picking the end, [start, end] once done.
  // Kept as a single array (rather than separate start/end state) so each
  // click's "reset vs. extend" decision is made entirely inside the
  // functional setState updater, always against the latest state — never
  // against a stale closure value from the click handler's own scope.
  const [measurePoints, setMeasurePoints] = useState<MeasurePoint[]>([])

  useEffect(() => {
    let cancelled = false
    setPriceLoading(true)
    setPriceError(null)
    getPrices(symbol, range)
      .then((data) => {
        if (!cancelled) setPriceData(data)
      })
      .catch(() => {
        if (!cancelled) setPriceError('Failed to load price data.')
      })
      .finally(() => {
        if (!cancelled) setPriceLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [symbol, range])

  useEffect(() => {
    let cancelled = false
    getWatchlist()
      .then((items) => {
        if (!cancelled) setWatchlistItem(items.find((i) => i.symbol === symbol) ?? null)
      })
      .catch(() => {
        if (!cancelled) setWatchlistItem(null)
      })
    getLatestSignals()
      .then((items) => {
        if (!cancelled) setLatestStatus(items.find((i) => i.symbol === symbol))
      })
      .catch(() => {
        if (!cancelled) setLatestStatus(undefined)
      })
    setSignalsLoading(true)
    getSignals({ symbol })
      .then((data) => {
        if (!cancelled) setSignals(data)
      })
      .catch(() => {
        /* leave signals empty on error */
      })
      .finally(() => {
        if (!cancelled) setSignalsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [symbol, signalsReloadNonce])

  async function handleBackfill() {
    if (!watchlistItem) return
    setBackfilling(true)
    setBackfillMessage(null)
    try {
      const result = await backfillSignals(watchlistItem.id)
      setBackfillMessage({
        ok: true,
        text:
          result.signals_created > 0
            ? `Đã quét ${result.days_scanned} phiên, tìm thấy ${result.signals_found} ngày match, ghi thêm ${result.signals_created} tín hiệu mới.`
            : `Đã quét ${result.days_scanned} phiên, tìm thấy ${result.signals_found} ngày match (không có tín hiệu mới nào chưa ghi nhận).`,
      })
      setSignalsReloadNonce((n) => n + 1)
    } catch (err) {
      setBackfillMessage({
        ok: false,
        text: err instanceof ApiError ? err.message : 'Backfill thất bại. Vui lòng thử lại.',
      })
    } finally {
      setBackfilling(false)
    }
  }

  const chartData = useMemo(
    () => (priceData ? buildChartData(priceData, signals) : []),
    [priceData, signals],
  )

  function toggleMeasureMode() {
    setMeasureMode((on) => !on)
    setMeasurePoints([])
  }

  function handleChartClick(state: MouseHandlerDataParam) {
    if (!measureMode) return
    const rawIndex = state.activeTooltipIndex
    if (rawIndex === undefined || rawIndex === null) return
    const index = typeof rawIndex === 'number' ? rawIndex : Number(rawIndex)
    if (Number.isNaN(index)) return
    const point = chartData[index]
    if (!point) return
    const clicked: MeasurePoint = { index, date: point.date, close: point.close }

    setMeasurePoints((prev) => (prev.length >= 2 ? [clicked] : [...prev, clicked]))
  }

  const measureStart = measurePoints[0] ?? null
  const measureEnd = measurePoints.length >= 2 ? measurePoints[1] : null

  const measureResult = useMemo(() => {
    if (!measureStart || !measureEnd) return null
    const [from, to] = measureStart.index <= measureEnd.index
      ? [measureStart, measureEnd]
      : [measureEnd, measureStart]
    const pctChange = from.close !== 0 ? ((to.close - from.close) / from.close) * 100 : null
    const tradingDays = to.index - from.index
    const calendarDays = calendarDaysBetween(from.date, to.date)
    return { from, to, pctChange, tradingDays, calendarDays }
  }, [measureStart, measureEnd])

  return (
    <div className="page">
      <div className="page__header">
        <h1>{symbol}</h1>
        <Link to="/" className="btn btn--secondary">
          ← Back to watchlist
        </Link>
      </div>

      <div className="range-selector">
        {RANGES.map((r) => (
          <button
            key={r.value}
            className={`range-btn ${range === r.value ? 'range-btn--active' : ''}`}
            onClick={() => setRange(r.value)}
          >
            {r.label}
          </button>
        ))}
      </div>

      {priceLoading && <p>Loading price data…</p>}
      {priceError && <p className="form-error">{priceError}</p>}

      {!priceLoading && !priceError && chartData.length === 0 && (
        <p className="empty-state">No price data available for this symbol/range.</p>
      )}

      {!priceLoading && !priceError && chartData.length > 0 && (
        <>
          <div className="chart-card">
            <div className="page__header" style={{ marginBottom: 0 }}>
              <h3 style={{ margin: 0 }}>Giá đóng cửa (nghìn VNĐ)</h3>
              <button
                className={`btn btn--small ${measureMode ? 'btn--primary' : 'btn--secondary'}`}
                onClick={toggleMeasureMode}
              >
                📏 {measureMode ? 'Đang đo (bấm để tắt)' : 'Đo lường'}
              </button>
            </div>
            <p className="chart-caption">
              🔴 Chấm đỏ đánh dấu ngày tín hiệu mua được trigger — dùng để đối chiếu diễn biến giá
              sau đó với tín hiệu trong quá khứ.
              {measureMode && !measureResult && (
                <>
                  {' '}
                  📏 Bấm điểm bắt đầu, rồi bấm điểm kết thúc trên chart để đo % biến động và số
                  ngày giữa 2 mốc.
                </>
              )}
            </p>
            {measureResult && (
              <div className="chart-caption" style={{ fontWeight: 600 }}>
                📏 {measureResult.from.date} ({formatNumber(measureResult.from.close)}) →{' '}
                {measureResult.to.date} ({formatNumber(measureResult.to.close)}):{' '}
                <span style={{ color: (measureResult.pctChange ?? 0) >= 0 ? '#16a34a' : '#dc2626' }}>
                  {measureResult.pctChange !== null
                    ? `${measureResult.pctChange >= 0 ? '+' : ''}${measureResult.pctChange.toFixed(2)}%`
                    : 'N/A'}
                </span>{' '}
                trong {measureResult.tradingDays} phiên ({measureResult.calendarDays} ngày). Bấm lại
                trên chart để đo mốc khác.
              </div>
            )}
            <ResponsiveContainer width="100%" height={300}>
              <LineChart
                data={chartData}
                onClick={handleChartClick}
                style={{ cursor: measureMode ? 'crosshair' : undefined }}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={30} />
                <YAxis
                  tick={{ fontSize: 11 }}
                  domain={['auto', 'auto']}
                  tickFormatter={(value: number) => value.toFixed(1)}
                />
                <Tooltip
                  formatter={(value, _name, item) => [
                    typeof value === 'number'
                      ? `${value.toFixed(2)} nghìn VNĐ${
                          (item?.payload as ChartPoint | undefined)?.signalTriggered
                            ? ' 🔴 Tín hiệu mua trigger'
                            : ''
                        }`
                      : String(value),
                    'Giá đóng cửa',
                  ]}
                />
                {measureStart && (
                  <ReferenceArea
                    x1={measureStart.date}
                    x2={(measureEnd ?? measureStart).date}
                    fill="#2563eb"
                    fillOpacity={0.12}
                    stroke="#2563eb"
                    strokeOpacity={0.4}
                    style={{ pointerEvents: 'none' }}
                  />
                )}
                {measureStart && (
                  <ReferenceLine
                    x={measureStart.date}
                    stroke="#2563eb"
                    strokeDasharray="4 2"
                    style={{ pointerEvents: 'none' }}
                  />
                )}
                {measureEnd && (
                  <ReferenceLine
                    x={measureEnd.date}
                    stroke="#2563eb"
                    strokeDasharray="4 2"
                    style={{ pointerEvents: 'none' }}
                  />
                )}
                <Line
                  type="monotone"
                  dataKey="close"
                  name={symbol}
                  stroke="#2563eb"
                  dot={<SignalDot />}
                  activeDot={{ r: 4 }}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="chart-card">
            <h3>Relative performance vs VNIndex (% change from range start)</h3>
            <ResponsiveContainer width="100%" height={340}>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={30} />
                <YAxis tick={{ fontSize: 11 }} unit="%" />
                <Tooltip
                  formatter={(value, name) => [
                    typeof value === 'number' ? `${value.toFixed(2)}%` : String(value),
                    String(name),
                  ]}
                />
                <Legend />
                <ReferenceLine y={0} stroke="#ccc" />
                <Line
                  type="monotone"
                  dataKey="symbolPct"
                  name={symbol}
                  stroke="#2563eb"
                  dot={false}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="vnindexPct"
                  name="VNIndex"
                  stroke="#f59e0b"
                  dot={false}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="chart-card">
            <h3>RSI (14)</h3>
            <p className="chart-caption">
              RSI (approximate, client-computed for visualization only; see watchlist status for the
              authoritative signal RSI value).
            </p>
            <ResponsiveContainer width="100%" height={180}>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={30} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <ReferenceLine y={70} stroke="#f3b3b3" strokeDasharray="4 2" />
                <ReferenceLine y={30} stroke="#9fe0b6" strokeDasharray="4 2" />
                <Line type="monotone" dataKey="rsi" name="RSI(14)" stroke="#7c3aed" dot={false} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </>
      )}

      <div className="info-panel">
        <h3>Configuration & Status</h3>
        <div className="info-panel__grid">
          <div>
            <div className="info-panel__label">RS window / threshold</div>
            <div>
              {thresholdOrDefault(watchlistItem?.rs_window_days, SYSTEM_DEFAULTS.rs_window_days)}d /{' '}
              {thresholdOrDefault(watchlistItem?.rs_threshold_pct, SYSTEM_DEFAULTS.rs_threshold_pct)}%
            </div>
          </div>
          <div>
            <div className="info-panel__label">Drawdown lookback / threshold</div>
            <div>
              {thresholdOrDefault(watchlistItem?.drawdown_lookback_days, SYSTEM_DEFAULTS.drawdown_lookback_days)}d /{' '}
              {thresholdOrDefault(watchlistItem?.drawdown_threshold_pct, SYSTEM_DEFAULTS.drawdown_threshold_pct)}%
            </div>
          </div>
          <div>
            <div className="info-panel__label">RSI threshold</div>
            <div>{thresholdOrDefault(watchlistItem?.rsi_threshold, SYSTEM_DEFAULTS.rsi_threshold)}</div>
          </div>
          <div>
            <div className="info-panel__label">Volume multiplier</div>
            <div>{thresholdOrDefault(watchlistItem?.volume_multiplier, SYSTEM_DEFAULTS.volume_multiplier)}</div>
          </div>
          <div>
            <div className="info-panel__label">Current status</div>
            <LayerBadges status={latestStatus} watchlistItem={watchlistItem ?? undefined} />
          </div>
        </div>
        {!watchlistItem && (
          <p className="chart-caption">This symbol is not currently in the watchlist.</p>
        )}
      </div>

      <div className="page__header">
        <h3 style={{ margin: 0 }}>Past triggered signals</h3>
        {watchlistItem && (
          <button className="btn btn--secondary btn--small" onClick={handleBackfill} disabled={backfilling}>
            {backfilling ? 'Đang quét…' : 'Quét lại lịch sử (backfill)'}
          </button>
        )}
      </div>
      <p className="chart-caption">
        Quét toàn bộ lịch sử giá đã có để tìm những ngày trong quá khứ đáng lẽ đã trigger tín hiệu
        mua (theo threshold hiện tại của mã này), ghi lại để đối chiếu trên chart — không gửi email
        cho các tín hiệu quá khứ này.
      </p>
      {backfillMessage && (
        <div className={backfillMessage.ok ? 'form-hint' : 'form-error'}>{backfillMessage.text}</div>
      )}
      {signalsLoading && <p>Loading signals…</p>}
      {!signalsLoading && signals.length === 0 && <p className="empty-state">No signals recorded yet.</p>}
      {!signalsLoading && signals.length > 0 && (
        <table className="data-table">
          <thead>
            <tr>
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
                <td>{s.trigger_date}</td>
                <td>{formatNumber(s.close_price)}</td>
                <td>{formatPct(s.rs_return_pct)}</td>
                <td>{formatPct(s.drawdown_pct)}</td>
                <td>{formatNumber(s.rsi_value)}</td>
                <td>{formatNumber(s.volume_spike_ratio)}x</td>
                <td>{formatOrDash(s.email_sent ? 'Yes' : 'No')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
