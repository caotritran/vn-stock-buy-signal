import { request } from './client'
import type { PriceHistory, PriceRange } from './types'

export function getPrices(symbol: string, range: PriceRange = '6m'): Promise<PriceHistory> {
  const params = new URLSearchParams({ range })
  return request<PriceHistory>(`/api/prices/${encodeURIComponent(symbol)}?${params.toString()}`)
}
