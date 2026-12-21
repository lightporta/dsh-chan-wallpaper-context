import Schema from '@deepseek-ai/schemastery'
import { avatarModes, defaults, themeModes, wallpaperSchemes } from '../types'

// The Settings service exposes only top-level volatile fields to the client.
export const Config = Schema.object({
  themeMode: Schema.union([...themeModes]).default(defaults.themeMode).volatile(),
  avatarMode: Schema.union([...avatarModes]).default(defaults.avatarMode).volatile(),
  wallpaperScheme: Schema.union([...wallpaperSchemes]).default(defaults.wallpaperScheme).volatile(),
  wallpaperOpacity: Schema.number().min(0.5).max(1).default(defaults.wallpaperOpacity).volatile(),
  reduceMotion: Schema.boolean().default(defaults.reduceMotion).volatile(),
  showHud: Schema.boolean().default(defaults.showHud).volatile(),
  showCaptions: Schema.boolean().default(defaults.showCaptions).volatile(),
  showPet: Schema.boolean().default(defaults.showPet).volatile(),
})
