import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { Config } from 'dsh-chan-wallpaper-context'
import { defaults, themeModes, avatarModes } from '../src/types.ts'
import { appearance, backgroundKey, id, installPalette, nextLayers, overrides, wallpaperTone } from '../src/client/theme.ts'
import { commitChanges, gallery, selectWallpaper, syncAppearanceDraft } from '../src/client/preferences.ts'

const schemes = ['dark', 'light']
const values = input => Object.fromEntries(Object.entries(Config(input)).map(([k, v]) => [k, v.get()]))

test('all seven live preferences have working defaults and reject invalid writes', () => {
  assert.deepEqual(values({}), defaults)
  for (const patch of [{themeMode:'bright'}, {avatarMode:'whale'}, {wallpaperOpacity:0.49},
    {wallpaperOpacity:1.01}, {wallpaperScheme:'bad'}, {showHud:1}, {reduceMotion:'false'}]) assert.throws(() => values(patch))
  for (const opacity of [0.5, 0.73, 1]) {
    const prefs = { wallpaperOpacity: opacity, reduceMotion: true, showHud: false }
    assert.deepEqual(values(prefs), { ...defaults, ...prefs })
  }
})

test('older settings keep the previous theme-following artwork without a migration', () => {
  const old = values({avatarMode:'girl', themeMode:'light', wallpaperOpacity:0.64})
  assert.equal(old.wallpaperScheme, 'follow-theme')
  for (const mode of schemes) assert.equal(wallpaperTone(old.wallpaperScheme, mode), mode)
  for (const mode of schemes) assert.equal(wallpaperTone(mode === 'dark' ? 'light' : 'dark', mode), mode)
  assert.equal(old.wallpaperOpacity, 0.64)
  assert.equal(old.avatarMode, 'girl')
})

test('all four thumbnails atomically select an image and keep the UI theme in sync', async () => {
  assert.equal(new Set(gallery.map(({avatar,tone}) => backgroundKey(avatar, tone))).size, 4)
  for (const choice of gallery) {
    const base = values({ themeMode:choice.tone === 'light' ? 'dark' : 'light', showHud:false, reduceMotion:true })
    const writes = []
    const form = {
      getSnapshot: () => ({ status:'ready', value:base, revision:37, writable:true }),
      mutate: async (ops, revision) => { writes.push({ ops, revision }); return true },
    }
    assert.equal(await selectWallpaper(form,37,choice), true)
    assert.deepEqual(writes, [{ revision:37, ops:[
      { op:'set', path:['themeMode'], value:choice.tone },
      { op:'set', path:['avatarMode'], value:choice.avatar },
      { op:'set', path:['wallpaperScheme'], value:choice.tone },
    ] }])
    assert.equal(values({ ...base, wallpaperScheme:choice.tone, themeMode:choice.tone }).themeMode, choice.tone)
  }
})

test('following the theme preserves the selected avatar; detail edits keep the wallpaper', async () => {
  const base = values({ wallpaperScheme:'light', avatarMode:'girl' })
  const writes = []
  const form = {
    getSnapshot: () => ({ status:'ready', value:base, revision:9, writable:true }),
    mutate: async ops => { writes.push(ops); return true },
  }
  await selectWallpaper(form,9,{avatar:'girl',tone:'light'})
  assert.deepEqual(writes, [[{op:'set',path:['themeMode'],value:'light'}]])
  await selectWallpaper(form,9,'follow-theme')
  await commitChanges(form,9,base,{ ...base, wallpaperOpacity:0.76 })
  assert.deepEqual(writes, [[{op:'set',path:['themeMode'],value:'light'}],
    [{op:'set', path:['wallpaperScheme'], value:'follow-theme'}],
    [{op:'set',path:['wallpaperOpacity'],value:0.76}]])
})

test('wallpaper writes fail closed on missing, read-only, stale and rejected snapshots', async () => {
  let count = 0
  const base = { status:'ready', value:defaults, revision:4, writable:true }
  for (const change of [{status:'loading'},{status:'unavailable'},{value:undefined},{writable:false},{revision:5},{}]) {
    const form = {getSnapshot: () => ({ ...base,...change }), mutate: async () => { count++; return false }}
    assert.equal(await selectWallpaper(form,4,gallery[0]),false)
  }
  assert.equal(count,1)
})

test('appearance edits keep app theme and explicit wallpaper tone synchronized', () => {
  const base = values({ themeMode: 'follow-host', wallpaperScheme: 'follow-theme' })
  const darkPaper = syncAppearanceDraft(base, { wallpaperScheme: 'dark' })
  assert.equal(darkPaper.themeMode, 'dark')
  assert.equal(darkPaper.wallpaperScheme, 'dark')
  const lightApp = syncAppearanceDraft(darkPaper, { themeMode: 'light' })
  assert.equal(lightApp.themeMode, 'light')
  assert.equal(lightApp.wallpaperScheme, 'light')
  const follow = syncAppearanceDraft(lightApp, { themeMode: 'follow-host' })
  assert.equal(follow.themeMode, 'follow-host')
  assert.equal(follow.wallpaperScheme, 'follow-theme')
  const detail = syncAppearanceDraft(base, { wallpaperOpacity: 0.75 })
  assert.equal(detail.themeMode, 'follow-host')
  assert.equal(detail.wallpaperScheme, 'follow-theme')
})

test('all host / theme / avatar combinations select matching artwork and palette', () => {
  const follow = overrides('follow-host')
  for (const host of schemes) for (const themeMode of themeModes) for (const avatarMode of avatarModes) {
    const prefs = values({ themeMode, avatarMode })
    const scheme = appearance(prefs.themeMode, host)
    assert.equal(scheme, themeMode === 'follow-host' ? host : themeMode)
    assert.equal(backgroundKey(prefs.avatarMode, scheme), `home-${avatarMode === 'girl' ? 'girl' : 'child'}-${scheme}`)
    for (const [key, pair] of Object.entries(overrides(themeMode))) assert.equal(pair[host], follow[key][scheme])
  }
  assert.deepEqual(follow['--dsw-alias-bg-base'], { light:'#C4CDDB', dark:'#1B1C20' })
  assert.deepEqual(follow['--dsw-alias-label-primary'], { light:'#262D40', dark:'#C6C8CE' })
})

test('rapid avatar swaps stay bounded and reduced motion never keeps a stale picture', () => {
  const a = { url: 'girl-dark', girl: true }, b = { url: 'child-dark', girl: false }
  const c = { url: 'child-light', girl: false }
  const first = nextLayers([], a, false)
  const second = nextLayers(first, b, false)
  assert.deepEqual(first, [a])
  assert.deepEqual(second, [b, a])
  assert.deepEqual(nextLayers(second, c, false), [c, b])
  assert.deepEqual(nextLayers(second, c, true), [c])
  assert.deepEqual(nextLayers(second, b, false), [b])
})

test('revised asset URLs resolve to the four original WebP byte streams', async () => {
  const js = await readFile(new URL(import.meta.resolve(id + '/client')), 'utf8')
  for (const avatar of ['girl','child']) for (const scheme of schemes) {
    const key = backgroundKey(avatar, scheme)
    const data = await readFile(`assets/wallpapers/${key}.webp`)
    assert.equal(data.toString('ascii', 8, 12), 'WEBP')
    const hash = createHash('sha1').update(data).digest('hex').slice(0, 12)
    const asset = `${id}/assets/${key}-${hash}.webp`
    assert.ok(js.includes(`plugins/${asset}`))
    assert.deepEqual(await readFile(new URL(import.meta.resolve(asset))), data)
  }
  assert.ok(!js.includes('data:image/webp'))
})

function luminance(hex) {
  const rgb = hex.slice(1).match(/../g).map(v => parseInt(v, 16) / 255)
  return rgb.map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
}
test('primary, secondary, links, buttons and code text on their solid surfaces meet AA', () => {
  const palette = overrides('follow-host')
  for (const scheme of schemes) {
    function check(text, bg) {
      const a = luminance(palette[text][scheme]), b = luminance(palette[bg][scheme])
      const ratio = (Math.max(a,b) + .05) / (Math.min(a,b) + .05)
      assert.ok(ratio >= 4.5, `${scheme}: ${text} / ${bg} = ${ratio}`)
    }
    for (const surface of ['--dsw-alias-bg-base', '--dsw-alias-bg-layer-1', '--dsw-specific-input-major', '--dsw-specific-sidebar-fill']) {
      for (const label of ['label-primary','label-secondary','link']) check(`--dsw-alias-${label}`, surface)
    }
    check('--dsw-alias-label-primary-foreground','--dsw-alias-button-primary-fill')
    for (const key of Object.keys(palette).filter(k => k.startsWith('--shiki-token-'))) check(key, '--shiki-background')
  }
})

test('theme changes replace a single layer and unloading releases layer and subscription', () => {
  const active = new Set(), listeners = new Set()
  let mode, installs = 0
  const ref = { get: () => mode, subscribe: f => { listeners.add(f); return () => listeners.delete(f) } }
  const service = { overrideTokens(source, colors) {
    assert.equal(source, id)
    installs++
    active.add(colors)
    return () => active.delete(colors)
  } }
  for (let pass = 0; pass < 2; pass++) {
    const dispose = installPalette(service, ref)
    for (mode of ['dark','dark','light','follow-host']) {
      for (const notify of listeners) notify()
      assert.deepEqual([...active], [overrides(mode)])
    }
    dispose()
    assert.equal(active.size, 0)
    assert.equal(listeners.size, 0)
  }
  assert.equal(installs, 8)
})

test('explicit theme changes switch the global host theme and external appearance changes fall back to follow-host', async () => {
  let mode = 'light'
  let hostPreference = 'dark'
  let installed = null
  const listeners = new Set()
  let themeListener
  const writes = []
  const form = {
    getSnapshot: () => ({ status: 'ready', value: { themeMode: mode }, revision: 12, writable: true }),
    mutate: async (ops, revision) => { writes.push({ ops, revision }); return true },
  }
  const ref = { get: () => mode, subscribe: f => { listeners.add(f); return () => listeners.delete(f) } }
  const service = {
    overrideTokens(_source, colors) { installed = colors; return () => { installed = null } },
    setTheme(id) { hostPreference = id; themeListener?.() },
    getTheme: () => ({ preference: hostPreference, active: { colorScheme: hostPreference === 'dark' ? 'dark' : 'light' } }),
  }
  const dispose = installPalette(service, ref, {
    form,
    onThemeChange: listener => { themeListener = listener; return () => { themeListener = undefined } },
  })
  // Explicit plugin mode drives the real global appearance so native popovers match.
  assert.equal(hostPreference, 'light')
  assert.deepEqual(installed, overrides('follow-host'))
  mode = 'dark'
  for (const notify of listeners) notify()
  assert.equal(hostPreference, 'dark')
  assert.deepEqual(installed, overrides('follow-host'))
  // A native appearance change wins; the plugin switches both themeMode and pinned wallpaperScheme to follow-host/follow-theme.
  let wallpaperScheme = 'dark'
  form.getSnapshot = () => ({ status: 'ready', value: { themeMode: mode, wallpaperScheme }, revision: 12, writable: true })
  hostPreference = 'system'
  themeListener?.()
  await Promise.resolve()
  assert.deepEqual(writes, [{
    revision: 12,
    ops: [
      { op: 'set', path: ['themeMode'], value: 'follow-host' },
      { op: 'set', path: ['wallpaperScheme'], value: 'follow-theme' },
    ],
  }])
  dispose()
  assert.equal(listeners.size, 0)
})

test('English and Chinese expose the same labels, including every choice', async () => {
  const [en,zh] = await Promise.all(['en','zh'].map(async lang => JSON.parse(await readFile(`locale/${lang}.json`,'utf8')).ui))
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort())
  for (const k of [...Object.keys(defaults), ...themeModes, ...avatarModes]) assert.ok(en[k] && zh[k])
})
