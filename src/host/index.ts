export { Config } from './config'
import { telemetryProjectionDefinition } from './projection.ts'

export const inject = ['sessionProjections']

interface HostContext {
  sessionProjections: { register(definition: unknown): Promise<unknown> }
}

/** Register one read-only, host-owned projection; DSH disposes it with this fiber. */
export async function apply(ctx: HostContext): Promise<void> {
  await ctx.sessionProjections.register(telemetryProjectionDefinition)
}
