// Simple client-side RSI(14) computed with Wilder's smoothing, for the
// Symbol Detail page chart ONLY. This is a visualization aid; the
// authoritative RSI value used for signal generation is computed
// server-side and shown via the watchlist / latest-signals status.
//
// Standard method: seed the first average gain/loss as a simple average of
// the first `period` deltas, then apply Wilder's smoothing for the rest.
// Returns an array the same length as `closes`, with `null` for indices
// where RSI cannot yet be computed (first `period` points).

export function computeRSI(closes: number[], period = 14): (number | null)[] {
  const result: (number | null)[] = new Array(closes.length).fill(null)
  if (closes.length <= period) {
    return result
  }

  const deltas: number[] = []
  for (let i = 1; i < closes.length; i++) {
    deltas.push(closes[i] - closes[i - 1])
  }

  let gainSum = 0
  let lossSum = 0
  for (let i = 0; i < period; i++) {
    const delta = deltas[i]
    if (delta > 0) gainSum += delta
    else lossSum += -delta
  }
  let avgGain = gainSum / period
  let avgLoss = lossSum / period

  const rsiAt = (): number => {
    if (avgLoss === 0) return 100
    const rs = avgGain / avgLoss
    return 100 - 100 / (1 + rs)
  }

  // First RSI value lands at the index right after the seed window
  // (closes index `period`, since deltas[period - 1] is the last seed delta).
  result[period] = rsiAt()

  for (let i = period; i < deltas.length; i++) {
    const delta = deltas[i]
    const gain = delta > 0 ? delta : 0
    const loss = delta < 0 ? -delta : 0
    avgGain = (avgGain * (period - 1) + gain) / period
    avgLoss = (avgLoss * (period - 1) + loss) / period
    result[i + 1] = rsiAt()
  }

  return result
}
