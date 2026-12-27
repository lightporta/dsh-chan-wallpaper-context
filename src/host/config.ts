import Schema from '@deepseek-ai/schemastery'
import { avatarModes, defaults, themeModes, wallpaperSchemes } from '../types'

function volatileField<T>(field: T): T {
  const candidate = field as T & { volatile?: () => T }
  return typeof candidate?.volatile === 'function' ? candidate.volatile() : field
}

// The Settings service exposes top-level volatile fields to the client across DSH 0.3.x and 0.4.0+.
export const Config = Schema.object({
  themeMode: volatileField(Schema.union([...themeModes]).default(defaults.themeMode)),
  avatarMode: volatileField(Schema.union([...avatarModes]).default(defaults.avatarMode)),
  wallpaperScheme: volatileField(Schema.union([...wallpaperSchemes]).default(defaults.wallpaperScheme)),
  wallpaperOpacity: volatileField(Schema.number().min(0.5).max(1).default(defaults.wallpaperOpacity)),
  reduceMotion: volatileField(Schema.boolean().default(defaults.reduceMotion)),
  showHud: volatileField(Schema.boolean().default(defaults.showHud)),
  showCaptions: volatileField(Schema.boolean().default(defaults.showCaptions)),
  showPet: volatileField(Schema.boolean().default(defaults.showPet)),
})
