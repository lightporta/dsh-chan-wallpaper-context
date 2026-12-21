export const themeModes = ['follow-host', 'dark', 'light'] as const
export const avatarModes = ['auto', 'girl', 'child'] as const
export const wallpaperSchemes = ['follow-theme', 'light', 'dark'] as const
export type Scheme = 'dark' | 'light'
export interface Preferences {
  themeMode: typeof themeModes[number]
  avatarMode: typeof avatarModes[number]
  wallpaperScheme: typeof wallpaperSchemes[number]
  wallpaperOpacity: number
  reduceMotion: boolean
  showHud: boolean
  showCaptions: boolean
  showPet: boolean
}

export const defaults: Readonly<Preferences> = Object.freeze({
  themeMode: 'follow-host', avatarMode: 'auto', wallpaperScheme: 'follow-theme', wallpaperOpacity: 0.9,
  reduceMotion: false, showHud: true,
  showCaptions: true,
  showPet: true,
})
