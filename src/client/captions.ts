export interface CaptionState {
  sessionId: string | null
  utilizationPct: number | null
  cacheHitRate: number | null
  pressure: 'calm' | 'warm' | 'alert' | 'unknown'
  compactPulse: boolean
}

export function statusCaption(state: CaptionState, t: (key: string) => string): string {
  if (state.sessionId === null || state.utilizationPct === null) return t('captionFresh')
  if (state.compactPulse) return t('captionCompacted')
  if (state.pressure === 'alert') return t('captionPressureHigh')
  if (state.pressure === 'warm') return t('captionPressureWarm')
  if (state.cacheHitRate !== null && state.cacheHitRate >= 0.9) return t('captionCacheHigh')
  return t('captionCalm')
}
