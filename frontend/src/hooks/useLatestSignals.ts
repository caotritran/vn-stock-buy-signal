import { useCallback, useEffect, useState } from 'react'
import type { LatestSignalStatus } from '../api/types'
import { getLatestSignals } from '../api/signals'

export function useLatestSignals() {
  const [latest, setLatest] = useState<LatestSignalStatus[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await getLatestSignals()
      setLatest(data)
    } catch {
      setError('Failed to load latest signal status.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  return { latest, loading, error, reload }
}
