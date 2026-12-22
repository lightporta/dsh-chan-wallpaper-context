import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

interface ExitProcess {
  on(event: string, callback: (...args: any[]) => void): void
  kill(signal?: string): boolean
}

let child: ExitProcess | null = null
let retryTimer: ReturnType<typeof setTimeout> | null = null
let retries = 0
let controlServer: ReturnType<typeof createServer> | null = null
let launchNative: (() => void) | null = null

function petDataDir(): string {
  const base = process.env.DSH_CHAN_PET_DATA_DIR
    ?? join(process.env.HOME ?? '', 'Library', 'Application Support', 'dsh-chan-wallpaper-context-pet')
  mkdirSync(base, { recursive: true })
  return base
}

function readControl(): Record<string, unknown> {
  try {
    const value = JSON.parse(readFileSync(join(petDataDir(), 'control.json'), 'utf8')) as unknown
    return value !== null && typeof value === 'object' ? value as Record<string, unknown> : {}
  } catch {
    return {}
  }
}

function writeControl(patch: Record<string, unknown>): Record<string, unknown> {
  const next = { visible: true, scale: 1, expression: 'auto', language: 'zh', topmost: true, ...readControl(), ...patch, revision: Date.now() }
  writeFileSync(join(petDataDir(), 'control.json'), JSON.stringify(next))
  return next
}

/** Start at most one native pet process. Config updates never spawn duplicates. */
export function startDesktopPet(initiallyVisible = true): void {
  if (process.platform !== 'darwin' || process.env.DSH_CHAN_PET_DISABLE === '1' || child) return
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const appDir = join(root, 'desktop-pet')
  const executable = join(appDir, 'DSHChanPet.app', 'Contents', 'MacOS', 'dsh-chan-pet')
  if (!existsSync(executable)) return
  const dataDir = petDataDir()
  if (!existsSync(join(dataDir, 'control.json'))) {
    writeControl({ visible: initiallyVisible, scale: 1, expression: 'auto', language: 'zh', topmost: true })
  }
  const launch = (): void => {
    if (child) return
    let proc: ExitProcess
    try {
      proc = spawn(executable, [], {
        env: {
          ...process.env,
          DSH_CHAN_PET_APP_DIR: appDir,
          DSH_CHAN_PET_PARENT_PID: String(process.pid),
          DSH_CHAN_PET_DATA_DIR: dataDir,
        },
        detached: false,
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
      // 42 means another healthy instance owns the single-instance lock; wait for a handover.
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

/** Host-side recovery endpoint: relaunch the native pet when a user re-enables it after quitting. */
export function startPetControlServer(): void {
  if (process.platform !== 'darwin' || controlServer) return
  controlServer = createServer((req, res) => {
    const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' }
    const path = (req.url ?? '/').split('?')[0]
    if (path === '/show') {
      writeControl({ visible: true, running: true })
      startDesktopPet(true)
      if (!child && launchNative && !retryTimer) launchNative()
      res.writeHead(200, headers)
      res.end('{"ok":true}')
      return
    }
    if (path === '/hide') {
      writeControl({ visible: false })
      res.writeHead(200, headers)
      res.end('{"ok":true}')
      return
    }
    if (path === '/quit') {
      writeControl({ visible: false, running: false })
      if (child) {
        try { child.kill() } catch {}
        child = null
      }
      res.writeHead(200, headers)
      res.end('{"ok":true}')
      return
    }
    if (path === '/language') {
      const value = new URL(req.url ?? '/', 'http://127.0.0.1').searchParams.get('value') === 'en' ? 'en' : 'zh'
      writeControl({ language: value })
      res.writeHead(200, headers)
      res.end('{"ok":true}')
      return
    }
    res.writeHead(200, headers)
    res.end(JSON.stringify(readControl()))
  })
  controlServer.on('error', () => {})
  controlServer.listen(47832, '127.0.0.1', () => {})
}
