import * as React from 'react'
import { defaults } from '../types'
import { commitChanges } from './preferences'
import { usePreferences, type SettingsProps } from './Settings'
import css from './pet-row.css'

export function PetRow({ form, t }: SettingsProps) {
  const state = usePreferences(form)
  const [feedback, setFeedback] = React.useState<'saving' | 'saved' | 'failed' | null>(null)
  const [nativeVisible, setNativeVisible] = React.useState<boolean | null>(null)
  const title = React.useId()
  const prefs = { ...defaults, ...state.value }
  const on = nativeVisible ?? prefs.showPet !== false
  const ready = state.status === 'ready' && state.revision !== undefined && state.writable
  const busy = feedback === 'saving'
  React.useEffect(() => {
    let active = true
    const poll = async () => {
      try {
        const response = await fetch('http://127.0.0.1:47831/state', { cache: 'no-store' })
        const state = await response.json() as { visible?: unknown }
        if (active && typeof state.visible === 'boolean') setNativeVisible(state.visible)
      } catch {
        // The native pet may still be starting; the config value remains the fallback.
      }
    }
    void poll()
    const timer = window.setInterval(() => { void poll() }, 450)
    return () => { active = false; window.clearInterval(timer) }
  }, [])
  async function toggle() {
    if (!ready || busy || state.revision === undefined) return
    const next = !on
    setNativeVisible(next)
    setFeedback('saving')
    try {
      await fetch(`http://127.0.0.1:47831/${next ? 'show' : 'hide'}`, { method: 'POST', mode: 'no-cors' })
      const accepted = await commitChanges(form, state.revision, prefs, { showPet: next })
      setFeedback(accepted ? 'saved' : 'failed')
      if (!accepted) setNativeVisible(!next)
    } catch {
      setFeedback('failed')
      setNativeVisible(!next)
    }
  }
  return <section className="dsc-pet-row" aria-labelledby={title}>
    <style>{css}</style>
    <div className="dsc-pet-copy">
      <span id={title} className="dsc-pet-title">{t('petRowTitle')}</span>
      <small>{t('petRowHint')}</small>
      {feedback && <small role="status" aria-live="polite">{feedback === 'saving' ? t('saving') : feedback === 'saved' ? t('saved') : t('wallpaperError')}</small>}
    </div>
    <button type="button" className="dsc-pet-switch" role="switch" aria-checked={on} aria-labelledby={title}
      disabled={!ready || busy} onClick={() => void toggle()} title={t(on ? 'petRowHide' : 'petRowShow')}>
      <span aria-hidden="true" />
    </button>
  </section>
}
