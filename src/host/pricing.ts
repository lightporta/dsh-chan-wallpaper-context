/** Explicit illustrative rates; never presented as a provider invoice. */
export interface TokenBuckets {
  inputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  outputTokens: number
}

export interface RouteIdentity {
  provider: string
  model: string
}

interface Rate {
  input: number
  cacheRead: number
  cacheWrite: number
  output: number
}

// USD per million tokens. Cache-read prices are estimates from published tiers;
// unknown routes are deliberately unpriced instead of falling back to a guess.
const RATES: Readonly<Record<string, Rate>> = {
  'deepseek-chat': { input: 0.27, cacheRead: 0.07, cacheWrite: 0.27, output: 1.10 },
  'deepseek-reasoner': { input: 0.55, cacheRead: 0.14, cacheWrite: 0.55, output: 2.19 },
}

function normalizedModel(model: string): string {
  return model.trim().toLowerCase().split('/').pop() ?? ''
}

/** Estimated call cost in USD, or null when the route has no explicit rate. */
export function estimateCost(route: RouteIdentity | null, buckets: TokenBuckets): number | null {
  if (!route || !route.provider.toLowerCase().includes('deepseek')) return null
  const rate = RATES[normalizedModel(route.model)]
  if (!rate) return null
  const total = (buckets.inputTokens * rate.input
    + buckets.cacheReadTokens * rate.cacheRead
    + buckets.cacheWriteTokens * rate.cacheWrite
    + buckets.outputTokens * rate.output) / 1_000_000
  return Number.isFinite(total) ? Math.round(total * 1e8) / 1e8 : null
}
