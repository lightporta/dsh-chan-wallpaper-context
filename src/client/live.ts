/** Tiny in-memory bridge from the mounted session HUD to the root Home avatar. */
export interface LiveContext {
  sessionId: string | null
  utilizationPct: number | null
  reasoning: boolean
  cacheHitRate: number | null
  pressure: 'calm' | 'warm' | 'alert' | 'unknown'
  compactPulse: boolean
}

const EMPTY: LiveContext = {
  sessionId: null, utilizationPct: null, reasoning: false,
  cacheHitRate: null, pressure: 'unknown', compactPulse: false,
}
let owner: symbol | null = null
let snapshot: LiveContext = EMPTY
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of [...listeners]) listener()
}

/** Latest mounted session wins; a late unmount from the previous session is ignored. */
export function publishLive(id: symbol, context: Omit<LiveContext, 'sessionId'> & { sessionId: string }): void {
  owner = id
  if (snapshot.sessionId === context.sessionId && snapshot.utilizationPct === context.utilizationPct
    && snapshot.reasoning === context.reasoning && snapshot.cacheHitRate === context.cacheHitRate
    && snapshot.pressure === context.pressure && snapshot.compactPulse === context.compactPulse) return
  snapshot = { ...context }
  emit()
}

export function clearLive(id: symbol): void {
  if (owner !== id) return
  owner = null
  if (snapshot === EMPTY) return
  snapshot = EMPTY
  emit()
}

export function subscribeLive(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function getLiveSnapshot(): LiveContext {
  return snapshot
}
