export { Config } from './config'
import { telemetryProjectionDefinition } from './projection.ts'
import { startDesktopPet, startPetControlServer } from './pet.ts'

export const inject = ['sessionProjections']

interface HostContext {
  sessionProjections: { register(definition: unknown): Promise<unknown> }
  effect?(callback: () => void): void
}

/** Register one read-only, host-owned projection; DSH disposes it with this fiber. */
export async function apply(ctx: HostContext, config?: { showPet?: boolean }): Promise<void> {
  await ctx.sessionProjections.register(telemetryProjectionDefinition)
  const stopPet = startDesktopPet(config?.showPet !== false)
  const stopControl = startPetControlServer()
  ctx.effect?.(() => { stopControl(); stopPet?.() })
}
