import * as React from 'react'
import { createPortal } from 'react-dom'
import { defaults, type Scheme } from '../types'
import { resolveAvatar } from '../shared/telemetry'
import { appearance, nextLayers, wallpaper, wallpaperTone, type Picture, type Refs, type Synced } from './theme'
import { getLiveSnapshot, subscribeLive } from './live'
import { statusCaption } from './captions'
import css from './theme.css'

export interface FrameProps {
  hero: boolean
  children?: React.ReactNode
  useTheme<T>(pick: (s: { active: { colorScheme: Scheme } }) => T): T
  useMediaQuery(query: string): boolean
  t(key: string): string
}

function useField<T>(field: Synced<T>, fallback: T) {
  return React.useSyncExternalStore(field.subscribe, field.get) ?? fallback
}

function Wallpaper({ url, girl, opacity, still }: Picture & { opacity: number; still: boolean }) {
  const [layers, setLayers] = React.useState<Picture[]>([])
  const currentUrl = layers[0]?.url
  React.useEffect(() => {
    // An interrupted CSS animation does not emit animationend. Discard its old
    // picture now so switching the OS motion preference back cannot replay it.
    if (still) setLayers(current => current.length > 1 ? current.slice(0, 1) : current)
    if (currentUrl === url) return
    let live = true
    const image = new Image()
    image.src = url
    void image.decode().then(() => {
      if (!live) return
      setLayers(current => nextLayers(current, { url, girl }, still))
    }, () => {
      // Retain the last decoded image, or the solid page if the initial load fails.
    })
    return () => { live = false }
  }, [url, girl, still, currentUrl])

  // The outgoing layer fades over a fully opaque incoming one. The parent owns
  // opacity, so the background never flashes through in the middle of the fade.
  return <div className="dsc-water" style={{ opacity }}>
    {layers.map((picture, index) => <div key={picture.url} className="dsc-picture"
      data-girl={picture.girl} data-out={index !== 0}
      style={{ backgroundImage: `url("${picture.url}")` }}
      onAnimationEnd={index !== 0 ? () => setLayers(current => current[1] === picture ? current.slice(0, 1) : current) : undefined}
    />)}
  </div>
}

const motes = [[94, 212, 2.3], [181, 328, 1.5], [312, 148, 2], [385, 558, 1.8],
  [559, 104, 1.6], [1054, 539, 2.2], [1153, 370, 1.7], [823, 634, 2.5]] as const

function Sonar({ hero }: { hero: boolean }) {
  return <svg className="dsc-sonar" viewBox="0 0 1200 760" preserveAspectRatio="xMidYMid slice" fill="none">
    <g stroke="currentColor" strokeWidth="1" transform="rotate(-21 296 414)">
      <ellipse cx="80" cy="390" rx="388" ry="222" strokeDasharray="260 15 14 8 1 12 76 45" />
      <ellipse className="dsc-sweep" cx="80" cy="390" rx="405" ry="240" strokeDasharray="1 8 1 8 1 8 72 236" />
      <path d="M-106 110C272 62 590 356 498 541S-3 670-132 549" />
      <path d="M741 803C853 529 1251 396 1423 610M811 784C936 541 1276 428 1418 615" />
      <circle cx="468" cy="390" r="6"/><circle cx="468" cy="390" r="2" fill="currentColor"/>
    </g>
    {hero && motes.map(([x, y, r], i) => <circle key={x} className="dsc-mote" cx={x} cy={y} r={r}
      fill="currentColor" style={{ animationDelay: `${-i * 1.7}s` }} />)}
  </svg>
}

function Home({ config, scheme, useMediaQuery }: { config: Refs; scheme: Scheme } & Pick<FrameProps, 'useMediaQuery'>) {
  const avatarMode = useField(config.avatarMode, defaults.avatarMode)
  const live = React.useSyncExternalStore(subscribeLive, getLiveSnapshot)
  const avatar = resolveAvatar(avatarMode, live.utilizationPct, live.reasoning)
  const tone = wallpaperTone(useField(config.wallpaperScheme, defaults.wallpaperScheme), scheme)
  const opacity = useField(config.wallpaperOpacity, defaults.wallpaperOpacity)
  const systemStill = useMediaQuery('(prefers-reduced-motion: reduce)')
  const still = useField(config.reduceMotion, defaults.reduceMotion) || systemStill
  return <div className="dsc-scene dsc-home" data-still={still} data-mixed={scheme !== tone} aria-hidden="true">
    <Wallpaper url={wallpaper(avatar, tone)} girl={avatar === 'girl'} opacity={opacity} still={still} />
    <div className="dsc-scrim" />
    <Sonar hero />
  </div>
}

export function Frame({ hero, useTheme, useMediaQuery, t, children, config }: FrameProps & { config: Refs }) {
  const host = useTheme(s => s.active.colorScheme)
  const mode = useField(config.themeMode, defaults.themeMode)
  const live = React.useSyncExternalStore(subscribeLive, getLiveSnapshot)
  const showCaptions = useField(config.showCaptions, defaults.showCaptions)
  const showPet = useField(config.showPet, defaults.showPet)
  const [skyHost, setSkyHost] = React.useState<HTMLElement | null>(null)
  React.useEffect(() => {
    if (!hero) return
    const sky = document.createElement('div')
    sky.id = 'dsc-sky-host'
    sky.setAttribute('aria-hidden', 'true')
    document.body.appendChild(sky)
    document.documentElement.dataset.dscSky = 'on'
    setSkyHost(sky)
    return () => {
      delete document.documentElement.dataset.dscSky
      setSkyHost(null)
      sky.remove()
    }
  }, [hero])
  React.useEffect(() => {
    void fetch(`http://127.0.0.1:47831/${showPet ? 'show' : 'hide'}`, { method: 'POST', mode: 'no-cors' }).catch(() => {})
  }, [showPet])
  // The scroll body remains a direct flex child in both phases. Never key the
  // subtree containing the user's draft, selection, transcript or scroll state.
  return <>
    <style>{css}</style>
    {hero && skyHost ? createPortal(<Home config={config} scheme={appearance(mode, host)} useMediaQuery={useMediaQuery} />, skyHost)
      : !hero ? <div className="dsc-scene dsc-chat" aria-hidden="true"><Sonar hero={false} /></div> : null}
    {hero && showCaptions && <div className="dsc-caption" data-pressure={live.pressure} role="status" aria-live="polite">
      {statusCaption(live, t)}
    </div>}
    {children}
  </>
}
