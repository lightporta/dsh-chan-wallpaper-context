import type { LiveContext } from './live.ts'

export type PetMood = 'fresh' | 'calm' | 'thinking' | 'cache' | 'warm' | 'pressure' | 'compact'

export function petMood(live: LiveContext, patting = false): PetMood | 'pat' {
  if (patting) return 'pat'
  if (live.compactPulse) return 'compact'
  if (live.pressure === 'alert') return 'pressure'
  if (live.reasoning) return 'thinking'
  if (live.sessionId === null || live.utilizationPct === null) return 'fresh'
  if (live.pressure === 'warm') return 'warm'
  if (live.cacheHitRate !== null && live.cacheHitRate >= 0.9) return 'cache'
  return 'calm'
}
