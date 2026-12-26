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

/** Register one read-only, host-owned projection and link live session events to the desktop pet. */
export async function apply(ctx: HostContext, config?: { showPet?: boolean }): Promise<void> {
  await ctx.sessionProjections.register(telemetryProjectionDefinition)
  startDesktopPet(config?.showPet !== false)
  startPetControlServer()

  if (typeof ctx.effect === 'function' && typeof ctx.on === 'function') {
    const tracker = createPetSessionTracker()
    ctx.effect(() => {
      const offSession = ctx.on!('session/event', (session: unknown, event: unknown) => {
        const live = tracker.consumeSessionEvent(session, event)
        if (live !== null) publishPetLiveEvent(live)
      })
      const offError = ctx.on!('agent/error', (payload: unknown) => {
        publishPetLiveEvent(tracker.consumeAgentError(payload))
      })
      return () => {
        offSession()
        offError()
        tracker.reset()
        clearPendingPetEvents()
      }
    }, 'dsh-chan-wallpaper-context: pet session linkage')
  }
}
