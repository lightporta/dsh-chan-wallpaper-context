import * as React from 'react'
import { defaults } from '../types'
import { commitChanges } from './preferences'
import { usePreferences, type SettingsProps } from './Settings'
import css from './pet-row.css'

export function PetRow({ form, t }: SettingsProps) {
  const state = usePreferences(form)
  const [feedback, setFeedback] = React.useState<'saving' | 'saved' | 'failed' | null>(null)
  const [nativeVisible, setNativeVisible] = React.useState<boolean | null>(null)
  const [reachable, setReachable] = React.useState<boolean | null>(null)
  const [nativeLanguage, setNativeLanguage] = React.useState<'zh' | 'en'>('zh')
  const title = React.useId()
  const prefs = { ...defaults, ...state.value }
  const on = reachable === null ? prefs.showPet !== false : reachable ? (nativeVisible ?? prefs.showPet !== false) : false
  const ready = state.status === 'ready' && state.revision !== undefined && state.writable
  const busy = feedback === 'saving'
  React.useEffect(() => {
    let active = true
    const poll = async () => {
      try {
        const response = await fetch('http://127.0.0.1:47831/state', { cache: 'no-store' })
        const state = await response.json() as { visible?: unknown; language?: unknown }
        if (active) {
          setReachable(true)
          if (typeof state.visible === 'boolean') setNativeVisible(state.visible)
          if (state.language === 'zh' || state.language === 'en') setNativeLanguage(state.language)
        }
      } catch {
        if (active) setReachable(false)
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
      const action = next ? 'show' : 'hide'
      try {
        await fetch(`http://127.0.0.1:47831/${action}`, { method: 'POST', mode: 'no-cors' })
      } catch {
        await fetch(`http://127.0.0.1:47832/${action}`, { method: 'POST', mode: 'no-cors' })
      }
      const accepted = await commitChanges(form, state.revision, prefs, { showPet: next })
      setFeedback(accepted ? 'saved' : 'failed')
      if (!accepted) setNativeVisible(!next)
    } catch {
      setFeedback('failed')
      setNativeVisible(!next)
    }
  }
  async function quitPet() {
    if (!ready || busy || state.revision === undefined) return
    setFeedback('saving')
    try {
      try {
        await fetch('http://127.0.0.1:47831/quit', { method: 'POST', mode: 'no-cors' })
      } catch {
        await fetch('http://127.0.0.1:47832/quit', { method: 'POST', mode: 'no-cors' })
      }
      setNativeVisible(false)
      setReachable(false)
      await commitChanges(form, state.revision, prefs, { showPet: false })
      setFeedback('saved')
    } catch {
      setFeedback('failed')
    }
  }
  async function changeLanguage(next: 'zh' | 'en') {
    setNativeLanguage(next)
    try {
      try {
        await fetch(`http://127.0.0.1:47831/language?value=${next}`, { method: 'POST', mode: 'no-cors' })
      } catch {
        await fetch(`http://127.0.0.1:47832/language?value=${next}`, { method: 'POST', mode: 'no-cors' })
      }
    } catch {
      setFeedback('failed')
    }
  }
  return <section className="dsc-pet-row" aria-labelledby={title}>
    <style>{css}</style>
    <div className="dsc-pet-copy">
      <span id={title} className="dsc-pet-title">{t('petRowTitle')}</span>
      <small>{t('petRowHint')}</small>
      <div className="dsc-pet-language" role="group" aria-label={t('petRowLanguage')}>
        <button type="button" aria-pressed={nativeLanguage === 'zh'} disabled={!ready || busy || reachable === false} onClick={() => void changeLanguage('zh')}>中文</button>
        <button type="button" aria-pressed={nativeLanguage === 'en'} disabled={!ready || busy || reachable === false} onClick={() => void changeLanguage('en')}>English</button>
      </div>
      {feedback && <small role="status" aria-live="polite">{feedback === 'saving' ? t('saving') : feedback === 'saved' ? t('saved') : t('wallpaperError')}</small>}
    </div>
    <div className="dsc-pet-actions">
      <button type="button" className="dsc-pet-quit" disabled={!ready || busy || reachable === false}
        onClick={() => void quitPet()}>{t('petRowQuit')}</button>
      <button type="button" className="dsc-pet-switch" role="switch" aria-checked={on} aria-labelledby={title}
        disabled={!ready || busy} onClick={() => void toggle()} title={t(on ? 'petRowHide' : 'petRowShow')}>
        <span aria-hidden="true" />
      </button>
    </div>
  </section>
}
