import { defaults, type Preferences, type Scheme } from '../types.ts'

type Field = keyof Preferences
export interface SettingsForm {
  getSnapshot(): {
    status: 'loading' | 'ready' | 'unavailable'
    value: Partial<Preferences> | undefined
    revision: number | undefined
    writable: boolean
  }
  subscribe(listener: () => void): () => void
  mutate(ops: readonly { op: 'set'; path: [Field]; value: Preferences[Field] }[], expectedRevision?: number): Promise<boolean>
}

export type WallpaperChoice = { avatar: 'child' | 'girl'; tone: Scheme }
export const gallery: WallpaperChoice[] = [
  { avatar: 'girl', tone: 'light' }, { avatar: 'girl', tone: 'dark' },
  { avatar: 'child', tone: 'light' }, { avatar: 'child', tone: 'dark' },
]

// Both entry points use revision-fenced, changed-field-only writes. In particular,
// a wallpaper click must never change the host's preference or our UI themeMode.
export function commitChanges(form: SettingsForm, revision: number, base: Preferences, next: Partial<Preferences>) {
  const changes: Parameters<SettingsForm['mutate']>[0][number][] = []
  for (const key of Object.keys(defaults) as Field[]) {
    const value = next[key]
    if (value !== undefined && value !== base[key]) changes.push({ op: 'set', path: [key], value })
  }
  return changes.length ? form.mutate(changes, revision) : Promise.resolve(true)
}

export async function selectWallpaper(form: SettingsForm, revision: number, choice: WallpaperChoice | Preferences['wallpaperScheme']) {
  const state = form.getSnapshot()
  if (state.status !== 'ready' || !state.writable || !state.value || revision !== state.revision) return false
  return commitChanges(form, revision, { ...defaults, ...state.value }, typeof choice === 'string'
    ? { wallpaperScheme: choice }
    : { avatarMode: choice.avatar, wallpaperScheme: choice.tone })
}
