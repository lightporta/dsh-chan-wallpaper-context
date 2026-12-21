export { Config } from './config'
import { telemetryProjectionDefinition } from './projection.ts'
import { startDesktopPet } from './pet.ts'

export const inject = ['sessionProjections']

interface HostContext {
  sessionProjections: { register(definition: unknown): Promise<unknown> }
  effect?(callback: () => void): void
}

/** Register one read-only, host-owned projection; DSH disposes it with this fiber. */
export async function apply(ctx: HostContext, config?: { showPet?: boolean }): Promise<void> {
  await ctx.sessionProjections.register(telemetryProjectionDefinition)
  if (config?.showPet === false) return
  const stopPet = startDesktopPet()
  if (stopPet) ctx.effect?.(stopPet)
}
