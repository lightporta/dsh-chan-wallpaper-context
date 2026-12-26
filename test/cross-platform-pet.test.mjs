import assert from 'node:assert/strict'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  hasGraphicalDisplay,
  portableElectronBinaryPath,
  resolvePetDataDir,
  resolvePetLaunchSpec,
  sanitizeElectronEnv,
  shouldForceXWayland,
  shouldSpawnThroughShell,
} from '../src/host/pet.ts'

test('resolvePetDataDir selects standard per-OS user config directories and respects overrides', () => {
  assert.equal(
    resolvePetDataDir('darwin', {}, '/Users/alice'),
    join('/Users/alice', 'Library', 'Application Support', 'dsh-chan-wallpaper-context-pet'),
  )
  assert.equal(
    resolvePetDataDir('win32', { APPDATA: 'C:\\Users\\alice\\AppData\\Roaming' }, 'C:\\Users\\alice'),
    join('C:\\Users\\alice\\AppData\\Roaming', 'dsh-chan-wallpaper-context-pet'),
  )
  assert.equal(
    resolvePetDataDir('linux', { XDG_CONFIG_HOME: '/home/alice/.xdg' }, '/home/alice'),
    join('/home/alice/.xdg', 'dsh-chan-wallpaper-context-pet'),
  )
  assert.equal(
    resolvePetDataDir('linux', { DSH_CHAN_PET_DATA_DIR: '/custom/pet-dir' }, '/home/alice'),
    '/custom/pet-dir',
  )
})

test('hasGraphicalDisplay blocks headless Linux while allowing X11, Wayland, Windows, and macOS', () => {
  assert.equal(hasGraphicalDisplay('darwin', {}), true)
  assert.equal(hasGraphicalDisplay('win32', {}), true)
  assert.equal(hasGraphicalDisplay('linux', {}), false)
  assert.equal(hasGraphicalDisplay('linux', { DISPLAY: ':0' }), true)
  assert.equal(hasGraphicalDisplay('linux', { WAYLAND_DISPLAY: 'wayland-0' }), true)
  assert.equal(hasGraphicalDisplay('linux', { DSH_CHAN_PET_FORCE: '1' }), true)
  assert.equal(shouldForceXWayland('linux', { DISPLAY: ':0', WAYLAND_DISPLAY: 'wayland-0' }), true)
  assert.equal(shouldForceXWayland('linux', { DISPLAY: ':0' }), false)
  assert.equal(shouldForceXWayland('win32', { DISPLAY: ':0', WAYLAND_DISPLAY: 'wayland-0' }), false)
  assert.equal(shouldSpawnThroughShell('C:\\Users\\alice\\AppData\\Roaming\\npm\\electron.cmd', 'win32'), true)
  assert.equal(shouldSpawnThroughShell('C:\\pet\\runtime\\electron.exe', 'win32'), false)
  assert.equal(shouldSpawnThroughShell('/usr/bin/electron.cmd', 'linux'), false)
})

test('resolvePetLaunchSpec picks native AppKit on macOS and strips ELECTRON_RUN_AS_NODE on Windows & Linux', () => {
  const appDir = '/plugin/desktop-pet'
  const dataDir = '/data/pet'

  // macOS prefers native DSHChanPet.app
  const macNativeFiles = new Set([join(appDir, 'DSHChanPet.app', 'Contents', 'MacOS', 'dsh-chan-pet')])
  const macSpec = resolvePetLaunchSpec({
    appDir,
    dataDir,
    platform: 'darwin',
    env: {},
    parentPid: 1234,
    fileExists: p => macNativeFiles.has(p),
  })
  assert.ok(macSpec)
  assert.equal(macSpec.kind, 'native-macos')
  assert.deepEqual(macSpec.args, [])

  // Windows resolves portable Electron runtime and strips ELECTRON_RUN_AS_NODE
  const winExe = portableElectronBinaryPath(dataDir, 'win32')
  const winFiles = new Set([join(appDir, 'electron-main.cjs'), winExe])
  const winSpec = resolvePetLaunchSpec({
    appDir,
    dataDir,
    platform: 'win32',
    env: { ELECTRON_RUN_AS_NODE: '1', APPDATA: 'C:\\AppData' },
    parentPid: 4321,
    fileExists: p => winFiles.has(p),
  })
  assert.ok(winSpec)
  assert.equal(winSpec.kind, 'electron')
  assert.equal(winSpec.command, winExe)
  assert.deepEqual(winSpec.args, [join(appDir, 'electron-main.cjs')])
  assert.equal('ELECTRON_RUN_AS_NODE' in winSpec.env, false)
  assert.equal(winSpec.env.DSH_CHAN_PET_APP_DIR, appDir)

  // Linux under XWayland prepends --ozone-platform=x11 before the entry script
  const linuxExe = join(appDir, 'runtime', 'electron')
  const linuxFiles = new Set([join(appDir, 'electron-main.cjs'), linuxExe])
  const linuxSpec = resolvePetLaunchSpec({
    appDir,
    dataDir,
    platform: 'linux',
    env: { DISPLAY: ':0', WAYLAND_DISPLAY: 'wayland-0', ELECTRON_RUN_AS_NODE: '1' },
    parentPid: 999,
    fileExists: p => linuxFiles.has(p),
  })
  assert.ok(linuxSpec)
  assert.equal(linuxSpec.kind, 'electron')
  assert.equal(linuxSpec.command, linuxExe)
  assert.deepEqual(linuxSpec.args, ['--ozone-platform=x11', join(appDir, 'electron-main.cjs')])
  assert.equal(sanitizeElectronEnv({ ELECTRON_RUN_AS_NODE: '1', KEEP: 'ok' }, { EXTRA: '1' }).ELECTRON_RUN_AS_NODE, undefined)
})
