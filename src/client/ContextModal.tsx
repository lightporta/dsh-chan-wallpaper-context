import * as React from 'react'
import { createPortal } from 'react-dom'
import { TELEMETRY_KEY, compactTokens, displayPercent, type TelemetrySummary } from '../shared/telemetry'
import { closeContextPanel, contextPanelOf } from './contextPanel'
import css from './context-modal.css'

export interface ContextModalProps {
  sessionId?: string
  useProjection?: <T>(key: typeof TELEMETRY_KEY) => T | undefined
  t(key: string): string
}

type RowKey = 'system' | 'tools' | 'user' | 'assistantReasoning' | 'assistantAnswer' | 'toolResults' | 'freeHeadroom'

const ROWS: readonly [RowKey, string, string][] = [
  ['system', 'contextSystem', '#6f9bea'],
  ['tools', 'contextTools', '#8d7be8'],
  ['user', 'contextUser', '#4cb7a5'],
  ['assistantReasoning', 'contextReasoning', '#e5a85c'],
  ['assistantAnswer', 'contextAnswer', '#e07f9d'],
  ['toolResults', 'contextToolResults', '#5ea9cf'],
  ['freeHeadroom', 'contextFree', '#9aa9bf'],
]

interface Dock {
  left: number
  right: number
  frame: HTMLElement | null
}

const LEADING_PX_TRACK = /^(\d+(?:\.\d+)?)px/
const CENTRE_MIN_TRACK = /^\s*minmax\(\s*([\d.]+)(?:px)?\s*,/
const TRAILING_PX_TRACK = /(\d+(?:\.\d+)?)px\)?$/

/** Match the old context modal: dock the backdrop to the centre conversation pane, excluding both sidebars. */
function measureDock(start: HTMLElement | null): Dock {
  try {
    for (let el = start?.parentElement ?? null; el !== null; el = el.parentElement) {
      const template = el.style.gridTemplateColumns
      if (template === '') continue
      const trimmed = template.trim()
      const lead = LEADING_PX_TRACK.exec(trimmed)
      if (lead === null) return { left: 0, right: 0, frame: null }
      const trail = TRAILING_PX_TRACK.exec(trimmed)
      if (trail === null || trail.index === 0) return { left: Number(lead[1]), right: 0, frame: el }
      const centreMin = CENTRE_MIN_TRACK.exec(trimmed.slice(lead[0].length))
      const bound = Number(trail[1])
      const centreFloor = centreMin === null ? 0 : Number(centreMin[1])
      return { left: Number(lead[1]), right: Math.min(bound, Math.max(0, window.innerWidth - Number(lead[1]) - centreFloor)), frame: el }
    }
  } catch {}
  return { left: 0, right: 0, frame: null }
}

function formatCost(summary: TelemetrySummary): string {
  if (summary.estimatedCost === null || !Number.isFinite(summary.estimatedCost)) return '—'
  const currency = summary.costCurrency === 'USD' ? '$' : ''
  return `${currency}${summary.estimatedCost.toFixed(4)}`
}

function useContextPanel(sessionId = ''): boolean {
  const store = React.useMemo(() => contextPanelOf(sessionId), [sessionId])
  return React.useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot)
}

export function ContextModal({ sessionId = '', useProjection, t }: ContextModalProps) {
  const open = useContextPanel(sessionId)
  const surfaceRef = React.useRef<HTMLSpanElement | null>(null)
  const cardRef = React.useRef<HTMLDivElement | null>(null)
  const [dock, setDock] = React.useState({ left: 0, right: 0 })
  const summary = typeof useProjection === 'function'
    ? useProjection<TelemetrySummary>(TELEMETRY_KEY)
    : undefined

  React.useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
        if (event.isComposing) return
        event.preventDefault()
        event.stopPropagation()
        closeContextPanel(sessionId)
        return
      }
      if (event.key === 'Enter') {
        const card = cardRef.current
        if (card !== null && event.target instanceof Node && card.contains(event.target)) return
        event.preventDefault()
        event.stopPropagation()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, sessionId])

  React.useLayoutEffect(() => {
    if (!open) return
    const update = (): Dock => {
      const next = measureDock(surfaceRef.current)
      setDock(prev => (prev.left === next.left && prev.right === next.right ? prev : { left: next.left, right: next.right }))
      return next
    }
    const first = update()
    let observer: MutationObserver | undefined
    const observeFrame = (frame: HTMLElement | null): void => {
      observer?.disconnect()
      observer = undefined
      if (frame !== null) {
        observer = new MutationObserver(update)
        observer.observe(frame, { attributes: true, attributeFilter: ['style', 'class'] })
      }
    }
    observeFrame(first.frame)
    // The grid frame can settle one paint after the overlay opens.
    const retry = window.setTimeout(() => observeFrame(update().frame), 120)
    window.addEventListener('resize', update)
    return () => {
      window.clearTimeout(retry)
      window.removeEventListener('resize', update)
      observer?.disconnect()
    }
  }, [open])

  if (!open) return <span ref={surfaceRef} hidden />
  const close = (): void => closeContextPanel(sessionId)
  const used = summary?.usedTokens ?? null
  const limit = summary?.contextLimit ?? null
  const percent = summary?.utilizationPct ?? null
  const usageLabel = used !== null && limit !== null
    ? `${compactTokens(used)} / ${compactTokens(limit)}`
    : used !== null ? `${compactTokens(used)} / —` : '— / —'
  const rows = summary ? ROWS.map(([key, label, color]) => ({ key, label, color, value: summary.categories[key] })) : []
  const total = rows.reduce((sum, row) => sum + (row.value ?? 0), 0)

  const modal = <>
    <style>{css}</style>
    <div className="dsc-ctx-backdrop" style={{ left: dock.left, right: dock.right }} onClick={close}>
      <div ref={cardRef} className="dsc-ctx-card" role="dialog" aria-modal="true" aria-label={t('contextTitle')} onClick={event => event.stopPropagation()}>
        <header className="dsc-ctx-head">
          <div>
            <h2>{t('contextTitle')}</h2>
            <small>{t('contextBuiltin')}</small>
          </div>
          <button type="button" className="dsc-ctx-close" aria-label={t('contextClose')} title={t('contextClose')} onClick={close}>×</button>
        </header>
        <div className="dsc-ctx-body">
        {!summary ? <p className="dsc-ctx-empty">{t('contextWaiting')}</p> : <>
          <section className="dsc-ctx-metrics">
            <div className="dsc-ctx-metric wide">
              <span>{t('contextUsage')}</span>
              <strong>{usageLabel}</strong>
              <em>{displayPercent(percent)}</em>
            </div>
            <div className="dsc-ctx-metric">
              <span>{t('contextCache')}</span>
              <strong>{summary.cacheHitRate === null ? '—' : `${Math.round(summary.cacheHitRate * 100)}%`}</strong>
            </div>
            <div className="dsc-ctx-metric">
              <span>{t('contextCost')}</span>
              <strong>{formatCost(summary)}</strong>
            </div>
          </section>
          <div className="dsc-ctx-progress" aria-hidden="true">
            <i style={{ width: `${Math.min(100, Math.max(0, percent ?? 0))}%` }} />
          </div>
          {summary.route && <div className="dsc-ctx-route"><span>{t('contextRoute')}</span><code>{summary.route.provider} · {summary.route.model}</code></div>}
          <section className="dsc-ctx-breakdown">
            <h3>{t('contextBreakdown')}</h3>
            {rows.map(row => {
              const value = row.value ?? 0
              const share = total > 0 ? Math.max(0, Math.min(100, (value / total) * 100)) : 0
              return <div className="dsc-ctx-row" key={row.key}>
                <span className="dsc-ctx-dot" style={{ background: row.color }} />
                <span className="dsc-ctx-label">{t(row.label)}</span>
                <span className="dsc-ctx-bar"><i style={{ width: `${share}%`, minWidth: value > 0 ? 3 : 0, background: row.color }} /></span>
                <span className="dsc-ctx-value">{row.value === null ? '—' : compactTokens(row.value)}</span>
              </div>
            })}
          </section>
        </>}
        </div>
      </div>
    </div>
  </>
  return <>
    <span ref={surfaceRef} hidden />
    {typeof document !== 'undefined' ? createPortal(modal, document.body) : modal}
  </>
}
