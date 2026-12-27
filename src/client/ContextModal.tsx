import * as React from 'react'
import { TELEMETRY_KEY, compactTokens, displayPercent, type TelemetrySummary } from '../shared/telemetry'
import { closeContextPanel, useContextPanel } from './contextPanel'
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

function formatCost(summary: TelemetrySummary): string {
  if (summary.estimatedCost === null || !Number.isFinite(summary.estimatedCost)) return '—'
  const currency = summary.costCurrency === 'USD' ? '$' : ''
  return `${currency}${summary.estimatedCost.toFixed(4)}`
}

export function ContextModal({ sessionId = '', useProjection, t }: ContextModalProps) {
  const open = useContextPanel(sessionId)
  const summary = typeof useProjection === 'function'
    ? useProjection<TelemetrySummary>(TELEMETRY_KEY)
    : undefined

  React.useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      closeContextPanel(sessionId)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, sessionId])

  if (!open) return null
  const close = (): void => closeContextPanel(sessionId)
  const used = summary?.usedTokens ?? null
  const limit = summary?.contextLimit ?? null
  const percent = summary?.utilizationPct ?? null
  const rows = summary ? ROWS.map(([key, label, color]) => ({ key, label, color, value: summary.categories[key] })) : []
  const total = rows.reduce((sum, row) => sum + (row.value ?? 0), 0)

  return <div className="dsc-ctx-backdrop" onClick={close}>
    <style>{css}</style>
    <div className="dsc-ctx-card" role="dialog" aria-modal="true" aria-label={t('contextTitle')} onClick={event => event.stopPropagation()}>
      <header className="dsc-ctx-head">
        <div>
          <h2>{t('contextTitle')}</h2>
          <small>{t('contextBuiltin')}</small>
        </div>
        <button type="button" className="dsc-ctx-close" aria-label={t('contextClose')} title={t('contextClose')} onClick={close}>×</button>
      </header>
      {!summary ? <p className="dsc-ctx-empty">{t('contextWaiting')}</p> : <>
        <section className="dsc-ctx-metrics">
          <div className="dsc-ctx-metric wide">
            <span>{t('contextUsage')}</span>
            <strong>{used !== null && limit !== null ? `${compactTokens(used)} / ${compactTokens(limit)}` : '— / —'}</strong>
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
              <span className="dsc-ctx-bar"><i style={{ width: `${share}%`, background: row.color }} /></span>
              <span className="dsc-ctx-value">{row.value === null ? '—' : compactTokens(row.value)}</span>
            </div>
          })}
        </section>
      </>}
    </div>
  </div>
}
