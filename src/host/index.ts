export { Config } from './config'
import { telemetryProjectionDefinition } from './projection.ts'
import { clearPendingPetEvents, publishPetLiveEvent, startDesktopPet, startPetControlServer } from './pet.ts'
import { createPetSessionTracker } from './petWorkStatus.ts'

export const inject = ['sessionProjections']

interface HostContext {
  sessionProjections: { register(definition: unknown): Promise<unknown> }
  effect?(callback: () => (() => void) | void, label?: string): void
  on?(event: string, listener: (...args: any[]) => void): () => void
}

function hasRequestError(payload: unknown): boolean {
  if (typeof payload !== 'object' || payload === null) return false
  const rec = payload as Record<string, unknown>
  return rec.error !== undefined && rec.error !== null
}

/** Register one read-only, host-owned projection and link live session events to the desktop pet (DSH 0.3.x & 0.4.0+). */
export async function apply(ctx: HostContext, config?: { showPet?: boolean }): Promise<void> {
  await ctx.sessionProjections.register(telemetryProjectionDefinition)
  startDesktopPet(config?.showPet !== false)
  startPetControlServer()

  if (typeof ctx.effect === 'function' && typeof ctx.on === 'function') {
    const tracker = createPetSessionTracker()
    ctx.effect(() => {
      // Never pass a boolean 3rd argument (removed in Cordis 4.3 / DSH 0.4.0).
      const offSession = ctx.on!('session/event', (session: unknown, event: unknown) => {
        const live = tracker.consumeSessionEvent(session, event)
        if (live !== null) publishPetLiveEvent(live)
      })
      // DSH 0.3.x emits `agent/error` / `agent/request-error`; DSH 0.4.0+ emits `agent/request-finish`.
      const offError = ctx.on!('agent/error', (payload: unknown) => {
        publishPetLiveEvent(tracker.consumeAgentError(payload))
      })
      const offFinish = ctx.on!('agent/request-finish', (payload: unknown) => {
        if (hasRequestError(payload)) publishPetLiveEvent(tracker.consumeAgentError(payload))
      })
      return () => {
        offSession()
        offError()
        offFinish()
        tracker.reset()
        clearPendingPetEvents()
      }
    }, 'dsh-chan-wallpaper-context: pet session linkage')
  }
}
