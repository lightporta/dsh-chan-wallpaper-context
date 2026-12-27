import * as React from 'react'
import { defaults } from '../types'
import { commitChanges } from './preferences'
import { usePreferences, type SettingsProps } from './Settings'
import css from './pet-row.css'

interface RemotePetState {
  visible?: boolean
  running?: boolean
  scale?: number
  expression?: string
  language?: 'zh' | 'en'
  topmost?: boolean
  workStatusEnabled?: boolean
  roamEnabled?: boolean
  soundEnabled?: boolean
  platform?: string
  controlsMode?: 'native' | 'dsh-only'
}

const SCALE_PRESETS = [
  { labelKey: 'petScaleSmall', value: 0.70 },
  { labelKey: 'petScaleMedium', value: 1.00 },
  { labelKey: 'petScaleLarge', value: 1.35 },
  { labelKey: 'petScaleXLarge', value: 1.70 },
] as const

const EXPRESSIONS = [
  'auto', 'calm', 'happy', 'working', 'thinking', 'sleepy',
  'shy', 'surprised', 'hungry', 'sad', 'angry',
] as const

const ACTIONS = [
  { id: 'pat', key: 'petActPat' },
  { id: 'feed', key: 'petActFeed' },
  { id: 'whisper', key: 'petActWhisper' },
  { id: 'roam', key: 'petActRoam' },
  { id: 'turn', key: 'petActTurn' },
  { id: 'work', key: 'petActWork' },
  { id: 'sleep', key: 'petActSleep' },
] as const

const FLAG_KEYS = [
  { field: 'topmost', labelKey: 'petFlagTopmost' },
  { field: 'workStatusEnabled', labelKey: 'petFlagWorkStatus' },
  { field: 'roamEnabled', labelKey: 'petFlagRoam' },
  { field: 'soundEnabled', labelKey: 'petFlagSound' },
] as const

async function requestPetEndpoint(pathWithQuery: string, method: 'GET' | 'POST' = 'POST'): Promise<RemotePetState | null> {
  // Authoritative DSH Host server (47832) handles Windows, Linux, and macOS even while Electron is starting;
  // fall back to direct pet control port (47831) when standalone pet runs without host server.
  const ports = [47832, 47831]
  for (const port of ports) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}${pathWithQuery}`, {
        method,
        cache: 'no-store',
      })
      if (!response.ok) continue
      const json = await response.json() as RemotePetState & { state?: RemotePetState }
      return (json && typeof json.state === 'object' && json.state !== null) ? json.state : json
    } catch {
      continue
    }
  }
  return null
}

export function PetRow({ form, t, defaultExpanded = false }: SettingsProps & { defaultExpanded?: boolean }) {
  const state = usePreferences(form)
  const [feedback, setFeedback] = React.useState<'saving' | 'saved' | 'failed' | null>(null)
  const [remote, setRemote] = React.useState<RemotePetState | null>(null)
  const [reachable, setReachable] = React.useState<boolean | null>(null)
  const [expanded, setExpanded] = React.useState<boolean>(defaultExpanded)
  const [draggingScale, setDraggingScale] = React.useState<number | null>(null)
  const title = React.useId()

  const prefs = { ...defaults, ...state.value }
  const on = reachable === null
    ? prefs.showPet !== false
    : reachable
      ? (remote?.visible ?? prefs.showPet !== false)
      : false
  const ready = state.status === 'ready' && state.revision !== undefined && state.writable
  const busy = feedback === 'saving'

  const controlsMode = remote?.controlsMode ?? 'dsh-only'
  const isDshOnlyPlatform = controlsMode === 'dsh-only'
  const showConsole = defaultExpanded || isDshOnlyPlatform || expanded

  const language: 'zh' | 'en' = remote?.language === 'en' ? 'en' : 'zh'
  const expression = typeof remote?.expression === 'string' && remote.expression ? remote.expression : 'auto'
  const scalePct = draggingScale ?? Math.round(((typeof remote?.scale === 'number' ? remote.scale : 1) || 1) * 100)
  const topmost = remote?.topmost !== false
  const workStatusEnabled = remote?.workStatusEnabled !== false
  const roamEnabled = remote?.roamEnabled !== false
  const soundEnabled = remote?.soundEnabled !== false

  const applyRemoteSnapshot = React.useCallback((snap: RemotePetState | null) => {
    if (!snap) return
    setReachable(true)
    setRemote(prev => ({ ...prev, ...snap }))
  }, [])

  React.useEffect(() => {
    let active = true
    const poll = async () => {
      const snap = await requestPetEndpoint('/state', 'GET')
      if (!active) return
      if (snap) {
        setReachable(true)
        setRemote(prev => ({ ...prev, ...snap }))
      } else {
        setReachable(false)
      }
    }
    void poll()
    const timer = window.setInterval(() => { void poll() }, 550)
    return () => { active = false; window.clearInterval(timer) }
  }, [])

  async function toggle() {
    if (!ready || busy || state.revision === undefined) return
    const next = !on
    setRemote(prev => ({ ...prev, visible: next, running: next || Boolean(prev?.running) }))
    setFeedback('saving')
    try {
      const snap = await requestPetEndpoint(next ? '/show' : '/hide', 'POST')
      applyRemoteSnapshot(snap)
      const accepted = await commitChanges(form, state.revision, prefs, { showPet: next })
      setFeedback(accepted ? 'saved' : 'failed')
      if (!accepted) setRemote(prev => ({ ...prev, visible: !next }))
    } catch {
      setFeedback('failed')
      setRemote(prev => ({ ...prev, visible: !next }))
    }
  }

  async function quitPet() {
    if (!ready || busy || state.revision === undefined) return
    setFeedback('saving')
    try {
      const snap = await requestPetEndpoint('/quit', 'POST')
      if (snap) applyRemoteSnapshot(snap)
      setRemote(prev => ({ ...prev, visible: false, running: false }))
      await commitChanges(form, state.revision, prefs, { showPet: false })
      setFeedback('saved')
    } catch {
      setFeedback('failed')
    }
  }

  async function changeLanguage(next: 'zh' | 'en') {
    setRemote(prev => ({ ...prev, language: next }))
    const snap = await requestPetEndpoint(`/language?value=${next}`, 'POST')
    if (snap) applyRemoteSnapshot(snap)
    else setFeedback('failed')
  }

  async function changeScale(nextPct: number) {
    const clampedPct = Math.max(55, Math.min(200, Math.round(nextPct)))
    const ratio = Number((clampedPct / 100).toFixed(2))
    setDraggingScale(null)
    setRemote(prev => ({ ...prev, scale: ratio }))
    const snap = await requestPetEndpoint(`/scale?value=${ratio}`, 'POST')
    if (snap) applyRemoteSnapshot(snap)
  }

  async function changeExpression(nextExpr: string) {
    setRemote(prev => ({ ...prev, expression: nextExpr }))
    const snap = await requestPetEndpoint(`/expression?value=${encodeURIComponent(nextExpr)}`, 'POST')
    if (snap) applyRemoteSnapshot(snap)
  }

  async function toggleFlag(field: typeof FLAG_KEYS[number]['field'], current: boolean) {
    const next = !current
    setRemote(prev => ({ ...prev, [field]: next }))
    const snap = await requestPetEndpoint(`/flags?${field}=${next ? '1' : '0'}`, 'POST')
    if (snap) applyRemoteSnapshot(snap)
  }

  async function triggerAction(act: string) {
    const snap = await requestPetEndpoint(`/action?value=${encodeURIComponent(act)}`, 'POST')
    if (snap) applyRemoteSnapshot(snap)
  }

  async function resetPetPosition() {
    const snap = await requestPetEndpoint('/reset', 'POST')
    if (snap) applyRemoteSnapshot(snap)
  }

  const flagValues: Record<typeof FLAG_KEYS[number]['field'], boolean> = {
    topmost,
    workStatusEnabled,
    roamEnabled,
    soundEnabled,
  }

  return <section className="dsc-pet-card" aria-labelledby={title} data-controls-mode={controlsMode}>
    <style>{css}</style>
    <div className="dsc-pet-row">
      <div className="dsc-pet-copy">
        <div className="dsc-pet-title-line">
          <span id={title} className="dsc-pet-title">{t('petRowTitle')}</span>
          {isDshOnlyPlatform && <span className="dsc-pet-badge">{t('petDshBuiltInBadge')}</span>}
        </div>
        <small>{t(isDshOnlyPlatform ? 'petRowHintDshOnly' : 'petRowHint')}</small>
        {feedback && <small role="status" aria-live="polite">{feedback === 'saving' ? t('saving') : feedback === 'saved' ? t('saved') : t('wallpaperError')}</small>}
      </div>
      <div className="dsc-pet-actions">
        {!defaultExpanded && !isDshOnlyPlatform && (
          <button type="button" className="dsc-pet-btn" onClick={() => setExpanded(v => !v)} aria-expanded={showConsole}>
            {t(showConsole ? 'petConsoleCollapse' : 'petConsoleExpand')}
          </button>
        )}
        <button type="button" className="dsc-pet-quit" disabled={!ready || busy || reachable === false}
          onClick={() => void quitPet()}>{t('petRowQuit')}</button>
        <button type="button" className="dsc-pet-switch" role="switch" aria-checked={on} aria-labelledby={title}
          disabled={!ready || busy} onClick={() => void toggle()} title={t(on ? 'petRowHide' : 'petRowShow')}>
          <span aria-hidden="true" />
        </button>
      </div>
    </div>

    {showConsole && (
      <div className="dsc-pet-console" aria-label={t('petConsoleTitle')}>
        <div className="dsc-pet-group">
          <span className="dsc-pet-label">{t('petActionsLabel')}</span>
          <div className="dsc-pet-chips">
            {ACTIONS.map(item => (
              <button key={item.id} type="button" className="dsc-pet-chip" disabled={!ready || busy}
                onClick={() => void triggerAction(item.id)}>
                {t(item.key)}
              </button>
            ))}
            <button type="button" className="dsc-pet-chip" disabled={!ready || busy}
              onClick={() => void resetPetPosition()}>
              {t('petActReset')}
            </button>
          </div>
        </div>

        <div className="dsc-pet-group">
          <span className="dsc-pet-label">{t('petExpressionLabel')}</span>
          <div className="dsc-pet-chips" role="group" aria-label={t('petExpressionLabel')}>
            {EXPRESSIONS.map(expr => (
              <button key={expr} type="button" className="dsc-pet-chip" aria-pressed={expression === expr}
                disabled={!ready || busy} onClick={() => void changeExpression(expr)}>
                {t(`petMood-${expr}`)}
              </button>
            ))}
          </div>
        </div>

        <div className="dsc-pet-grid">
          <div className="dsc-pet-group">
            <div className="dsc-pet-scale-head">
              <span className="dsc-pet-label">{t('petScaleLabel')}</span>
              <strong>{scalePct}%</strong>
            </div>
            <input
              type="range"
              className="dsc-pet-slider"
              min={55}
              max={200}
              step={5}
              disabled={!ready || busy}
              value={scalePct}
              aria-label={t('petScaleLabel')}
              onChange={e => setDraggingScale(e.currentTarget.valueAsNumber)}
              onPointerUp={e => void changeScale(e.currentTarget.valueAsNumber)}
              onKeyUp={e => void changeScale(e.currentTarget.valueAsNumber)}
            />
            <div className="dsc-pet-presets">
              {SCALE_PRESETS.map(p => {
                const pct = Math.round(p.value * 100)
                return (
                  <button key={p.labelKey} type="button" className="dsc-pet-chip"
                    aria-pressed={Math.abs(scalePct - pct) <= 3}
                    disabled={!ready || busy}
                    onClick={() => void changeScale(pct)}>
                    {t(p.labelKey)}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="dsc-pet-group">
            <span className="dsc-pet-label">{t('petRowLanguage')}</span>
            <div className="dsc-pet-language" role="group" aria-label={t('petRowLanguage')}>
              <button type="button" aria-pressed={language === 'zh'} disabled={!ready || busy}
                onClick={() => void changeLanguage('zh')}>中文</button>
              <button type="button" aria-pressed={language === 'en'} disabled={!ready || busy}
                onClick={() => void changeLanguage('en')}>English</button>
            </div>
            <div className="dsc-pet-flags">
              {FLAG_KEYS.map(flag => {
                const active = flagValues[flag.field]
                return (
                  <button key={flag.field} type="button" className="dsc-pet-flag"
                    role="switch" aria-checked={active} disabled={!ready || busy}
                    onClick={() => void toggleFlag(flag.field, active)}>
                    <span>{t(flag.labelKey)}</span>
                    <i aria-hidden="true" />
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    )}
  </section>
}
