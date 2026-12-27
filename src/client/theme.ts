import { defaults, type Preferences, type Scheme } from '../types.ts'

export const id = 'dsh-chan-wallpaper-context'
export type Dispose = () => void
export type Synced<T> = { get(): T | undefined; subscribe(notify: () => void): Dispose }
export type Refs = { [K in keyof Preferences]: Synced<Preferences[K]> }
type Pair = Record<Scheme, string>
export interface ThemeService {
  overrideTokens(source: string, tokens: Record<string, Pair>): Dispose
  /** Persist and apply the host's global light/dark appearance. */
  setTheme?(theme: 'light' | 'dark' | 'system'): void
  getTheme?(): { preference?: string; active?: { colorScheme?: Scheme } } | undefined
}
export interface ThemeSyncForm {
  getSnapshot(): {
    status: string
    value?: Partial<Preferences>
    revision?: number
    writable: boolean
  }
  mutate(ops: readonly { op: 'set'; path: [keyof Preferences]; value: Preferences[keyof Preferences] }[], expectedRevision?: number): Promise<boolean>
}
export interface ThemeSyncOptions {
  form?: ThemeSyncForm
  onThemeChange?(listener: () => void): Dispose
}

const colors = {
  base: ['#C4CDDB', '#1B1C20'], card: ['#D8DFE9', '#212329'],
  sidebar: ['#C6CFDD', '#1C1D22'], ink: ['#262D40', '#C6C8CE'],
  secondary: ['#454F65', '#A3AAB8'], accent: ['#3B71DC', '#3D6CD4'],
  line: ['#355FA83A', '#C8D0E01A'], strong: ['#355FA850', '#E2C07D26'],
  good: ['#1F8A62', '#53B986'], warn: ['#B87D14', '#DFB864'], bad: ['#C94A5A', '#DE6E6A'],
  link: ['#143F83', '#91BCFF'], active: ['#B5C6E1', '#30384B'],
  hover: ['#BAC8DD', '#2D3240'], white: ['#FFFFFF', '#FFFFFF'],
  action: ['#2656AB', '#345FBA'], actionHover: ['#1D468D', '#294EAA'],
  deleted: ['#EED9DD', '#3C2021'], added: ['#C8E5D2', '#1B3228'],
  comment: ['#495367', '#9BAABE'], string: ['#185834', '#8FE6BE'],
  keyword: ['#852348', '#FFA2C1'], fn: ['#512F96', '#C4B5FF'], param: ['#763B10', '#FFBA81'],
} as const

// In forced mode the host still owns its native color scheme. Pair the associated
// input, code, diff, menu and text surfaces too, not just the inspected base 14.
const aliases: Record<string, keyof typeof colors> = {
  'bg-base': 'base', 'bg-layer-1': 'card', 'bg-layer-2': 'card', 'bg-layer-3': 'card',
  'bg-overlay': 'card', 'bg-module-platform': 'sidebar', 'bg-skeleton': 'hover',
  'border-l1': 'line', 'border-l2': 'strong', 'border-l3': 'strong', 'border-l4': 'strong',
  'brand-primary': 'accent', 'brand-text': 'ink', 'link': 'link',
  'label-primary': 'ink', 'label-secondary': 'secondary', 'label-tertiary': 'secondary',
  'label-caption': 'secondary', 'label-primary-dimmed': 'secondary', 'label-primary-bluish': 'link',
  'label-on-color': 'white', 'label-primary-foreground': 'white', 'label-primary-inverted': 'white',
  'label-deep-diving': 'link', 'label-deep-diving-shimmer': 'fn',
  'state-error-primary': 'bad', 'state-idle-primary': 'secondary',
  'state-success-primary': 'good', 'state-warn-primary': 'warn',
  'state-business-primary': 'link', 'state-business-tertiary': 'card', 'menu-icon': 'ink',
  'card-fill': 'card', 'card-fill-hover': 'hover', 'menu-group-header-fill': 'card',
  'button-floating-fill': 'card', 'button-floating-hover': 'hover', 'button-elevated-fill': 'card',
  'button-primary-fill': 'action', 'button-primary-hover': 'actionHover', 'button-info-fill': 'action',
  'button-info-hover': 'actionHover', 'interactive-bg-hover-solid': 'hover',
  'button-ghost-active-fill': 'active', 'button-ghost-active-hover': 'hover',
  'markdown-inline-code': 'card', 'markdown-code-block': 'card', 'markdown-code-block-banner': 'sidebar',
  'markdown-code-segment-selected': 'active', 'markdown-code-segment-unselected': 'card',
  'markdown-citation': 'card', 'markdown-tag': 'card', 'markdown-placeholder': 'card',
  'file-diff-added-bg': 'added', 'file-diff-added-gutter': 'added',
  'file-diff-deleted-bg': 'deleted', 'file-diff-deleted-gutter': 'deleted',
  'json-tree-keyword': 'fn', 'json-tree-key': 'ink', 'json-tree-string': 'keyword',
  'json-tree-number': 'string', 'json-tree-punctuation': 'secondary', 'json-tree-property': 'link',
}
const specific: Record<string, keyof typeof colors> = {
  'sidebar-fill': 'sidebar', 'sidebar-nav-item-active': 'active', 'sidebar-nav-item-active-accent': 'active',
  'bubble': 'card', 'bubble-highlight': 'active', 'input-major': 'card', 'login-input': 'card',
  'selector': 'card', 'tip': 'card', 'menu': 'card',
}
const syntax: Record<string, keyof typeof colors> = {
  'foreground': 'ink', 'background': 'card', 'token-constant': 'link', 'token-string': 'string',
  'token-comment': 'comment', 'token-keyword': 'keyword', 'token-parameter': 'param',
  'token-function': 'fn', 'token-string-expression': 'string', 'token-punctuation': 'secondary', 'token-link': 'link',
}

export function overrides(mode: Preferences['themeMode']): Record<string, Pair> {
  const result: Record<string, Pair> = {}
  const side = (light: string, dark: string): Pair => ({
    light: mode === 'dark' ? dark : light,
    dark: mode === 'light' ? light : dark,
  })
  function add(prefix: string, map: typeof aliases) {
    for (const [token, name] of Object.entries(map)) {
      const [light, dark] = colors[name]
      result[prefix + token] = { light: mode === 'dark' ? dark : light, dark: mode === 'light' ? light : dark }
    }
  }
  add('--dsw-alias-', aliases)
  add('--dsw-specific-', specific)
  add('--dsw-', { 'menu-surface-fill': 'card' })
  add('--shiki-', syntax)
  // macOS draws the sidebar over native vibrancy with separate tint/wash/glass
  // variables. They are not part of the alias palette, so pair them explicitly;
  // in forced dark the opaque tint also masks light native vibrancy behind it.
  Object.assign(result, {
    '--dsw-specific-sidebar-tint': side(
      'color-mix(in srgb, color-mix(in srgb, var(--dsw-specific-sidebar-fill) 97%, rgb(122 155 240)) 40%, transparent)',
      'color-mix(in srgb, var(--dsw-specific-sidebar-fill) 90%, transparent)',
    ),
    '--dsw-specific-sidebar-wash-top': side('rgb(122 155 240 / 0.10)', 'rgb(122 155 240 / 0.08)'),
    '--dsw-specific-sidebar-wash-top-clear': side('rgb(122 155 240 / 0)', 'rgb(122 155 240 / 0)'),
    '--dsw-specific-sidebar-wash-bottom': side('rgb(143 137 184 / 0.09)', 'rgb(143 137 184 / 0.07)'),
    '--dsw-specific-sidebar-wash-bottom-clear': side('rgb(143 137 184 / 0)', 'rgb(143 137 184 / 0)'),
    '--dsw-specific-sidebar-glass-fill': side('rgb(255 255 255 / 0.55)', 'rgb(255 255 255 / 0.15)'),
    '--dsw-specific-sidebar-glass-hover': side('rgb(255 255 255 / 0.30)', 'rgb(255 255 255 / 0.20)'),
    '--dsw-specific-sidebar-glass-collapsed-fill': side('transparent', 'rgb(255 255 255 / 0.15)'),
    '--dsw-specific-sidebar-glass-collapsed-hover': side('var(--dsw-alias-interactive-bg-hover)', 'rgb(255 255 255 / 0.20)'),
  })
  return result
}

export function installPalette(service: ThemeService, mode: Refs['themeMode'], options: ThemeSyncOptions = {}): Dispose {
  let current = mode.get() ?? defaults.themeMode
  const globalSync = typeof service.setTheme === 'function'
  let applyingGlobal = false
  let adoptedFromExternal = false
  const initialPref = service.getTheme?.()?.preference
  let savedHostPref: 'light' | 'dark' | 'system' | null =
    initialPref === 'light' || initialPref === 'dark' || initialPref === 'system' ? initialPref : null

  // With global sync the host owns the active light/dark scheme (including
  // native popovers, menus and portals); our token layer supplies the matching
  // Mist/Abyss palette for whichever scheme the host actually resolved.
  let release = service.overrideTokens(id, globalSync ? overrides('follow-host') : overrides(current))
  const applyGlobal = (next: Preferences['themeMode']): void => {
    if (!globalSync) return
    if (next === 'dark' || next === 'light') {
      const hostPref = service.getTheme?.()?.preference
      if (savedHostPref === null && (hostPref === 'light' || hostPref === 'dark' || hostPref === 'system')) {
        savedHostPref = hostPref
      }
      if (hostPref !== next) {
        applyingGlobal = true
        try {
          service.setTheme?.(next)
        } finally {
          applyingGlobal = false
        }
      }
      return
    }
    if (next === 'follow-host' && !adoptedFromExternal && savedHostPref === 'system') {
      if (service.getTheme?.()?.preference !== 'system') {
        applyingGlobal = true
        try {
          service.setTheme?.('system')
        } finally {
          applyingGlobal = false
        }
      }
    }
  }
  applyGlobal(current)
  let themeOff: Dispose | undefined
  if (globalSync && options.onThemeChange) {
    themeOff = options.onThemeChange(() => {
      if (applyingGlobal) return
      const form = options.form
      const state = form?.getSnapshot()
      const effectiveMode = state?.value?.themeMode ?? mode.get() ?? defaults.themeMode
      if (effectiveMode !== 'dark' && effectiveMode !== 'light') return
      const snapshot = service.getTheme?.()
      if (snapshot === undefined || snapshot.preference === effectiveMode) return
      if (snapshot.preference === 'light' || snapshot.preference === 'dark' || snapshot.preference === 'system') {
        savedHostPref = snapshot.preference
      }
      // Someone changed the DSH appearance globally (for example the native
      // Appearance row). Adopt follow-host (and follow-theme for wallpaper)
      // instead of fighting them so both UI and Home wallpaper stay in sync.
      if (state?.status === 'ready' && state.writable && state.revision !== undefined) {
        adoptedFromExternal = true
        const ops: { op: 'set'; path: [keyof Preferences]; value: Preferences[keyof Preferences] }[] = [
          { op: 'set', path: ['themeMode'], value: 'follow-host' },
        ]
        if (state.value?.wallpaperScheme && state.value.wallpaperScheme !== 'follow-theme') {
          ops.push({ op: 'set', path: ['wallpaperScheme'], value: 'follow-theme' })
        }
        void form?.mutate(ops, state.revision).catch(() => {})
      }
    })
  }
  const unsubscribe = mode.subscribe(() => {
    const next = mode.get() ?? defaults.themeMode
    if (current === next) return
    current = next
    if (globalSync) {
      applyGlobal(next)
      adoptedFromExternal = false
      return
    }
    const old = release
    release = service.overrideTokens(id, overrides(next))
    old() // The host only retracts a layer if it has not already been replaced.
  })
  return () => {
    unsubscribe()
    themeOff?.()
    release()
  }
}

export function appearance(mode: Preferences['themeMode'], host: Scheme): Scheme {
  return mode === 'follow-host' ? host : mode
}

export function wallpaperTone(choice: Preferences['wallpaperScheme'], theme: Scheme): Scheme {
  // Wallpaper and App appearance are a single visual theme. Legacy configs may
  // still contain a mismatched explicit tone; always render the effective App
  // theme until the next atomic selection updates both fields together.
  return theme
}

export function backgroundKey(avatar: Preferences['avatarMode'], scheme: Scheme) {
  return `home-${avatar === 'girl' ? 'girl' : 'child'}-${scheme}` as const
}

export function wallpaper(avatar: Preferences['avatarMode'], scheme: Scheme): string {
  return __DSC_ASSET__(__DSC_WALLS__[backgroundKey(avatar, scheme)])
}

export type Picture = { url: string; girl: boolean }

/** At most the newly decoded picture and its immediate predecessor. */
export function nextLayers([current]: Picture[], next: Picture, still: boolean): Picture[] {
  return !still && current && current.url !== next.url ? [next, current] : [next]
}
