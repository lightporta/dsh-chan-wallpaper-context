import {ContextIcon} from './icon'
import {modalStoreOf} from './modalStore'
import type {ClientCtx, InputTriggersFace, SessionsFace, TokenSpan} from './services'
import type {ViewKit} from './viewkit'

const COMMAND = 'context'
const ALIAS = 'ds-context'

type ConsumeGuard = {kind: 'span'; span: TokenSpan} | {kind: 'bare-token'; token: string}

function consumeToken(ctx: ClientCtx, sessionId: string, guard: ConsumeGuard): void {
  const scope = (ctx.get('sessions') as SessionsFace | undefined)?.scope(sessionId)
  if (scope !== undefined) scope.bail(scope, 'slash/input-consume-token', {guard})
}

export function registerContextCommand(ctx: ClientCtx, kit: ViewKit): void {
  ctx.inject(['inputTriggers'], ictx => {
    const inputTriggers = (ictx as ClientCtx).get('inputTriggers') as InputTriggersFace | undefined
    if (inputTriggers === undefined || typeof inputTriggers.registerSource !== 'function') return
    for (const [name, order] of [[COMMAND, 1], [ALIAS, 2]] as const) {
      const line = `/${name}`
      ictx.effect(
        () =>
          inputTriggers.registerSource({
            trigger: '/',
            name,
            order,
            candidates: (_session, req) => {
              if (req.position !== 'leading') return Promise.resolve([])
              const query = req.query.trim().toLowerCase()
              if (query !== '' && !name.startsWith(query)) return Promise.resolve([])
              return Promise.resolve([{name, label: kit.t('cmd.label'), icon: ContextIcon, section: kit.t('cmd.section'), description: kit.t('cmd.desc')}])
            },
            onPick: pick => {
              consumeToken(ctx, pick.session.sessionId, {kind: 'span', span: pick.span})
              modalStoreOf(pick.session.sessionId).set(true)
              return 'handled'
            },
            matchEnter: (session, entered) => {
              if (entered !== line) return Promise.resolve(undefined)
              consumeToken(ctx, session.sessionId, {kind: 'bare-token', token: line})
              modalStoreOf(session.sessionId).set(true)
              return Promise.resolve<'handled'>('handled')
            },
          }),
        `dsh-context: /${name} command`,
      )
    }
  })
}
