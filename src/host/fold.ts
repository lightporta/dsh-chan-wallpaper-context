import {
  TELEMETRY_KEY,
  TELEMETRY_VERSION,
  WARM_THRESHOLD,
  ALERT_THRESHOLD,
  pressureState,
  type CategoryTotals,
  type ContextEvent,
  type ContextEventKind,
  type TelemetrySummary,
} from '../shared/telemetry.ts'
import { estimateCost, type RouteIdentity, type TokenBuckets } from './pricing.ts'

export const MAX_SURFACE_NODES = 512
export const MAX_CONTEXT_EVENTS = 128
export const MAX_EVENT_TURNS = 64
export const STATE_VERSION = 1

export type SurfaceCategory = 'system' | 'user' | 'assistantReasoning' | 'assistantAnswer' | 'toolResults'

export interface SurfaceNode {
  seq: number
  category: SurfaceCategory
  tokens: number
}

interface UsageTotals {
  inputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  outputTokens: number
  samples: number
  cacheKnownSamples: number
}

interface LastUsageSample extends TokenBuckets {
  turn: number
  step: number
  cost: number | null
  priced: boolean
}

interface PricingTotals {
  totalCost: number
  pricedSamples: number
  unknownSamples: number
}

interface PendingCompact {
  id: string
  startSeq: number
  startTime: number
  turn: number | null
  beforeSurfaceTokens: number
  delta: number | null
}

interface PendingPrune {
  eventId: number
  beforeSurfaceTokens: number
}

interface SurfaceClaim {
  start: number
  end: number
  tokens: number
}

export interface TelemetryState {
  stateVersion: typeof STATE_VERSION
  nodes: SurfaceNode[]
  surfaceTokens: number
  surfacePartial: boolean
  toolsTokens: number
  surfaceClaim: SurfaceClaim | null
  pressureTokens: number | null
  projectedTokens: number | null
  sampledSurfaceTokens: number | null
  contextLimit: number | null
  route: RouteIdentity | null
  headerRoute: RouteIdentity | null
  usage: UsageTotals
  lastUsage: LastUsageSample | null
  pricing: PricingTotals
  turnCount: number
  lastCompletedTurn: number | null
  events: ContextEvent[]
  nextEventId: number
  lastCompactAt: number | null
  compactPulse: boolean
  pendingCompact: PendingCompact | null
  pendingPrune: PendingPrune | null
}

export interface MinimalEvent {
  type: string
  seq: number
  time: number
  data: any
  surfaceOp?: any
}

export interface TelemetrySchema<T> {
  parse(value: unknown): T
}

function isObject(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function finiteCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function sanitizeCount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return 0
  return Math.min(Number.MAX_SAFE_INTEGER, Math.floor(value))
}

function extractShadowClaim(data: any): SurfaceClaim | null {
  const range = data?.shadowedRange
  if (isObject(range) && typeof range.start === 'number' && typeof range.end === 'number') {
    return { start: range.start, end: range.end, tokens: sanitizeCount(data?.shadowedTokenCount) }
  }
  if (Array.isArray(data?.shadowedSeqs) && data.shadowedSeqs.length > 0) {
    const seqs = data.shadowedSeqs.filter((item: unknown): item is number => typeof item === 'number' && Number.isFinite(item))
    if (seqs.length > 0) {
      let start = seqs[0], end = seqs[0]
      for (const s of seqs) {
        if (s < start) start = s
        if (s > end) end = s
      }
      return { start, end, tokens: sanitizeCount(data?.shadowedTokenCount) }
    }
  }
  return null
}

function schema<T>(validator: (value: unknown) => value is T): TelemetrySchema<T> {
  return {
    parse(value: unknown): T {
      if (!validator(value)) throw new TypeError('dsh-chan-wallpaper-context: invalid telemetry payload')
      return value
    },
  }
}

function emptyUsage(): UsageTotals {
  return {
    inputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0,
    samples: 0, cacheKnownSamples: 0,
  }
}

export function initTelemetryState(): TelemetryState {
  return {
    stateVersion: STATE_VERSION,
    nodes: [],
    surfaceTokens: 0,
    surfacePartial: false,
    toolsTokens: 0,
    surfaceClaim: null,
    pressureTokens: null,
    projectedTokens: null,
    sampledSurfaceTokens: null,
    contextLimit: null,
    route: null,
    headerRoute: null,
    usage: emptyUsage(),
    lastUsage: null,
    pricing: { totalCost: 0, pricedSamples: 0, unknownSamples: 0 },
    turnCount: 0,
    lastCompletedTurn: null,
    events: [],
    nextEventId: 1,
    lastCompactAt: null,
    compactPulse: false,
    pendingCompact: null,
    pendingPrune: null,
  }
}

// --- Fixed-density estimator, matching the host's documented fallback. ---
const CHARS_PER_TOKEN = 4
const BLOCK_OVERHEAD = 4
const ROLE_OVERHEAD = 4

export function estimateBlockTokens(block: any): number {
  if (!isObject(block)) return BLOCK_OVERHEAD + Math.ceil(JSON.stringify(block ?? null).length / CHARS_PER_TOKEN)
  switch (block.type) {
    case 'text':
    case 'reasoning':
      return Math.ceil(String(block.text ?? '').length / CHARS_PER_TOKEN) + BLOCK_OVERHEAD
    case 'tool-call':
      return Math.ceil(String(block.name ?? '').length / CHARS_PER_TOKEN)
        + Math.ceil(String(block.arguments ?? '').length / CHARS_PER_TOKEN) + BLOCK_OVERHEAD
    default:
      return BLOCK_OVERHEAD + Math.ceil(JSON.stringify(block).length / CHARS_PER_TOKEN)
  }
}

export function estimateBlocks(content: readonly any[] | undefined): number {
  if (!Array.isArray(content)) return 0
  let total = 0
  for (const block of content) total += estimateBlockTokens(block)
  return total
}

export function estimateSystemMessage(message: any): number {
  if (!Array.isArray(message?.content)) return 0
  let chars = 0
  for (const block of message.content) {
    const text = block?.type === 'text' ? String(block.text ?? '').trim() : JSON.stringify(block)
    if (!text) continue
    if (chars > 0) chars += 2
    chars += text.length
  }
  return chars === 0 ? 0 : Math.ceil(chars / CHARS_PER_TOKEN) + ROLE_OVERHEAD
}

export function estimateMessageTokens(message: any): number {
  if (message?.role === 'system') return estimateSystemMessage(message)
  return estimateBlocks(message?.content) + ROLE_OVERHEAD
}

export function estimateToolsTokens(tools: unknown): number {
  if (!Array.isArray(tools) || tools.length === 0) return 0
  return Math.ceil(JSON.stringify(tools).length / CHARS_PER_TOKEN) + BLOCK_OVERHEAD
}

// --- Surface and transport helpers. ---
function surfaceNodes(event: MinimalEvent): SurfaceNode[] {
  const seq = event.seq
  const message = event.data?.message
  switch (event.type) {
    case 'system/message':
    case 'developer/message':
      return [{ seq, category: 'system', tokens: event.type === 'system/message' ? estimateSystemMessage(message) : estimateMessageTokens(message) }]
    case 'user/message':
      return [{ seq, category: 'user', tokens: estimateMessageTokens(message) }]
    case 'tool/result':
      return [{ seq, category: 'toolResults', tokens: estimateMessageTokens(message) }]
    case 'assistant/message': {
      if (!Array.isArray(message?.content)) return [{ seq, category: 'assistantAnswer', tokens: ROLE_OVERHEAD }]
      let reasoning = 0, answer = ROLE_OVERHEAD
      for (const block of message.content) {
        const tokens = estimateBlockTokens(block)
        if (block?.type === 'reasoning') reasoning += tokens
        else answer += tokens
      }
      const result: SurfaceNode[] = []
      if (reasoning > 0) result.push({ seq, category: 'assistantReasoning', tokens: reasoning })
      result.push({ seq, category: 'assistantAnswer', tokens: answer })
      return result
    }
    default:
      return []
  }
}

function isSurfaceEvent(type: string): boolean {
  return type === 'system/message' || type === 'developer/message' || type === 'user/message'
    || type === 'assistant/message' || type === 'tool/result'
}

function isReplace(op: unknown): op is { op: 'replace'; startSeq: number; endSeq: number } {
  return isObject(op) && op.op === 'replace' && typeof op.startSeq === 'number' && typeof op.endSeq === 'number'
}

function recalcProjection(state: TelemetryState): number | null {
  if (state.pressureTokens === null || state.sampledSurfaceTokens === null) return null
  return Math.max(0, state.pressureTokens + state.surfaceTokens - state.sampledSurfaceTokens)
}

function cloneState(state: TelemetryState, patch: Partial<TelemetryState> = {}): TelemetryState {
  return { ...state, ...patch }
}

function appendEvent(state: TelemetryState, kind: ContextEventKind, seq: number, time: number, turn: number | null, tokenDelta: number | null, detail: string | null): { events: ContextEvent[]; nextEventId: number } {
  const event: ContextEvent = { id: state.nextEventId, kind, seq, time, turn, tokenDelta, detail }
  let events = [...state.events, event]
  if (events.length > MAX_CONTEXT_EVENTS) events = events.slice(events.length - MAX_CONTEXT_EVENTS)
  // Bound number of distinct turns as well as total entries.
  while (new Set(events.map(item => item.turn).filter((item): item is number => item !== null)).size > MAX_EVENT_TURNS) {
    const firstTurn = events.find(item => item.turn !== null)?.turn
    if (firstTurn === undefined) break
    const index = events.findIndex(item => item.turn === firstTurn)
    events = [...events.slice(0, index), ...events.slice(index + 1)]
  }
  return { events, nextEventId: state.nextEventId + 1 }
}

function applySurface(state: TelemetryState, event: MinimalEvent): TelemetryState {
  if (!isSurfaceEvent(event.type)) return state
  const added = surfaceNodes(event)
  const addedTokens = added.reduce((sum, node) => sum + node.tokens, 0)
  const op = event.surfaceOp ?? 'append'

  if (!isReplace(op)) {
    if (op !== 'append') return state
    let nodes = [...state.nodes, ...added]
    let surfacePartial = state.surfacePartial
    if (nodes.length > MAX_SURFACE_NODES) {
      nodes = nodes.slice(nodes.length - MAX_SURFACE_NODES)
      surfacePartial = true
    }
    let next = cloneState(state, {
      nodes,
      surfaceTokens: state.surfaceTokens + addedTokens,
      surfacePartial,
      surfaceClaim: null,
      pendingPrune: null,
    })
    next = cloneState(next, { projectedTokens: recalcProjection(next) })
    if (event.type === 'user/message' && isInjectedUserMessage(event)) {
      next = cloneState(next, appendEvent(next, 'inject', event.seq, event.time, event.data?.turn ?? null, addedTokens, injectionDetail(event)))
    }
    return next
  }

  let nodes = [...state.nodes]
  const startIndex = nodes.findIndex(node => node.seq === op.startSeq)
  const endIndex = nodes.map(node => node.seq).lastIndexOf(op.endSeq)
  const known = startIndex !== -1 && endIndex !== -1 && startIndex <= endIndex
  let removedTokens = 0
  if (known) {
    removedTokens = nodes.slice(startIndex, endIndex + 1).reduce((sum, node) => sum + node.tokens, 0)
    nodes.splice(startIndex, endIndex - startIndex + 1, ...added)
  } else {
    // The bounded window no longer holds the entire replaced range. Keep the
    // scalar total anchored using the host's adjacent shadow-price claim when
    // possible, and mark categories as partial.
    nodes.push(...added)
  }
  const claim = state.surfaceClaim
  const claimed = claim !== null && claim.start === op.startSeq && claim.end === op.endSeq
  if (claimed) removedTokens = claim.tokens
  let surfacePartial = state.surfacePartial || !known
  if (nodes.length > MAX_SURFACE_NODES) {
    nodes = nodes.slice(nodes.length - MAX_SURFACE_NODES)
    surfacePartial = true
  }
  let next = cloneState(state, {
    nodes,
    surfaceTokens: Math.max(0, state.surfaceTokens - removedTokens + addedTokens),
    surfacePartial,
    surfaceClaim: null,
  })
  next = cloneState(next, { projectedTokens: recalcProjection(next) })

  if (state.pendingCompact !== null) {
    next = cloneState(next, {
      pendingCompact: {
        ...state.pendingCompact,
        delta: next.surfaceTokens - state.pendingCompact.beforeSurfaceTokens,
      },
    })
  }
  if (state.pendingPrune !== null) {
    const delta = next.surfaceTokens - state.pendingPrune.beforeSurfaceTokens
    const events = state.events.map(item => item.id === state.pendingPrune?.eventId ? { ...item, tokenDelta: delta } : item)
    next = cloneState(next, { events, pendingPrune: null })
  }
  return next
}

const INJECT_KINDS = new Set([
  'agent-instructions', 'agent-inject', 'agent-message', 'inject', 'context-inject',
  'ptc-mode', 'skill-invocation', 'skill-catalog', 'plan-mode', 'goal', 'goal-round',
  'time-context', 'tmux-context', 'latest-reminder', 'tool-jobs', 'tool-todo',
  'timeline-priority', 'repeat-tool-reminder', 'cua-activity', 'cua-held-inputs', 'cua-inputs-released',
])
const INJECT_FORMS = new Set(['instructions', 'catalog', 'snapshot', 'notice', 'relay', 'recall'])

function injectionSource(event: MinimalEvent): any {
  return event.data?.source
}

function isInjectedUserMessage(event: MinimalEvent): boolean {
  if (event.type !== 'user/message' || event.surfaceOp !== 'append') return false
  const source = injectionSource(event)
  if (!isObject(source)) return false
  const kind = typeof source.kind === 'string' ? source.kind : ''
  const form = typeof source.form === 'string' ? source.form : ''
  if (kind === 'user' || kind === 'model' || kind === 'tool' || kind === 'system-prompt' || kind === 'compact-checkpoint') return false
  if (INJECT_FORMS.has(form)) return true
  return INJECT_KINDS.has(kind)
}

function injectionDetail(event: MinimalEvent): string | null {
  const source = event.data?.source
  if (!isObject(source)) return null
  return typeof source.kind === 'string' ? source.kind.slice(0, 80) : null
}

function asUsage(usage: any): { buckets: TokenBuckets; cacheKnown: boolean } | null {
  if (!isObject(usage) || !finiteCount(usage.inputTokens) || !finiteCount(usage.outputTokens)) return null
  const cacheRead = usage.cacheReadTokens
  const cacheWrite = usage.cacheWriteTokens
  return {
    buckets: {
      inputTokens: sanitizeCount(usage.inputTokens),
      cacheReadTokens: sanitizeCount(cacheRead),
      cacheWriteTokens: sanitizeCount(cacheWrite),
      outputTokens: sanitizeCount(usage.outputTokens),
    },
    cacheKnown: finiteCount(cacheRead) && finiteCount(cacheWrite),
  }
}

function usageOfEvent(event: MinimalEvent): { buckets: TokenBuckets; cacheKnown: boolean } | null {
  if (event.type === 'assistant/message' && event.data?.usage !== undefined) {
    return asUsage(event.data.usage)
  }
  if (event.type !== 'assistant/message' && event.type !== 'assistant/attempt') return null
  const stream = event.data?.stream
  if (!Array.isArray(stream)) return null
  for (let index = stream.length - 1; index >= 0; index -= 1) {
    const record = stream[index]
    if (record?.type === 'chunk' && record.chunk?.type === 'usage') return asUsage(record.chunk.usage)
  }
  return null
}

function routeFrom(value: any): RouteIdentity | null {
  if (!isObject(value) || typeof value.provider !== 'string' || typeof value.model !== 'string') return null
  if (!value.provider || !value.model) return null
  return { provider: value.provider.slice(0, 120), model: value.model.slice(0, 160) }
}

function sameRoute(left: RouteIdentity | null, right: RouteIdentity | null): boolean {
  return left === right || (left !== null && right !== null && left.provider === right.provider && left.model === right.model)
}

function applyUsage(state: TelemetryState, event: MinimalEvent): TelemetryState {
  const sample = usageOfEvent(event)
  if (sample === null) return state
  const turn = typeof event.data?.turn === 'number' ? event.data.turn : -1
  const step = typeof event.data?.step === 'number' ? event.data.step : -1
  const previous = state.lastUsage !== null && state.lastUsage.turn === turn && state.lastUsage.step === step
    ? state.lastUsage : null
  const use = state.usage
  const pricing = state.pricing

  const nextUsage: UsageTotals = {
    inputTokens: sanitizeCount(use.inputTokens - (previous?.inputTokens ?? 0) + sample.buckets.inputTokens),
    cacheReadTokens: sanitizeCount(use.cacheReadTokens - (previous?.cacheReadTokens ?? 0) + sample.buckets.cacheReadTokens),
    cacheWriteTokens: sanitizeCount(use.cacheWriteTokens - (previous?.cacheWriteTokens ?? 0) + sample.buckets.cacheWriteTokens),
    outputTokens: sanitizeCount(use.outputTokens - (previous?.outputTokens ?? 0) + sample.buckets.outputTokens),
    samples: sanitizeCount(use.samples - (previous ? 1 : 0) + 1),
    cacheKnownSamples: sanitizeCount(use.cacheKnownSamples - (previous ? 1 : 0) + (sample.cacheKnown ? 1 : 0)),
  }
  const cost = estimateCost(state.route, sample.buckets)
  const priced = cost !== null
  const nextPricing: PricingTotals = {
    totalCost: Math.max(0, pricing.totalCost - (previous?.cost ?? 0) + (cost ?? 0)),
    pricedSamples: pricing.pricedSamples - (previous?.priced ? 1 : 0) + (priced ? 1 : 0),
    unknownSamples: pricing.unknownSamples - (previous && !previous.priced ? 1 : 0) + (priced ? 0 : 1),
  }
  const pressureTokens = sample.buckets.inputTokens + sample.buckets.cacheReadTokens + sample.buckets.cacheWriteTokens
  const lastUsage: LastUsageSample = {
    turn, step,
    ...sample.buckets,
    cost,
    priced,
  }
  let next = cloneState(state, {
    usage: nextUsage,
    pricing: nextPricing,
    lastUsage,
    pressureTokens,
    sampledSurfaceTokens: state.surfaceTokens,
    compactPulse: false,
  })
  next = cloneState(next, { projectedTokens: recalcProjection(next) })
  return next
}

export function foldTelemetry(state: TelemetryState, event: MinimalEvent): TelemetryState {
  const type = event?.type
  if (typeof type !== 'string') return state

  // Like the host surface fold, an adjacent claim expires when any other
  // event arrives first. Pending compaction itself waits for its bracketed end.
  const clearsPrune = state.pendingPrune !== null && type !== 'tool/result' && type !== 'compaction/prune'
  const clearsClaim = state.surfaceClaim !== null && !isSurfaceEvent(type)
    && type !== 'compaction/summary' && type !== 'compaction/prune'
  if (clearsPrune || clearsClaim) {
    state = cloneState(state, {
      ...(clearsPrune ? { pendingPrune: null } : {}),
      ...(clearsClaim ? { surfaceClaim: null } : {}),
    })
  }

  if (type === 'llm/retry-started') {
    if (state.lastUsage === null) return state
    if (state.lastUsage.turn !== event.data?.turn || state.lastUsage.step !== event.data?.step) return state
    return cloneState(state, { lastUsage: null })
  }

  if (type === 'assistant/message' || type === 'assistant/attempt') {
    let next = applyUsage(state, event)
    if (type === 'assistant/message' && isSurfaceEvent(type)) next = applySurface(next, event)
    else if (next.surfaceClaim !== null) next = cloneState(next, { surfaceClaim: null })
    return next
  }

  if (isSurfaceEvent(type)) {
    return applySurface(state, event)
  }

  switch (type) {
    case 'request/context': {
      const limit = finiteCount(event.data?.contextWindow) && event.data.contextWindow > 0
        ? Math.floor(event.data.contextWindow) : null
      const route = routeFrom(event.data)
      if (limit === state.contextLimit && sameRoute(route, state.route)) return state
      return cloneState(state, {
        contextLimit: limit,
        route: route ?? state.route,
        surfaceClaim: null,
      })
    }
    case 'request/header': {
      const header = event.data?.header
      const route = routeFrom(header?.config)
      const toolsTokens = estimateToolsTokens(header?.tools)
      let next = state
      if (toolsTokens !== state.toolsTokens) next = cloneState(next, { toolsTokens })
      if (route !== null) {
        const isSwitch = state.headerRoute !== null && !sameRoute(state.headerRoute, route)
        if (!sameRoute(route, state.headerRoute)) {
          next = cloneState(next, { headerRoute: route })
          if (isSwitch) {
            const detail = `${state.headerRoute!.provider}/${state.headerRoute!.model} → ${route.provider}/${route.model}`.slice(0, 200)
            next = cloneState(next, appendEvent(next, 'switch', event.seq, event.time, null, null, detail))
          }
        }
        if (!sameRoute(route, state.route)) next = cloneState(next, { route })
      }
      if (state.surfaceClaim !== null) next = cloneState(next, { surfaceClaim: null })
      return next
    }
    case 'step/end': {
      const turn = typeof event.data?.turn === 'number' ? event.data.turn : null
      if (turn === null || turn === state.lastCompletedTurn) return state
      return cloneState(state, { turnCount: state.turnCount + 1, lastCompletedTurn: turn })
    }
    case 'compaction/summary': {
      const data = event.data
      const id = typeof data?.compactionId === 'string' ? data.compactionId : String(data?.compactionId ?? event.seq)
      const claim = extractShadowClaim(data)
      return cloneState(state, {
        pendingCompact: {
          id, startSeq: event.seq, startTime: event.time, turn: null,
          beforeSurfaceTokens: state.surfaceTokens, delta: null,
        },
        surfaceClaim: claim,
      })
    }
    case 'compaction/end': {
      const id = typeof event.data?.compactionId === 'string' ? event.data.compactionId : String(event.data?.compactionId ?? '')
      if (event.data?.error !== undefined) {
        return state.pendingCompact?.id === id ? cloneState(state, { pendingCompact: null, surfaceClaim: null }) : state
      }
      const pending = state.pendingCompact?.id === id ? state.pendingCompact : null
      let next = cloneState(state, {
        pendingCompact: null,
        surfaceClaim: null,
        lastCompactAt: event.time,
        compactPulse: true,
      })
      next = cloneState(next, appendEvent(next, 'compact', event.seq, event.time, pending?.turn ?? null, pending?.delta ?? null, null))
      return next
    }
    case 'compaction/prune': {
      const data = event.data
      const claim = extractShadowClaim(data)
      const tokenDelta = -sanitizeCount(data?.shadowedTokenCount)
      let next = cloneState(state, { surfaceClaim: claim })
      next = cloneState(next, appendEvent(next, 'prune', event.seq, event.time, null, tokenDelta, null))
      const latest = next.events[next.events.length - 1]
      return cloneState(next, {
        pendingPrune: latest?.kind === 'prune' ? { eventId: latest.id, beforeSurfaceTokens: state.surfaceTokens } : null,
      })
    }
    default:
      if (state.surfaceClaim !== null) return cloneState(state, { surfaceClaim: null })
      return state
  }
}

export function categoryTotals(state: TelemetryState, usedTokens: number | null, contextLimit: number | null): CategoryTotals {
  const totals: CategoryTotals = {
    system: 0, tools: state.toolsTokens, user: 0,
    assistantReasoning: 0, assistantAnswer: 0, toolResults: 0, freeHeadroom: null,
  }
  for (const node of state.nodes) totals[node.category] += node.tokens
  if (usedTokens !== null && contextLimit !== null) totals.freeHeadroom = Math.max(0, contextLimit - usedTokens)
  return totals
}

export function telemetryView(state: TelemetryState): TelemetrySummary {
  const usedTokens = state.projectedTokens ?? state.pressureTokens
  const contextLimit = state.contextLimit
  const utilizationPct = usedTokens !== null && contextLimit !== null && contextLimit > 0
    ? (100 * usedTokens) / contextLimit : null
  const denominator = state.usage.inputTokens + state.usage.cacheReadTokens + state.usage.cacheWriteTokens
  const cacheHitRate = denominator > 0 ? state.usage.cacheReadTokens / denominator : null
  const pricing = state.pricing
  const costCoverage: TelemetrySummary['coverage']['cost'] = pricing.pricedSamples > 0 && pricing.unknownSamples === 0
    ? 'complete' : pricing.pricedSamples > 0 ? 'partial' : 'unavailable'
  const cacheCoverage: TelemetrySummary['coverage']['cache'] = state.usage.samples === 0
    ? 'unavailable' : state.usage.cacheKnownSamples === state.usage.samples ? 'complete' : 'partial'
  const occupancyCoverage: TelemetrySummary['coverage']['occupancy'] = state.pressureTokens === null
    ? 'unavailable' : state.projectedTokens !== null && state.projectedTokens !== state.pressureTokens ? 'mixed' : 'reported'
  return {
    key: TELEMETRY_KEY,
    version: TELEMETRY_VERSION,
    usedTokens,
    contextLimit,
    utilizationPct,
    cacheHitRate,
    turnCount: state.turnCount,
    estimatedCost: pricing.pricedSamples > 0 && pricing.unknownSamples === 0
      ? Math.round(pricing.totalCost * 1e8) / 1e8 : null,
    costCurrency: pricing.pricedSamples > 0 && pricing.unknownSamples === 0 ? 'USD' : null,
    categories: categoryTotals(state, usedTokens, contextLimit),
    pressure: pressureState(utilizationPct, state.compactPulse),
    compactPulse: state.compactPulse,
    lastCompactAt: state.lastCompactAt,
    coverage: {
      occupancy: occupancyCoverage,
      categories: state.surfacePartial ? 'partial' : 'estimated',
      cache: cacheCoverage,
      cost: costCoverage,
    },
    route: state.route ? { ...state.route } : null,
  }
}

function validRoute(value: unknown): value is RouteIdentity | null {
  return value === null || (isObject(value) && typeof value.provider === 'string' && typeof value.model === 'string')
}

function validContextEvent(value: unknown): value is ContextEvent {
  return isObject(value) && typeof value.id === 'number' && ['inject', 'compact', 'prune', 'switch'].includes(value.kind as string)
    && typeof value.seq === 'number' && typeof value.time === 'number'
    && (value.turn === null || typeof value.turn === 'number')
    && (value.tokenDelta === null || typeof value.tokenDelta === 'number')
    && (value.detail === null || typeof value.detail === 'string')
}

export const telemetryStateSchema = schema<TelemetryState>((value): value is TelemetryState => {
  if (!isObject(value) || value.stateVersion !== STATE_VERSION) return false
  if (!Array.isArray(value.nodes) || value.nodes.length > MAX_SURFACE_NODES) return false
  if (!value.nodes.every(node => isObject(node) && typeof node.seq === 'number'
    && ['system', 'user', 'assistantReasoning', 'assistantAnswer', 'toolResults'].includes(node.category)
    && finiteCount(node.tokens))) return false
  if (!finiteCount(value.surfaceTokens) || !finiteCount(value.toolsTokens) || typeof value.surfacePartial !== 'boolean') return false
  if (!(value.surfaceClaim === null || (isObject(value.surfaceClaim) && typeof value.surfaceClaim.start === 'number' && typeof value.surfaceClaim.end === 'number' && finiteCount(value.surfaceClaim.tokens)))) return false
  if (![value.pressureTokens, value.projectedTokens, value.sampledSurfaceTokens, value.contextLimit, value.lastCompactAt].every(item => item === null || finiteCount(item))) return false
  if (!validRoute(value.route) || !validRoute(value.headerRoute)) return false
  if (!isObject(value.usage) || !['inputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'outputTokens', 'samples', 'cacheKnownSamples'].every(key => finiteCount(value.usage[key]))) return false
  if (!isObject(value.pricing) || !finiteCount(value.pricing.totalCost) || !finiteCount(value.pricing.pricedSamples) || !finiteCount(value.pricing.unknownSamples)) return false
  if (!finiteCount(value.turnCount) || !(value.lastCompletedTurn === null || finiteCount(value.lastCompletedTurn))) return false
  if (!Array.isArray(value.events) || value.events.length > MAX_CONTEXT_EVENTS || !value.events.every(validContextEvent)) return false
  if (!finiteCount(value.nextEventId) || typeof value.compactPulse !== 'boolean') return false
  if (!(value.lastUsage === null || (isObject(value.lastUsage) && typeof value.lastUsage.turn === 'number' && typeof value.lastUsage.step === 'number' && ['inputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'outputTokens'].every(key => finiteCount(value.lastUsage[key])) && typeof value.lastUsage.priced === 'boolean' && (value.lastUsage.cost === null || finiteCount(value.lastUsage.cost))))) return false
  if (!(value.pendingCompact === null || (isObject(value.pendingCompact) && typeof value.pendingCompact.id === 'string'))) return false
  if (!(value.pendingPrune === null || (isObject(value.pendingPrune) && typeof value.pendingPrune.eventId === 'number'))) return false
  return true
})

export const telemetryViewSchema = schema<TelemetrySummary>((value): value is TelemetrySummary => {
  if (!isObject(value) || value.key !== TELEMETRY_KEY || value.version !== TELEMETRY_VERSION) return false
  const nullable = (item: unknown) => item === null || finiteCount(item)
  if (![value.usedTokens, value.contextLimit, value.utilizationPct, value.cacheHitRate, value.estimatedCost, value.lastCompactAt].every(nullable)) return false
  if (!finiteCount(value.turnCount)) return false
  if (!['calm', 'warm', 'alert', 'unknown'].includes(value.pressure as string) || typeof value.compactPulse !== 'boolean') return false
  if (!isObject(value.categories) || !['system', 'tools', 'user', 'assistantReasoning', 'assistantAnswer', 'toolResults', 'freeHeadroom'].every(key => key === 'freeHeadroom' ? nullable(value.categories[key]) : finiteCount(value.categories[key]))) return false
  if (!isObject(value.coverage) || !['occupancy', 'categories', 'cache', 'cost'].every(key => typeof value.coverage[key] === 'string')) return false
  return validRoute(value.route)
})

// Keep these named thresholds public for tests and docs, while the guard itself
// remains in the shared contract used by the client.
export { WARM_THRESHOLD, ALERT_THRESHOLD }
