// Shared TypeScript types matching the backend API contract exactly.
// See backend source (read-only reference) for the authoritative shapes.

export type AssetType = 'stock' | 'etf'

export interface WatchlistItem {
  id: number
  symbol: string
  asset_type: AssetType
  rs_window_days: number | null
  rs_threshold_pct: number | null
  drawdown_lookback_days: number | null
  drawdown_threshold_pct: number | null
  rsi_threshold: number | null
  volume_multiplier: number | null
  alert_email: string | null
  is_active: boolean
  created_at: string
}

// Body for POST /api/watchlist. Only `symbol` is required; the rest are
// optional and default server-side (asset_type -> "stock", is_active -> true).
export interface WatchlistCreate {
  symbol: string
  asset_type?: AssetType
  rs_window_days?: number | null
  rs_threshold_pct?: number | null
  drawdown_lookback_days?: number | null
  drawdown_threshold_pct?: number | null
  rsi_threshold?: number | null
  volume_multiplier?: number | null
  alert_email?: string | null
  is_active?: boolean
}

// Body for PATCH /api/watchlist/{id}: any subset of the optional fields.
export type WatchlistUpdate = Partial<Omit<WatchlistCreate, 'symbol'>> & {
  symbol?: string
}

export interface OHLCV {
  date: string
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export type PriceRange = '1m' | '3m' | '6m' | '1y' | '2y' | 'all'

export interface PriceHistory {
  symbol: string
  prices: OHLCV[]
  vnindex: OHLCV[]
}

export interface Signal {
  id: number
  symbol: string
  trigger_date: string
  rs_return_pct: number
  drawdown_pct: number
  rsi_value: number
  volume_spike_ratio: number
  close_price: number
  email_sent: boolean
  created_at: string
}

export interface LatestSignalStatus {
  symbol: string
  asset_type: string
  layer1_pass: boolean | null
  layer2_pass: boolean | null
  layer3_pass: boolean | null
  buy_signal: boolean | null
  rs_return_pct: number | null
  drawdown_pct: number | null
  rsi_value: number | null
  volume_spike_ratio: number | null
  error: string | null
}

export interface RunNowResult {
  run_date: string
  vnindex_fetch_error: string | null
  results: LatestSignalStatus[]
}

export interface HealthStatus {
  status: string
}

export interface LoginRequest {
  email: string
  password: string
}

export interface LoginResponse {
  access_token: string
  token_type: string
}

export interface TestEmailResult {
  sent: boolean
  error: string | null
}

export interface BackfillResult {
  symbol: string
  days_scanned: number
  signals_found: number
  signals_created: number
}

// System default thresholds used when a watchlist item's field is null.
// Kept here for display/placeholder purposes only (server is authoritative).
export const SYSTEM_DEFAULTS = {
  rs_window_days: 20,
  rs_threshold_pct: -10.0,
  drawdown_lookback_days: 60,
  drawdown_threshold_pct: -15.0,
  rsi_threshold: 35.0,
  volume_multiplier: 2.0,
} as const
