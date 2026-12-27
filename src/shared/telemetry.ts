/** Client-safe vocabulary shared by the host fold and the compact HUD. */
export const TELEMETRY_KEY = 'deepseekChanHudV1' as const
export const TELEMETRY_VERSION = 1 as const

export const AUTO_AVATAR_THRESHOLD = 40
export const WARM_THRESHOLD = 60
export const ALERT_THRESHOLD = 85

export type PressureState = 'calm' | 'warm' | 'alert' | 'unknown'
export type TelemetryCoverage = 'reported' | 'estimated' | 'mixed' | 'partial' | 'complete' | 'unavailable'

export interface CategoryTotals {
  system: number
  tools: number
  user: number
  assistantReasoning: number
  assistantAnswer: number
  toolResults: number
  freeHeadroom: number | null
}

export interface TelemetryCoverageMap {
  occupancy: TelemetryCoverage
  categories: TelemetryCoverage
  cache: TelemetryCoverage
  cost: TelemetryCoverage
}

export interface TelemetrySummary {
  key: typeof TELEMETRY_KEY
  version: typeof TELEMETRY_VERSION
  usedTokens: number | null
  contextLimit: number | null
  utilizationPct: number | null
  cacheHitRate: number | null
  turnCount: number
  estimatedCost: number | null
  costCurrency: 'USD' | null
  categories: CategoryTotals
  pressure: PressureState
  compactPulse: boolean
  lastCompactAt: number | null
  coverage: TelemetryCoverageMap
  route: { provider: string; model: string } | null
}

export type ContextEventKind = 'inject' | 'compact' | 'prune' | 'switch'

export interface ContextEvent {
  id: number
  kind: ContextEventKind
  seq: number
  time: number
  turn: number | null
  tokenDelta: number | null
  detail: string | null
}

/** Pressure colors follow the unrounded percentage. */
export function pressureState(utilizationPct: number | null, compactPulse = false): PressureState {
  if (compactPulse) return 'alert'
  if (utilizationPct === null || !Number.isFinite(utilizationPct)) return 'unknown'
  if (utilizationPct > ALERT_THRESHOLD) return 'alert'
  if (utilizationPct >= WARM_THRESHOLD) return 'warm'
  return 'calm'
}

/** Explicit modes win; Auto follows measured load and active reasoning only. */
export function resolveAvatar(
  mode: 'auto' | 'girl' | 'child',
  utilizationPct: number | null,
  activeReasoning: boolean,
): 'girl' | 'child' {
  if (mode === 'girl' || mode === 'child') return mode
  if (activeReasoning) return 'girl'
  return utilizationPct !== null && Number.isFinite(utilizationPct) && utilizationPct >= AUTO_AVATAR_THRESHOLD
    ? 'girl' : 'child'
}

export function displayPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—'
  return `${Math.round(value)}%`
}

export function compactTokens(value: number): string {
  if (value >= 1_000_000) return `${trimZero((value / 1_000_000).toFixed(value >= 10_000_000 ? 0 : 1))}M`
  if (value >= 10_000) return `${Math.round(value / 1000)}k`
  if (value >= 1000) return `${trimZero((value / 1000).toFixed(1))}k`
  return String(Math.round(value))
}

function trimZero(value: string): string {
  return value.endsWith('.0') ? value.slice(0, -2) : value
}

/**
 * Dual-compatible active-reasoning detector across DSH 0.3.x and DSH 0.4.0+:
 * - DSH 0.3.x exposes `snapshot.legacy.partial.blocks`
 * - DSH 0.4.0+ removed `snapshot.legacy` and exposes `snapshot.nodes` (`assistant-step` with `data.status === 'running'`)
 */
export function hasActiveReasoning(snapshot: any): boolean {
  if (!snapshot || typeof snapshot !== 'object') return false
  if (snapshot.legacy?.partial?.blocks?.some((block: any) => block?.kind === 'reasoning') === true) {
    return true
  }
  const nodes = snapshot.nodes
  if (!nodes || typeof nodes !== 'object') return false
  if (Array.isArray(snapshot.order) && typeof nodes.get === 'function') {
    for (let i = snapshot.order.length - 1; i >= Math.max(0, snapshot.order.length - 12); i -= 1) {
      const node = nodes.get(snapshot.order[i])
      if (node?.kind === 'assistant-step' && node?.data?.status === 'running') {
        if (Array.isArray(node.data.blocks) && node.data.blocks.some((b: any) => b?.kind === 'reasoning')) {
          return true
        }
      }
    }
    return false
  }
  if (typeof nodes.values === 'function') {
    const list = nodes.values()
    if (Array.isArray(list)) {
      return list.some((node: any) =>
        node?.kind === 'assistant-step'
        && node?.data?.status === 'running'
        && Array.isArray(node.data.blocks)
        && node.data.blocks.some((b: any) => b?.kind === 'reasoning'))
    }
  }
  return false
}
