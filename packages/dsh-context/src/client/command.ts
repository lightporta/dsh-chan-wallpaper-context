import { ContextIcon } from './icon'
import { modalStoreOf, setPendingConsume } from './modalStore'
import type { ClientCtx, InputTriggersFace } from './services'
import type { ViewKit } from './viewkit'

const COMMAND = 'context'
const ALIAS = 'ds-context'

export function registerContextCommand(ctx: ClientCtx, kit: ViewKit): void {
  ctx.inject(['inputTriggers'], ictx => {
    const inputTriggers = (ictx as ClientCtx).get('inputTriggers') as InputTriggersFace | undefined
    if (inputTriggers === undefined || typeof inputTriggers.registerSource !== 'function') return
    for (const [name, order] of [[COMMAND, 1], [ALIAS, 2]] as const) {
      const line = `/${name}`
      ictx.effect(() => inputTriggers.registerSource({
        trigger: '/',
        name,
        order,
        candidates: (_session, req) => {
          if (req.position !== 'leading') return Promise.resolve([])
          const query = req.query.trim().toLowerCase()
          if (query !== '' && !name.startsWith(query)) return Promise.resolve([])
          return Promise.resolve([{
            name,
            label: kit.t('cmd.label'),
            icon: ContextIcon,
            section: kit.t('cmd.section'),
            description: kit.t('cmd.desc'),
          }])
        },
        onPick: pick => {
          setPendingConsume(pick.session.sessionId, { kind: 'span', span: pick.span })
          modalStoreOf(pick.session.sessionId).set(true)
          return 'handled'
        },
        matchEnter: (session, entered) => {
          if (entered !== line) return Promise.resolve(undefined)
          setPendingConsume(session.sessionId, { kind: 'bare-token', token: line })
          modalStoreOf(session.sessionId).set(true)
          return Promise.resolve<'handled'>('handled')
        },
      }), `dsh-context: /${name} command`)
    }
  })
}
