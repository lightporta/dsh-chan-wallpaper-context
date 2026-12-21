import * as React from 'react'
import { defaults } from '../types'
import { gallery, selectWallpaper, type WallpaperChoice } from './preferences'
import { usePreferences, type SettingsProps } from './Settings'
import { appearance, wallpaper, wallpaperTone } from './theme'
import css from './wallpaper-row.css'

function Thumbnail({ choice, t }: { choice: WallpaperChoice; t: SettingsProps['t'] }) {
  const [failed, setFailed] = React.useState(false)
  return <span className="dsc-thumb" data-avatar={choice.avatar}>
    {failed ? <span>{t('previewFailed')}</span> :
      <img alt="" draggable={false} loading="lazy" decoding="async" src={wallpaper(choice.avatar, choice.tone)}
        onError={() => setFailed(true)} />}
  </span>
}

export function WallpaperRow({ form, t, useTheme }: SettingsProps) {
  const state = usePreferences(form)
  const host = useTheme(s => s.active.colorScheme)
  const title = React.useId()
  const [feedback, setFeedback] = React.useState<'saving' | 'saved' | 'wallpaperRejected' | 'wallpaperError' | null>(null)
  const { status, revision, writable } = state
  const prefs = { ...defaults, ...state.value }
  const tone = wallpaperTone(prefs.wallpaperScheme, appearance(prefs.themeMode, host))
  const avatar = prefs.avatarMode === 'auto' ? 'child' : prefs.avatarMode
  const follow = prefs.wallpaperScheme === 'follow-theme'
  const busy = feedback === 'saving'
  const locked = busy || !writable

  async function choose(choice: Parameters<typeof selectWallpaper>[2]) {
    if (locked || revision === undefined) return
    setFeedback('saving')
    try {
      const ok = await selectWallpaper(form, revision, choice)
      setFeedback(ok ? 'saved' : 'wallpaperRejected')
    } catch {
      setFeedback('wallpaperError')
    }
  }

  return <section className="dsc-wallpaper-row" aria-labelledby={title}>
    <style>{css}</style>
    <div className="dsc-wallpaper-head">
      <span id={title}>{t('homeWallpaper')}</span>
      {status === 'ready' && <label>
        <input type="checkbox" checked={follow} disabled={locked}
          onChange={e => void choose(e.currentTarget.checked ? 'follow-theme' : tone)} />
        {t('follow-theme')}
      </label>}
    </div>
    {status !== 'ready' || !state.value || revision === undefined
      ? <small role="status">{t(status === 'loading' ? 'loading' : 'unavailable')}</small>
      : <>
        <div className="dsc-wallpaper-list" role="group" aria-labelledby={title} aria-busy={busy}>
          {gallery.map(choice => {
            const active = choice.avatar === avatar && choice.tone === tone
            return <button type="button" key={`${choice.avatar}-${choice.tone}`} aria-pressed={active}
              aria-disabled={locked} onClick={() => void choose(choice)}>
              <Thumbnail choice={choice} t={t} />
              {active && <svg className="dsc-chosen" aria-hidden="true" viewBox="0 0 20 20">
                <path d="m5 10 3.4 3.5L15 6.8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>}
              <span>{t(choice.avatar)} · {t(`tone-${choice.tone}`)}</span>
            </button>
          })}
        </div>
        <div className="dsc-wallpaper-foot">
          <small>{t('wallpaperHint')}</small>
          <small role="status" aria-live="polite">{!writable ? t('readOnly') : feedback && t(feedback)}</small>
        </div>
      </>}
  </section>
}
