import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  hasGraphicalDisplay,
  petControlsMode,
  portableElectronBinaryPath,
  resolvePetDataDir,
  resolvePetLaunchSpec,
  sanitizeElectronEnv,
  shouldForceXWayland,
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
})

test('resolvePetLaunchSpec picks native AppKit on macOS and strips ELECTRON_RUN_AS_NODE on Windows & Linux', () => {
  const appDir = '/plugin/desktop-pet'
  const dataDir = '/data/pet'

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

  const winCmdShim = 'C:\\Users\\alice\\AppData\\Roaming\\npm\\electron.cmd'
  const winCmdFiles = new Set([join(appDir, 'electron-main.cjs'), winCmdShim])
  const winCmdSpec = resolvePetLaunchSpec({
    appDir,
    dataDir,
    platform: 'win32',
    env: { DSH_CHAN_PET_ELECTRON_PATH: winCmdShim },
    parentPid: 4321,
    fileExists: p => winCmdFiles.has(p),
  })
  assert.ok(winCmdSpec)
  assert.equal(winCmdSpec.useShell, true)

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

test('Windows and Linux use built-in DSH controls (except double-click), while macOS retains native menus', async () => {
  assert.equal(petControlsMode('darwin'), 'native')
  assert.equal(petControlsMode('win32'), 'dsh-only')
  assert.equal(petControlsMode('linux'), 'dsh-only')

  const preload = await readFile('desktop-pet/electron-preload.cjs', 'utf8')
  const electronMain = await readFile('desktop-pet/electron-main.cjs', 'utf8')
  const petJs = await readFile('desktop-pet/pet.js', 'utf8')
  const petRow = await readFile('src/client/PetRow.tsx', 'utf8')
  const packager = await readFile('scripts/package-desktop-pet.mjs', 'utf8')

  assert.ok(preload.includes("__chanPetEnv"))
  assert.ok(electronMain.includes('IS_DSH_ONLY_CONTROLS'))
  assert.ok(petJs.includes('DSH_ONLY_CONTROLS'))
  assert.ok(petJs.includes("document.addEventListener('dblclick'"))
  assert.ok(petRow.includes('dsc-pet-console'))
  assert.ok(petRow.includes('/expression?value='))
  assert.ok(petRow.includes('/action?value='))
  assert.ok(petRow.includes('/scale?value='))
  assert.ok(petRow.includes('/flags?'))
  assert.ok(!packager.slice(packager.indexOf('const PET_ELECTRON_FILES'), packager.indexOf('function installLocalElectronDist')).includes('settings.html'))
})

test('bundled macOS DSHChanPet.app ships a valid universal (x86_64 + arm64) Mach-O binary and Info.plist', async () => {
  const bin = await readFile('desktop-pet/DSHChanPet.app/Contents/MacOS/dsh-chan-pet')
  assert.equal(bin.readUInt32BE(0), 0xcafebabe, 'expected universal Mach-O fat magic 0xcafebabe')
  const nfat = bin.readUInt32BE(4)
  assert.ok(nfat >= 2, `expected at least 2 architectures, got ${nfat}`)
  const cpuTypes = new Set()
  for (let i = 0; i < nfat; i++) cpuTypes.add(bin.readUInt32BE(8 + i * 20))
  assert.ok(cpuTypes.has(0x01000007), 'missing x86_64 Mach-O slice')
  assert.ok(cpuTypes.has(0x0100000c), 'missing arm64 Mach-O slice')

  const plist = await readFile('desktop-pet/DSHChanPet.app/Contents/Info.plist', 'utf8')
  assert.ok(plist.includes('com.lightporta.dsh-chan-pet'))
  const codeRes = await readFile('desktop-pet/DSHChanPet.app/Contents/_CodeSignature/CodeResources', 'utf8')
  assert.ok(codeRes.includes('<plist'))
})
