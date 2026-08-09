import { request } from './client'
import type { LatestSignalStatus, RunNowResult, Signal } from './types'

export interface SignalsQuery {
  symbol?: string
  start?: string
  end?: string
}

export function getSignals(query: SignalsQuery = {}): Promise<Signal[]> {
  const params = new URLSearchParams()
  if (query.symbol) params.set('symbol', query.symbol)
  if (query.start) params.set('start', query.start)
  if (query.end) params.set('end', query.end)
  const qs = params.toString()
  return request<Signal[]>(`/api/signals${qs ? `?${qs}` : ''}`)
}

export function getLatestSignals(): Promise<LatestSignalStatus[]> {
  return request<LatestSignalStatus[]>('/api/signals/latest')
}

export function runNow(): Promise<RunNowResult> {
  return request<RunNowResult>('/api/run-now', { method: 'POST' })
}
