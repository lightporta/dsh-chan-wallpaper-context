import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export function startDesktopPet(): (() => void) | null {
  if (process.platform !== 'darwin' || process.env.DSH_CHAN_PET_DISABLE === '1') return null
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const appDir = join(root, 'desktop-pet')
  const executable = join(appDir, 'DSHChanPet.app', 'Contents', 'MacOS', 'dsh-chan-pet')
  if (!existsSync(executable)) return null
  let child: ReturnType<typeof spawn> | null
  try {
    child = spawn(executable, [], {
      env: {
        ...process.env,
        DSH_CHAN_PET_APP_DIR: appDir,
        DSH_CHAN_PET_PARENT_PID: String(process.pid),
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
