import * as React from 'react'
import { openContextPanel } from './contextPanel'

const COMMANDS: readonly [name: string, order: number][] = [['context', 1], ['ds-context', 2]]

function ContextCommandIcon(props: { width?: number; height?: number }) {
  return React.createElement('svg', {
    ...props,
    viewBox: '0 0 16 16',
    width: props.width || 14,
    height: props.height || 14,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.4,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  },
  React.createElement('path', { key: 'frame', d: 'M3 2.5h10v11H3z' }),
  React.createElement('path', { key: 'lines', d: 'M5.2 5.5h5.6M5.2 8h5.6M5.2 10.5h3.4' }))
}

interface ScopeLike {
  bail?(scope: unknown, event: string, payload: unknown): void
}

interface InputTriggersLike {
  registerSource?(source: unknown): () => void
}

interface CommandCtx {
  effect?(setup: () => (() => void) | void, label?: string): unknown
  get?(name: string): unknown
  inject?(names: string[], callback: (ctx: CommandCtx) => void): unknown
}

type ConsumeGuard = { kind: 'span'; span: unknown } | { kind: 'bare-token'; token: string }

function readService(primary: CommandCtx, fallback: CommandCtx, name: string): unknown {
  try {
    const found = primary.get?.(name)
    if (found !== undefined) return found
  } catch {}
  try {
    return fallback.get?.(name)
  } catch {
    return undefined
  }
}

function consumeToken(primary: CommandCtx, fallback: CommandCtx, sessionId: string, guard: ConsumeGuard): void {
  const sessions = readService(primary, fallback, 'sessions') as { scope?(id: string): ScopeLike | undefined } | undefined
  const scope = sessions?.scope?.(sessionId)
  if (scope && typeof scope.bail === 'function') {
    scope.bail(scope, 'slash/input-consume-token', { guard })
  }
}

/**
 * Merge the child context plugin's `/context` and `/ds-context` slash commands
 * into this bundle so they remain available after the child is detached.
 */
export function registerContextCommands(ctx: CommandCtx, t: (key: string) => string): void {
  if (typeof ctx.inject !== 'function') return
  ctx.inject(['inputTriggers'], ictx => {
    const inputTriggers = ictx.get?.('inputTriggers') as InputTriggersLike | undefined
    if (!inputTriggers || typeof inputTriggers.registerSource !== 'function') return
    for (const [name, order] of COMMANDS) {
      const line = `/${name}`
      const setup = (): (() => void) => {
        const off = inputTriggers.registerSource?.({
          trigger: '/',
          name,
          order,
          candidates: (_session: unknown, req: { position?: string; query?: string }) => {
            if (req.position !== 'leading') return Promise.resolve([])
            const query = (req.query || '').trim().toLowerCase()
            if (query !== '' && !name.startsWith(query)) return Promise.resolve([])
            return Promise.resolve([{
              name,
              label: t('contextCommandLabel'),
              icon: ContextCommandIcon,
              section: t('contextCommandSection'),
              description: t('contextCommandDesc'),
            }])
          },
          onPick: (pick: { session?: { sessionId?: string }; span?: unknown }) => {
            const sessionId = pick.session?.sessionId || ''
            consumeToken(ictx, ctx, sessionId, { kind: 'span', span: pick.span })
            openContextPanel(sessionId)
            return 'handled'
          },
          matchEnter: (session: { sessionId?: string }, entered: string) => {
            if (entered !== line) return Promise.resolve(undefined)
            const sessionId = session?.sessionId || ''
            consumeToken(ictx, ctx, sessionId, { kind: 'bare-token', token: line })
            openContextPanel(sessionId)
            return Promise.resolve('handled')
          },
        })
        return typeof off === 'function' ? off : () => {}
      }
      if (typeof ictx.effect === 'function') ictx.effect(setup, `dsh-chan-wallpaper-context: /${name} command`)
      else setup()
    }
  })
}
