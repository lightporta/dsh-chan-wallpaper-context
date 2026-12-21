import * as React from 'react'
import iconSvg from '../../icon.svg'
import { getLiveSnapshot, subscribeLive } from './live'
import { petMood } from './pet-mood'
import css from './pet.css'

export function Pet({ t }: { t: (key: string) => string }) {
  const live = React.useSyncExternalStore(subscribeLive, getLiveSnapshot)
  const [patUntil, setPatUntil] = React.useState(0)
  const [now, setNow] = React.useState(() => Date.now())
  React.useEffect(() => {
    if (patUntil <= now) return
    const timer = window.setTimeout(() => setNow(Date.now()), patUntil - now)
    return () => window.clearTimeout(timer)
  }, [patUntil, now])
  const patting = now < patUntil
  const mood = petMood(live, patting)
  const message = t(`pet.${mood}`)
  function pat() {
    const current = Date.now()
    setNow(current)
    setPatUntil(current + 2600)
  }
  return <div className="dsc-pet" data-mood={mood} data-pat={patting ? 'true' : 'false'}>
    <style>{css}</style>
    <button type="button" className="dsc-pet-button" aria-label={`${t('pet.patLabel')} — ${message}`} title={t('pet.patLabel')} onClick={pat}>
      <span className="dsc-pet-halo" aria-hidden="true" />
      <span className="dsc-pet-art" aria-hidden="true" dangerouslySetInnerHTML={{ __html: iconSvg }} />
      {patting && <span className="dsc-pet-heart" aria-hidden="true">♥</span>}
    </button>
    <span className="dsc-pet-bubble" role="status" aria-live="polite">{message}</span>
  </div>
}
