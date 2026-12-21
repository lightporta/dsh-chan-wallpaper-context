import { TELEMETRY_KEY, type TelemetrySummary } from '../shared/telemetry.ts'
import {
  STATE_VERSION,
  foldTelemetry,
  initTelemetryState,
  telemetryStateSchema,
  telemetryView,
  telemetryViewSchema,
  type TelemetryState,
} from './fold.ts'

/** Reference-stable view for a projection state object; cache is in-memory only. */
const viewCache = new WeakMap<TelemetryState, TelemetrySummary>()

function view(state: TelemetryState): TelemetrySummary {
  const cached = viewCache.get(state)
  if (cached !== undefined) return cached
  const value = telemetryView(state)
  viewCache.set(state, value)
  return value
}

/**
 * Host-driven, purely derived telemetry. No prompt or session writes happen.
 * `summary: false` keeps the value out of session list summaries; the fixed
 * view is still delivered to authorized live session clients.
 */
export const telemetryProjectionDefinition = {
  key: TELEMETRY_KEY,
  stateVersion: STATE_VERSION,
  stateSchema: telemetryStateSchema,
  init: () => initTelemetryState(),
  apply: (state: TelemetryState, event: any) => foldTelemetry(state, event),
  wire: {
    viewSchema: telemetryViewSchema,
    view,
    summary: false,
  },
} as const
