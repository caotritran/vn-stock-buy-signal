import { request } from './client'
import type { BackfillResult, WatchlistCreate, WatchlistItem, WatchlistUpdate } from './types'

export function getWatchlist(): Promise<WatchlistItem[]> {
  return request<WatchlistItem[]>('/api/watchlist')
}

export function createWatchlistItem(data: WatchlistCreate): Promise<WatchlistItem> {
  return request<WatchlistItem>('/api/watchlist', { method: 'POST', body: data })
}

export function updateWatchlistItem(id: number, data: WatchlistUpdate): Promise<WatchlistItem> {
  return request<WatchlistItem>(`/api/watchlist/${id}`, { method: 'PATCH', body: data })
}

export function deleteWatchlistItem(id: number): Promise<void> {
  return request<void>(`/api/watchlist/${id}`, { method: 'DELETE' })
}

export function backfillSignals(id: number): Promise<BackfillResult> {
  return request<BackfillResult>(`/api/watchlist/${id}/backfill-signals`, { method: 'POST' })
}
