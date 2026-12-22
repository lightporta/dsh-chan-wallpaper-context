import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const PET_CONTROL_PORT = 47832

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
  const next = { visible: true, scale: 1, expression: 'auto', topmost: true, ...readControl(), ...patch, revision: Date.now() }
  writeFileSync(join(petDataDir(), 'control.json'), JSON.stringify(next))
  return next
}

export function startDesktopPet(initiallyVisible = true): (() => void) | null {
  if (process.platform !== 'darwin' || process.env.DSH_CHAN_PET_DISABLE === '1') return null
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const appDir = join(root, 'desktop-pet')
  const executable = join(appDir, 'DSHChanPet.app', 'Contents', 'MacOS', 'dsh-chan-pet')
  if (!existsSync(executable)) return null
  const dataDir = petDataDir()
  const previous = readControl()
  writeControl({
    visible: initiallyVisible,
    scale: typeof previous.scale === 'number' ? previous.scale : 1,
    expression: typeof previous.expression === 'string' ? previous.expression : 'auto',
    topmost: previous.topmost !== false,
  })
  let child: ReturnType<typeof spawn> | null
  try {
    child = spawn(executable, [], {
      env: {
        ...process.env,
        DSH_CHAN_PET_APP_DIR: appDir,
        DSH_CHAN_PET_PARENT_PID: String(process.pid),
        DSH_CHAN_PET_DATA_DIR: dataDir,
      },
      detached: false,
      stdio: 'ignore',
    })
  } catch {
    return null
  }
  child.on('error', () => { child = null })
  return () => {
    if (!child) return
    try { child.kill() } catch {}
    child = null
  }
}

export function startPetControlServer(): () => void {
  const server = createServer((req, res) => {
    const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' }
    const path = (req.url ?? '/').split('?')[0]
    if (path === '/show' || path === '/hide') {
      writeControl({ visible: path === '/show' })
      res.writeHead(200, headers)
      res.end('{"ok":true}')
      return
    }
    if (path === '/state') {
      res.writeHead(200, headers)
      res.end(JSON.stringify(readControl()))
      return
    }
    res.writeHead(404, headers)
    res.end('{"ok":false}')
  })
  server.on('error', () => {})
  server.listen(PET_CONTROL_PORT, '127.0.0.1', () => {})
  return () => server.close()
}
