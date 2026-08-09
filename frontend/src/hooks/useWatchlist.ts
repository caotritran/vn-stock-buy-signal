import { useCallback, useEffect, useState } from 'react'
import type { WatchlistItem } from '../api/types'
import { getWatchlist } from '../api/watchlist'

export function useWatchlist() {
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await getWatchlist()
      setWatchlist(data)
    } catch {
      setError('Failed to load watchlist.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  return { watchlist, loading, error, reload }
}
