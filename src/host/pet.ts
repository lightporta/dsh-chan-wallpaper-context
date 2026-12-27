import { spawn } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { createServer, get as httpGet } from 'node:http'
import { homedir } from 'node:os'
import { delimiter, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { PetLiveEvent } from './petWorkStatus.ts'

interface ExitProcess {
  on(event: string, callback: (...args: any[]) => void): void
  kill(signal?: string): boolean
  unref?(): void
}

export interface PetLaunchSpec {
  kind: 'native-macos' | 'electron'
  command: string
  args: string[]
  env: Record<string, string | undefined>
  useShell?: boolean
}

const SUPPORTED_PLATFORMS = new Set(['darwin', 'win32', 'linux'])

let child: ExitProcess | null = null
let retryTimer: ReturnType<typeof setTimeout> | null = null
let retries = 0
let controlServer: ReturnType<typeof createServer> | null = null
let launchNative: (() => void) | null = null
let bootstrapInFlight = false
let lastEventWriteAt = 0
let pendingEventTimer: ReturnType<typeof setTimeout> | null = null
let queuedLiveEvent: PetLiveEvent | null = null
let commandSeqCounter = Date.now()

const MIN_EVENT_WRITE_INTERVAL_MS = 180

const CONTROL_DEFAULTS = {
  visible: true,
  scale: 1,
  expression: 'auto',
  language: 'zh',
  topmost: true,
  workStatusEnabled: true,
  roamEnabled: true,
  soundEnabled: true,
} as const

export function isSupportedPetPlatform(platform = process.platform): boolean {
  return SUPPORTED_PLATFORMS.has(platform)
}

export function petControlsMode(platform = process.platform): 'native' | 'dsh-only' {
  return platform === 'darwin' ? 'native' : 'dsh-only'
}

/** Headless Linux guard: avoid crash-loops on SSH/container hosts without X11/Wayland. */
export function hasGraphicalDisplay(
  platform = process.platform,
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (!SUPPORTED_PLATFORMS.has(platform)) return false
  if (platform !== 'linux') return true
  if (env.DSH_CHAN_PET_FORCE === '1') return true
  return Boolean(env.DISPLAY || env.WAYLAND_DISPLAY)
}

export function shouldForceXWayland(
  platform = process.platform,
  env: Record<string, string | undefined> = process.env,
): boolean {
  return platform === 'linux' && Boolean(env.WAYLAND_DISPLAY) && Boolean(env.DISPLAY)
}

/** Resolve OS-appropriate persistent configuration directory for the desktop pet. */
export function resolvePetDataDir(
  platform = process.platform,
  env: Record<string, string | undefined> = process.env,
  home = homedir(),
): string {
  if (env.DSH_CHAN_PET_DATA_DIR) return env.DSH_CHAN_PET_DATA_DIR
  if (platform === 'darwin') {
    return join(home, 'Library', 'Application Support', 'dsh-chan-wallpaper-context-pet')
  }
  if (platform === 'win32') {
    const appData = env.APPDATA || join(home, 'AppData', 'Roaming')
    return join(appData, 'dsh-chan-wallpaper-context-pet')
  }
  const xdg = env.XDG_CONFIG_HOME || join(home, '.config')
  return join(xdg, 'dsh-chan-wallpaper-context-pet')
}

function petDataDir(): string {
  const base = resolvePetDataDir()
  mkdirSync(base, { recursive: true })
  return base
}

/** Strip ELECTRON_RUN_AS_NODE so Electron launches in GUI mode even when spawned by an Electron host. */
export function sanitizeElectronEnv(
  baseEnv: Record<string, string | undefined>,
  extra: Record<string, string>,
): Record<string, string | undefined> {
  const copy: Record<string, string | undefined> = { ...baseEnv, ...extra }
  delete copy.ELECTRON_RUN_AS_NODE
  return copy
}

function isNonEmptyFile(filePath: string): boolean {
  try {
    const st = statSync(filePath)
    return st.isFile() && st.size > 0
  } catch {
    return false
  }
}

export function portableElectronBinaryPath(dataDir: string, platform = process.platform): string {
  const distDir = join(dataDir, 'electron-runtime', 'node_modules', 'electron', 'dist')
  if (platform === 'win32') return join(distDir, 'electron.exe')
  if (platform === 'darwin') return join(distDir, 'Electron.app', 'Contents', 'MacOS', 'Electron')
  return join(distDir, 'electron')
}

function directPortableBinaryPath(dataDir: string, platform = process.platform): string {
  const dir = join(dataDir, 'electron')
  if (platform === 'win32') return join(dir, 'electron.exe')
  if (platform === 'darwin') return join(dir, 'Electron.app', 'Contents', 'MacOS', 'Electron')
  return join(dir, 'electron')
}

function findElectronOnPath(platform = process.platform, env: Record<string, string | undefined> = process.env): string | null {
  const pathVar = env.PATH || env.Path || ''
  if (!pathVar) return null
  const names = platform === 'win32' ? ['electron.exe', 'electron.cmd'] : ['electron']
  for (const folder of pathVar.split(delimiter)) {
    if (!folder) continue
    for (const name of names) {
      const candidate = join(folder, name)
      if (isNonEmptyFile(candidate)) return candidate
    }
  }
  return null
}

function requiresWindowsCmdShell(command: string, platform: string): boolean {
  return platform === 'win32' && /\.(cmd|bat)$/i.test(command)
}

/**
 * Determine how to spawn the desktop pet across macOS, Windows, and Linux.
 * - macOS prefers the tiny bundled native AppKit `DSHChanPet.app`, falling back to Electron.
 * - Windows & Linux use `desktop-pet/electron-main.cjs` with bundled/portable/PATH Electron.
 */
export function resolvePetLaunchSpec(options: {
  appDir: string
  dataDir: string
  platform?: string
  env?: Record<string, string | undefined>
  parentPid?: number
  fileExists?: (path: string) => boolean
}): PetLaunchSpec | null {
  const platform = options.platform ?? process.platform
  const env = options.env ?? process.env
  const check = options.fileExists ?? isNonEmptyFile
  const baseExtra = {
    DSH_CHAN_PET_APP_DIR: options.appDir,
    DSH_CHAN_PET_PARENT_PID: String(options.parentPid ?? process.pid),
    DSH_CHAN_PET_DATA_DIR: options.dataDir,
  }

  if (platform === 'darwin') {
    const nativeMac = join(options.appDir, 'DSHChanPet.app', 'Contents', 'MacOS', 'dsh-chan-pet')
    if (check(nativeMac)) {
      return {
        kind: 'native-macos',
        command: nativeMac,
        args: [],
        env: { ...env, ...baseExtra },
      }
    }
  }

  const entryScript = join(options.appDir, 'electron-main.cjs')
  if (!check(entryScript)) return null

  const bundledExe = platform === 'win32'
    ? join(options.appDir, 'runtime', 'electron.exe')
    : platform === 'linux'
      ? join(options.appDir, 'runtime', 'electron')
      : join(options.appDir, 'runtime', 'Electron.app', 'Contents', 'MacOS', 'Electron')

  const candidates = [
    env.DSH_CHAN_PET_ELECTRON_PATH,
    bundledExe,
    portableElectronBinaryPath(options.dataDir, platform),
    directPortableBinaryPath(options.dataDir, platform),
    options.fileExists ? null : findElectronOnPath(platform, env),
  ]

  let electronBin: string | null = null
  for (const candidate of candidates) {
    if (candidate && check(candidate)) {
      electronBin = candidate
      break
    }
  }
  if (!electronBin) return null

  const args: string[] = []
  if (shouldForceXWayland(platform, env)) {
    args.push('--ozone-platform=x11')
  }
  args.push(entryScript)

  const spec: PetLaunchSpec = {
    kind: 'electron',
    command: electronBin,
    args,
    env: sanitizeElectronEnv(env, baseExtra),
  }
  if (requiresWindowsCmdShell(electronBin, platform)) {
    spec.useShell = true
  }
  return spec
}

/**
 * On Windows and Linux, if no local Electron runtime is installed yet, bootstrap
 * `electron@33` once into `<petDataDir>/electron-runtime` via the user's npm CLI.
 */
function ensurePortableElectron(dataDir: string, onReady: () => void): void {
  if (process.env.DSH_CHAN_PET_NO_DOWNLOAD === '1' || bootstrapInFlight) return
  if (process.platform !== 'win32' && process.platform !== 'linux') return
  const targetExe = portableElectronBinaryPath(dataDir, process.platform)
  if (isNonEmptyFile(targetExe)) {
    onReady()
    return
  }

  const runtimeRoot = join(dataDir, 'electron-runtime')
  mkdirSync(runtimeRoot, { recursive: true })
  const pkgFile = join(runtimeRoot, 'package.json')
  if (!existsSync(pkgFile)) {
    writeFileSync(pkgFile, '{"name":"dsh-chan-pet-runtime","private":true}\n')
  }

  bootstrapInFlight = true
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  let proc: ExitProcess
  try {
    proc = spawn(npmCmd, ['install', '--no-save', '--no-audit', '--no-fund', 'electron@33'], {
      cwd: runtimeRoot,
      stdio: 'ignore',
      windowsHide: true,
      shell: process.platform === 'win32',
    })
  } catch {
    bootstrapInFlight = false
    return
  }
  proc.on('error', () => { bootstrapInFlight = false })
  proc.on('exit', code => {
    bootstrapInFlight = false
    if (code === 0 && isNonEmptyFile(targetExe)) {
      if (process.platform === 'linux') {
        try { chmodSync(targetExe, 0o755) } catch {}
      }
      onReady()
    }
  })
}

function readJsonFile(file: string): Record<string, unknown> {
  try {
    const value = JSON.parse(readFileSync(file, 'utf8')) as unknown
    return value !== null && typeof value === 'object' ? value as Record<string, unknown> : {}
  } catch {
    return {}
  }
}

function readControl(): Record<string, unknown> {
  return readJsonFile(join(petDataDir(), 'control.json'))
}

function readNativeState(): Record<string, unknown> {
  return readJsonFile(join(petDataDir(), 'state.json'))
}

function writeControl(patch: Record<string, unknown>): Record<string, unknown> {
  const dir = petDataDir()
  const target = join(dir, 'control.json')
  const tmp = join(dir, `control.json.tmp.${process.pid}`)
  const next = { ...CONTROL_DEFAULTS, ...readControl(), ...patch, revision: Date.now() }
  try {
    writeFileSync(tmp, JSON.stringify(next))
    renameSync(tmp, target)
  } catch {
    writeFileSync(target, JSON.stringify(next))
  }
  return next
}

function nextCommandSeq(): number {
  const now = Date.now()
  commandSeqCounter = now > commandSeqCounter ? now : commandSeqCounter + 1
  return commandSeqCounter
}

function forwardToNativePort(pathWithQuery: string): void {
  try {
    if (typeof httpGet !== 'function') return
    const req = httpGet(`http://127.0.0.1:47831${pathWithQuery}`, res => { res.resume() })
    req.on('error', () => {})
  } catch {
  }
}

function composedPetState(): Record<string, unknown> {
  const ctrl = readControl()
  const native = readNativeState()
  const isRunning = child !== null || native.running === true
  const visible = isRunning ? (typeof ctrl.visible === 'boolean' ? ctrl.visible : (typeof native.visible === 'boolean' ? native.visible : true)) : false
  return {
    ...CONTROL_DEFAULTS,
    ...native,
    ...ctrl,
    visible,
    running: isRunning,
    bootstrapping: bootstrapInFlight,
    platform: process.platform,
    controlsMode: petControlsMode(),
  }
}

/** Push a live DSH session / context-pressure event to the desktop pet on macOS, Windows, or Linux. */
export function publishPetLiveEvent(event: PetLiveEvent): void {
  if (!hasGraphicalDisplay() || process.env.DSH_CHAN_PET_DISABLE === '1') return
  const flush = (payload: PetLiveEvent): void => {
    try {
      const current = readControl()
      if (current.workStatusEnabled === false || current.visible === false || current.running === false) return
      writeControl({ liveEvent: payload })
      lastEventWriteAt = Date.now()
    } catch {
      // Never disrupt host execution if the local pet state file is contended.
    }
  }
  const elapsed = Date.now() - lastEventWriteAt
  if (elapsed >= MIN_EVENT_WRITE_INTERVAL_MS || event.phase === 'success' || event.phase === 'error' || event.phase === 'waiting' || event.phase === 'context') {
    if (pendingEventTimer !== null) {
      clearTimeout(pendingEventTimer)
      pendingEventTimer = null
      queuedLiveEvent = null
    }
    flush(event)
    return
  }
  queuedLiveEvent = event
  if (pendingEventTimer === null) {
    pendingEventTimer = setTimeout(() => {
      pendingEventTimer = null
      const latest = queuedLiveEvent
      queuedLiveEvent = null
      if (latest) flush(latest)
    }, MIN_EVENT_WRITE_INTERVAL_MS - elapsed)
  }
}

export function clearPendingPetEvents(): void {
  if (pendingEventTimer !== null) {
    clearTimeout(pendingEventTimer)
    pendingEventTimer = null
  }
  queuedLiveEvent = null
}

/** Start at most one desktop pet process across macOS, Windows, and Linux. */
export function startDesktopPet(initiallyVisible = true): void {
  if (!hasGraphicalDisplay() || process.env.DSH_CHAN_PET_DISABLE === '1' || child) return
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const appDir = join(root, 'desktop-pet')
  const dataDir = petDataDir()
  if (!existsSync(join(dataDir, 'control.json'))) {
    writeControl({ ...CONTROL_DEFAULTS, visible: initiallyVisible })
  }

  const launch = (): void => {
    if (child) return
    const spec = resolvePetLaunchSpec({ appDir, dataDir })
    if (!spec) {
      ensurePortableElectron(dataDir, () => {
        if (!child) launch()
      })
      return
    }
    let proc: ExitProcess
    try {
      proc = spawn(spec.command, spec.args, {
        env: spec.env,
        detached: false,
        windowsHide: true,
        shell: Boolean(spec.useShell),
        stdio: 'ignore',
      }) as unknown as ExitProcess
    } catch {
      child = null
      return
    }
    child = proc
    proc.on('error', () => { if (child === proc) child = null })
    proc.on('exit', (code: unknown) => {
      if (child !== proc) return
      child = null
      // 42 means another healthy instance owns the single-instance lock; wait for handover.
      if (code === 42 && retries < 8) {
        retries += 1
        if (retryTimer) clearTimeout(retryTimer)
        retryTimer = setTimeout(() => { retryTimer = null; launch() }, 1200)
      }
    })
  }
  launchNative = launch
  launch()
}

function queryParams(rawUrl: string | undefined): URLSearchParams {
  if (!rawUrl) return new URLSearchParams()
  const qIndex = rawUrl.indexOf('?')
  return qIndex === -1 ? new URLSearchParams() : new URLSearchParams(rawUrl.slice(qIndex + 1))
}

function parseBool(raw: string | null): boolean | null {
  if (raw === 'true' || raw === '1') return true
  if (raw === 'false' || raw === '0') return false
  return null
}

/**
 * Authoritative Host-side Desktop Pet Control Server (`127.0.0.1:47832`).
 * Powers all built-in DSH Desktop Pet controls on Windows, Linux, and macOS.
 */
export function startPetControlServer(): void {
  if (!isSupportedPetPlatform() || controlServer) return
  controlServer = createServer((req, res) => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Private-Network': 'true',
      'Cache-Control': 'no-store',
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204, headers)
      res.end('')
      return
    }
    const rawUrl = req.url ?? '/'
    const path = rawUrl.split('?')[0] ?? '/'
    const params = queryParams(rawUrl)

    const ensureLaunchedAndVisible = () => {
      writeControl({ visible: true, running: true })
      startDesktopPet(true)
      if (!child && launchNative && !retryTimer) launchNative()
      forwardToNativePort('/show')
    }

    if (path === '/show') {
      ensureLaunchedAndVisible()
      res.writeHead(200, headers)
      res.end(JSON.stringify({ ok: true, state: composedPetState() }))
      return
    }
    if (path === '/hide') {
      writeControl({ visible: false })
      forwardToNativePort('/hide')
      res.writeHead(200, headers)
      res.end(JSON.stringify({ ok: true, state: composedPetState() }))
      return
    }
    if (path === '/toggle') {
      const cur = composedPetState()
      if (cur.visible === true) {
        writeControl({ visible: false })
        forwardToNativePort('/hide')
      } else {
        ensureLaunchedAndVisible()
      }
      res.writeHead(200, headers)
      res.end(JSON.stringify({ ok: true, state: composedPetState() }))
      return
    }
    if (path === '/quit') {
      writeControl({ visible: false, running: false })
      forwardToNativePort('/quit')
      if (child) {
        try { child.kill() } catch {}
        child = null
      }
      res.writeHead(200, headers)
      res.end(JSON.stringify({ ok: true, state: composedPetState() }))
      return
    }
    if (path === '/language') {
      const value = params.get('value') === 'en' ? 'en' : 'zh'
      writeControl({ language: value })
      forwardToNativePort(`/language?value=${value}`)
      res.writeHead(200, headers)
      res.end(JSON.stringify({ ok: true, state: composedPetState() }))
      return
    }
    if (path === '/scale') {
      const raw = Number(params.get('value'))
      if (Number.isFinite(raw)) {
        const clamped = Math.max(0.55, Math.min(2.0, raw))
        writeControl({ scale: clamped })
        forwardToNativePort(`/scale?value=${clamped}`)
      }
      res.writeHead(200, headers)
      res.end(JSON.stringify({ ok: true, state: composedPetState() }))
      return
    }
    if (path === '/expression') {
      const raw = (params.get('value') || 'auto').replace(/[^a-zA-Z0-9_-]/g, '') || 'auto'
      writeControl({ expression: raw })
      forwardToNativePort(`/expression?value=${raw}`)
      res.writeHead(200, headers)
      res.end(JSON.stringify({ ok: true, state: composedPetState() }))
      return
    }
    if (path === '/flags') {
      const patch: Record<string, unknown> = {}
      for (const key of ['topmost', 'workStatusEnabled', 'roamEnabled', 'soundEnabled'] as const) {
        const parsed = parseBool(params.get(key))
        if (parsed !== null) patch[key] = parsed
      }
      if (Object.keys(patch).length > 0) {
        writeControl(patch)
        forwardToNativePort(`/flags?${params.toString()}`)
      }
      res.writeHead(200, headers)
      res.end(JSON.stringify({ ok: true, state: composedPetState() }))
      return
    }
    if (path === '/action') {
      const act = (params.get('value') || '').replace(/[^a-zA-Z0-9:_-]/g, '')
      if (act) {
        ensureLaunchedAndVisible()
        writeControl({
          visible: true,
          running: true,
          command: { seq: nextCommandSeq(), type: 'action', value: act, ts: Date.now() },
        })
        forwardToNativePort(`/action?value=${act}`)
      }
      res.writeHead(200, headers)
      res.end(JSON.stringify({ ok: true, state: composedPetState() }))
      return
    }
    if (path === '/reset') {
      writeControl({
        command: { seq: nextCommandSeq(), type: 'reset', ts: Date.now() },
      })
      forwardToNativePort('/reset')
      res.writeHead(200, headers)
      res.end(JSON.stringify({ ok: true, state: composedPetState() }))
      return
    }
    res.writeHead(200, headers)
    res.end(JSON.stringify(composedPetState()))
  })
  controlServer.on('error', () => {})
  controlServer.listen(47832, '127.0.0.1', () => {})
}
