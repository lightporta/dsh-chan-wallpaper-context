import * as React from 'react'
import { defaults, type Preferences, type Scheme } from '../types'
import {
  TELEMETRY_KEY,
  compactTokens,
  displayPercent,
  resolveAvatar,
  type TelemetrySummary,
} from '../shared/telemetry'
import { usePreferences, type SettingsProps } from './Settings'
import { statusCaption } from './captions'
import { appearance } from './theme'
import { clearLive, publishLive } from './live'
import css from './hud.css'

interface HudProps extends SettingsProps {
  sessionId: string
  openInspector(): void
  useProjection(key: typeof TELEMETRY_KEY): TelemetrySummary | undefined
  useChat<T>(pick: (snapshot: any) => T): T
}

function MiniAvatar({ avatar }: { avatar: 'girl' | 'child' }) {
  return <svg className="dsc-avatar-glyph" viewBox="0 0 16 16" width="13" height="13" fill="none" aria-hidden="true">
    <circle cx="8" cy="5.3" r={avatar === 'girl' ? 3.2 : 2.8} fill="currentColor" />
    <path d={avatar === 'girl'
      ? 'M2.9 14.2c.2-3 2-4.4 5.1-4.4s4.9 1.4 5.1 4.4'
      : 'M3.8 14.2c.1-2.7 1.6-4 4.2-4s4.1 1.3 4.2 4'} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
}

function ThemeGlyph({ scheme }: { scheme: Scheme }) {
  return <svg className="dsc-theme-glyph" viewBox="0 0 16 16" width="13" height="13" fill="none" aria-hidden="true">
    {scheme === 'dark'
      ? <path d="M12.9 10.2A5.6 5.6 0 0 1 5.8 3.1 5.6 5.6 0 1 0 12.9 10.2Z" fill="currentColor" />
      : <><circle cx="8" cy="8" r="3" fill="currentColor" />
        <path d="M8 1.3v1.5M8 13.2v1.5M1.3 8h1.5M13.2 8h1.5M3.3 3.3l1 1M11.7 11.7l1 1M12.7 3.3l-1 1M4.3 11.7l-1 1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></>}
  </svg>
}

export function Hud({ form, t, useTheme, sessionId, useProjection, useChat, openInspector }: HudProps) {
  const state = usePreferences(form)
  const hostScheme = useTheme(s => s.active.colorScheme)
  const summary = useProjection(TELEMETRY_KEY)
  const activeReasoning = useChat(snapshot => snapshot?.legacy?.partial?.blocks?.some((block: any) => block?.kind === 'reasoning') === true)
  const prefs = { ...defaults, ...state.value }
  const utilizationPct = summary?.utilizationPct ?? null
  const effectiveAvatar = resolveAvatar(prefs.avatarMode, utilizationPct, activeReasoning)
  const effectiveScheme = appearance(prefs.themeMode, hostScheme)
  const pressure = summary?.pressure ?? 'unknown'
  const cacheHitRate = summary?.cacheHitRate ?? null
  const compactPulse = summary?.compactPulse ?? false
  const [busy, setBusy] = React.useState(false)
  const [failed, setFailed] = React.useState(false)
  const owner = React.useRef<symbol | null>(null)
  if (owner.current === null) owner.current = Symbol('dsh-chan-wallpaper-context.hud')

  // This runs even while showHud is false, so Auto remains wired to real state.
  React.useLayoutEffect(() => {
    publishLive(owner.current!, { sessionId, utilizationPct, reasoning: activeReasoning, cacheHitRate, pressure, compactPulse })
  }, [sessionId, utilizationPct, activeReasoning, cacheHitRate, pressure, compactPulse])
  React.useLayoutEffect(() => () => clearLive(owner.current!), [])

  if (!prefs.showHud) return null

  const locked = busy || state.status !== 'ready' || !state.writable || state.revision === undefined
  const usedTokens = summary?.usedTokens ?? null
  const contextLimit = summary?.contextLimit ?? null
  const percent = displayPercent(utilizationPct)
  const ringProgress = utilizationPct === null ? null : Math.min(100, Math.max(0, utilizationPct))
  const circumference = 2 * Math.PI * 9
  const usageText = usedTokens !== null && contextLimit !== null
    ? `${compactTokens(usedTokens)} / ${compactTokens(contextLimit)}` : '— / —'
  const exactUsage = usedTokens !== null && contextLimit !== null
    ? `${usedTokens.toLocaleString('en-US')} / ${contextLimit.toLocaleString('en-US')} tokens`
    : t('hudNoSample')
  const cachePct = summary?.cacheHitRate === null || summary?.cacheHitRate === undefined
    ? '—' : `${summary.coverage.cache === 'partial' ? '~' : ''}${Math.round(summary.cacheHitRate * 100)}%`
  const cacheTitle = summary?.cacheHitRate === null || summary?.cacheHitRate === undefined
    ? t('hudCacheEmpty') : `${t('hudCache')}: ${(summary.cacheHitRate * 100).toFixed(1)}%`
  const nextAvatar: 'girl' | 'child' = effectiveAvatar === 'girl' ? 'child' : 'girl'
  const nextScheme: Scheme = effectiveScheme === 'dark' ? 'light' : 'dark'
  const caption = statusCaption({
    sessionId, utilizationPct, cacheHitRate, pressure, compactPulse,
  }, t)

  async function write(field: 'avatarMode' | 'themeMode', value: Preferences['avatarMode'] | Preferences['themeMode']): Promise<void> {
    if (locked || state.revision === undefined) return
    type PreferenceOp = { op: 'set'; path: [keyof Preferences]; value: Preferences[keyof Preferences] }
    const changes: PreferenceOp[] = [{ op: 'set', path: [field], value }]
    if (field === 'themeMode' && prefs.wallpaperScheme !== 'follow-theme' && prefs.wallpaperScheme !== value) {
      changes.push({ op: 'set', path: ['wallpaperScheme'], value: value as Preferences['wallpaperScheme'] })
    }
    setBusy(true)
    setFailed(false)
    try {
      const accepted = await form.mutate(changes, state.revision)
      if (!accepted) setFailed(true)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return <div className="dsc-hud" data-pressure={pressure} data-compacted={compactPulse ? 'true' : 'false'}>
    <style>{css}</style>
    <span className="dsc-hud-sr" role="status" aria-live="polite">{failed ? t('hudToggleFailed') : ''}</span>
    <button type="button" className="dsc-gauge" aria-label={`${t('hudOpenInspector')}: ${t('hudLabel')} ${exactUsage}, ${percent}`}
      title={`${exactUsage} · ${percent}${summary?.compactPulse ? ` · ${t('hudCompacted')}` : ''} · ${t('hudOpenInspector')}`} onClick={openInspector}>
      <svg className="dsc-ring" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <circle className="dsc-ring-track" cx="12" cy="12" r="9" fill="none" strokeWidth="2.6" />
        {ringProgress !== null && <circle className="dsc-ring-value" cx="12" cy="12" r="9" fill="none" strokeWidth="2.6"
          strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - ringProgress / 100)} />}
      </svg>
      <span className="dsc-usage">{usageText}</span>
      <span className="dsc-pct">{percent}</span>
    </button>
    <span className="dsc-cache" title={cacheTitle}>
      <span className="dsc-cache-label">{t('hudCache')}</span>
      <strong>{cachePct}</strong>
    </span>
    <span className="dsc-quick">
      <button type="button" className="dsc-quick-btn" disabled={locked} aria-label={`${t('hudAvatar')}: ${t(nextAvatar)}`}
        title={`${t('hudAvatar')} → ${t(nextAvatar)}`} onClick={() => void write('avatarMode', nextAvatar)}>
        <MiniAvatar avatar={effectiveAvatar} />
        <span className="dsc-btn-label">{t(effectiveAvatar)}</span>
      </button>
      <button type="button" className="dsc-quick-btn" disabled={locked} aria-label={`${t('hudTheme')}: ${t(nextScheme === 'dark' ? 'hudDark' : 'hudLight')}`}
        title={`${t('hudTheme')} → ${t(nextScheme === 'dark' ? 'hudDark' : 'hudLight')}`} onClick={() => void write('themeMode', nextScheme)}>
        <ThemeGlyph scheme={effectiveScheme} />
        <span className="dsc-btn-label">{t(effectiveScheme === 'dark' ? 'hudDark' : 'hudLight')}</span>
      </button>
    </span>
    <span className="dsc-hud-caption" role="tooltip">{caption}</span>
  </div>
}
