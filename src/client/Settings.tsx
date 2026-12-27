import * as React from 'react'
import type { Preferences, Scheme } from '../types'
import { avatarModes, defaults, themeModes, wallpaperSchemes } from '../types'
import { appearance, wallpaper, wallpaperTone } from './theme'
import { commitChanges, syncAppearanceDraft, type SettingsForm } from './preferences'
import { PetRow } from './PetRow'
import css from './settings.css'

type Field = keyof Preferences
type Draft = { revision: number; base: Preferences; value: Preferences }
type Notice = 'saving' | 'saved' | 'declined' | 'failed' | null

export interface SettingsProps {
  form: SettingsForm
  t: (key: string) => string
  useTheme: <T>(pick: (s: { active: { colorScheme: Scheme } }) => T) => T
}

const fields = Object.keys(defaults) as Field[]

function Preview({ value, scheme, t }: { value: Preferences; scheme: Scheme; t: SettingsProps['t'] }) {
  const [failed, setFailed] = React.useState<string>()
  const src = React.useMemo(() => {
    try {
      return wallpaper(value.avatarMode, scheme)
    } catch {
      return ''
    }
  }, [value.avatarMode, scheme])
  const avatar = value.avatarMode === 'auto' ? 'child' : value.avatarMode
  return (
    <figure>
      <div className="dsc-artwork" data-scheme={scheme} data-avatar={avatar}>
        {src && failed !== src
          ? <img alt="" src={src} style={{ opacity: value.wallpaperOpacity }} onLoad={() => setFailed(undefined)} onError={() => setFailed(src)} />
          : <span role="status">{t('previewFailed')}</span>}
      </div>
      <figcaption>
        <strong>{t('preview')}</strong> · {t(scheme)} · {t(avatar)}
      </figcaption>
    </figure>
  )
}

export function usePreferences(form: SettingsForm) {
  const subscribe = React.useMemo(() => form.subscribe.bind(form), [form])
  const getSnapshot = React.useMemo(() => form.getSnapshot.bind(form), [form])
  return React.useSyncExternalStore(subscribe, getSnapshot)
}

export function Settings({ form, t, useTheme }: SettingsProps) {
  const state = usePreferences(form)
  const hostScheme = useTheme(s => s.active.colorScheme)
  const id = React.useId()
  const [draft, setDraft] = React.useState<Draft | null>(null)
  const [notice, setNotice] = React.useState<Notice>(null)
  const { status, revision, writable } = state

  if (status !== 'ready' || revision === undefined || !state.value) {
    return <div className="dsc-settings" role="status">
      <style>{css}</style>
      {t(status === 'loading' ? 'loading' : 'unavailable')}
    </div>
  }

  // Only an edit pins a snapshot. With no draft the controls follow the Host directly.
  const base = draft?.base ?? { ...defaults, ...state.value }
  const value = draft?.value ?? base
  const scheme = wallpaperTone(value.wallpaperScheme, appearance(value.themeMode, hostScheme))
  const opacity = `${Math.round(value.wallpaperOpacity * 100)}%`
  const saving = notice === 'saving'
  const conflict = !saving && draft !== null && draft.revision !== revision
  const locked = !writable || saving || conflict

  function edit(patch: Partial<Preferences>) {
    if (locked || revision === undefined) return
    const next = syncAppearanceDraft(value, patch)
    setDraft(fields.some(key => next[key] !== base[key])
      ? { revision: draft?.revision ?? revision, base, value: next } : null)
    setNotice(null)
  }

  async function save() {
    if (locked || !draft) return
    setNotice('saving')
    try {
      // Leave inherited fields untouched, and never rebase changes without consent.
      const accepted = await commitChanges(form, draft.revision, base, value)
      if (accepted) setDraft(null)
      setNotice(accepted ? 'saved' : 'declined')
    } catch {
      setNotice('failed')
    }
  }

  const error = conflict ? 'conflict' : notice === 'failed' || notice === 'declined' ? notice : null
  const message = !writable ? 'readOnly' : notice ?? (draft ? 'unsaved' : null)
  return (
    <section className="dsc-settings" aria-label={t('appearance')}>
      <style>{css}</style>
      <div className="dsc-layout">
        <Preview value={value} scheme={scheme} t={t} />
        <div className="dsc-controls">
          <fieldset disabled={locked}>
            <legend>{t('themeMode')}</legend>
            <div className="dsc-options">
              {themeModes.map(themeMode => <label key={themeMode}>
                <input type="radio" name={`${id}-theme`} value={themeMode} checked={value.themeMode === themeMode}
                  onChange={() => edit({ themeMode })} />
                <span>{t(themeMode)}</span>
              </label>)}
            </div>
          </fieldset>
          <fieldset disabled={locked} aria-describedby={`${id}-auto`}>
            <legend>{t('avatarMode')}</legend>
            <div className="dsc-options">
              {avatarModes.map(avatarMode => <label key={avatarMode}>
                <input type="radio" name={`${id}-avatar`} value={avatarMode} checked={value.avatarMode === avatarMode}
                  onChange={() => edit({ avatarMode })} />
                <span>{t(avatarMode)}</span>
              </label>)}
            </div>
            <small id={`${id}-auto`}>{t('autoHint')}</small>
          </fieldset>
          <fieldset disabled={locked}>
            <legend>{t('wallpaperScheme')}</legend>
            <div className="dsc-options">
              {wallpaperSchemes.map(wallpaperScheme => <label key={wallpaperScheme}>
                <input type="radio" name={`${id}-tone`} value={wallpaperScheme} checked={value.wallpaperScheme === wallpaperScheme}
                  onChange={() => edit({ wallpaperScheme })} />
                <span>{t(wallpaperScheme === 'follow-theme' ? wallpaperScheme : `tone-${wallpaperScheme}`)}</span>
              </label>)}
            </div>
          </fieldset>
          <label className="dsc-range">
            {t('wallpaperOpacity')}<span aria-hidden="true">{opacity}</span>
            <input type="range" min={0.5} max={1} step={0.01} disabled={locked} value={value.wallpaperOpacity}
              aria-valuetext={opacity} onChange={event => edit({ wallpaperOpacity: event.currentTarget.valueAsNumber })} />
          </label>
        </div>
      </div>
      {(['reduceMotion', 'showHud', 'showCaptions'] as const).map(field => (
        <label className="dsc-toggle" key={field}>
          <span><span id={`${id}-${field}`}>{t(field)}</span><small id={`${id}-${field}-hint`}>{t(`${field}Hint`)}</small></span>
          <input type="checkbox" role="switch" checked={value[field]} aria-checked={value[field]} disabled={locked}
            aria-labelledby={`${id}-${field}`} aria-describedby={`${id}-${field}-hint`}
            onChange={event => edit({ [field]: event.currentTarget.checked })} />
        </label>
      ))}
      <PetRow form={form} t={t} useTheme={useTheme} defaultExpanded />
      <div className="dsc-actions">
        <div className="dsc-feedback">
          {error && <span role="alert">{t(error)}</span>}
          <span role="status">{message && (!error || !writable) ? t(message) : null}</span>
        </div>
        <button type="button" disabled={!draft || saving} onClick={() => { setDraft(null); setNotice(null) }}>
          {t(conflict || notice === 'declined' ? 'reload' : 'cancel')}
        </button>
        <button type="button" className="dsc-save" disabled={locked || !draft} onClick={save}>
          {t(saving ? 'saving' : 'save')}
        </button>
      </div>
    </section>
  )
}
