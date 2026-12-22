import * as React from 'react'
import { defaults } from '../types'
import { commitChanges } from './preferences'
import { usePreferences, type SettingsProps } from './Settings'
import css from './pet-row.css'

export function PetRow({ form, t }: SettingsProps) {
  const state = usePreferences(form)
  const [feedback, setFeedback] = React.useState<'saving' | 'saved' | 'failed' | null>(null)
  const title = React.useId()
  const prefs = { ...defaults, ...state.value }
  const on = prefs.showPet !== false
  const ready = state.status === 'ready' && state.revision !== undefined && state.writable
  const busy = feedback === 'saving'
  async function toggle() {
    if (!ready || busy || state.revision === undefined) return
    setFeedback('saving')
    try {
      const accepted = await commitChanges(form, state.revision, prefs, { showPet: !on })
      setFeedback(accepted ? 'saved' : 'failed')
    } catch {
      setFeedback('failed')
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
