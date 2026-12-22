import * as React from 'react'
import en from '../../locale/en.json'
import zh from '../../locale/zh.json'
import { Frame, type FrameProps } from './Frame'
import { Hud } from './Hud'
import { Settings, type SettingsProps } from './Settings'
import { WallpaperRow } from './WallpaperRow'
import { PetRow } from './PetRow'
import type { SettingsForm } from './preferences'
import { id, installPalette, type Dispose, type Refs, type ThemeService } from './theme'

const frame = 'conversation.hero.frame'
const settings = 'plugins.bundle.config'
const general = 'settings.general.item'
const utilities = 'conversation.session.header.utilities'
type ConfigProps = Pick<SettingsProps, 'useTheme' | 't'>

interface ClientContext {
  effect(setup: () => Dispose, label: string): Dispose
  get?(name: string): unknown
  theme: ThemeService
  locale: {
    register(ns: string, dictionaries: { en: typeof en.ui; zh: typeof en.ui }): Dispose
    bind(ns: string): (key: string) => string
  }
  configForms: { get(entry: string): SettingsForm }
  slots: {
    inject(name: typeof frame | typeof settings | typeof general | typeof utilities, bind: () => Dispose): Dispose
    register(entry: { name: typeof frame; id: string; order: number }, render: React.FC<FrameProps>): Dispose
    register(entry: { name: typeof settings; key: string; locale: string }, render: React.FC<ConfigProps>): Dispose
    register(entry: { name: typeof general; id: string; order: number; locale: string }, render: React.FC<ConfigProps>): Dispose
    register(entry: { name: typeof utilities; id: string; order: number; locale: string }, render: React.FC<any>): Dispose
  }
}

export const inject = ['slots', 'theme', 'locale', 'configForms', 'uiResponsive']

export function apply(ctx: ClientContext, config: Refs): void {
  ctx.effect(() => ctx.locale.register(id, { en: en.ui, zh: zh.ui }), `${id}: locale`)
  const t = ctx.locale.bind(id)
  ctx.effect(() => installPalette(ctx.theme, config.themeMode), `${id}: palette`)

  // The bundle page receives only `view`; the row id addresses the shared Host form.
  const form = ctx.configForms.get(id)
  const openInspector = (): void => {
    const sidebar = ctx.get?.('sidebarRight') as { openTab?(kind: string): void } | undefined
    if (sidebar !== undefined && typeof sidebar.openTab === 'function') sidebar.openTab('dsh-context')
  }
  ctx.slots.inject(settings, () => ctx.slots.register({ name: settings, key: id, locale: id },
    ({ useTheme, t }) => React.createElement(Settings, { form, useTheme, t })))
  // The native Appearance row is order 10 and Font size is 11 on 0.3.0-rc.4.
  ctx.slots.inject(general, () => ctx.slots.register({ name: general, id: `${id}.wallpaper`, order: 10.5, locale: id },
    ({ useTheme, t }) => React.createElement(WallpaperRow, { form, useTheme, t })))
  ctx.slots.inject(general, () => ctx.slots.register({ name: general, id: `${id}.pet`, order: 10.6, locale: id },
    ({ useTheme, t }) => React.createElement(PetRow, { form, useTheme, t })))
  ctx.slots.inject(utilities, () => ctx.slots.register({ name: utilities, id: `${id}.hud`, order: 0, locale: id },
    props => React.createElement(Hud, { ...props, form, openInspector })))
  ctx.slots.inject(frame, () => ctx.slots.register({ name: frame, id: `${id}.frame`, order: -20 },
    props => React.createElement(Frame, { ...props, config, t })))
}
