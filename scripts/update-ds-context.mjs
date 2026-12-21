#!/usr/bin/env node
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const lockPath = join(root, 'upstream.lock.json')
const lock = JSON.parse(readFileSync(lockPath, 'utf8'))
const repo = lock.upstream.repository
const targetDir = join(root, 'packages', 'dsh-context')
const tmpRoot = join(root, '.tmp')
const patchPath = join(root, lock.patch)

function fail(message) {
  console.error(`\n[update:ds-context] ${message}`)
  process.exitCode = 1
}

function parseArgs(argv) {
  const options = { tag: 'latest', check: false, keep: false }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--check' || arg === '--dry-run') options.check = true
    else if (arg === '--keep') options.keep = true
    else if (arg === '--tag') options.tag = argv[++index]
    else if (arg.startsWith('--tag=')) options.tag = arg.slice(6)
    else if (arg === '--help') {
      console.log('Usage: npm run update:ds-context -- [--tag v0.99.0|latest] [--check] [--keep]')
      process.exit(0)
    } else throw new Error(`Unknown option: ${arg}`)
  }
  if (!options.tag) throw new Error('--tag needs a value')
  return options
}

function run(command, args, cwd = root, extra = {}) {
  return execFileSync(command, args, {
    cwd, stdio: 'inherit', env: { ...process.env, ...extra.env },
  })
}

function capture(command, args, cwd = root) {
  return execFileSync(command, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex')
}

function compareVersion(left, right) {
  const a = left.replace(/^v/, '').split(/[.-]/).map(value => Number.parseInt(value, 10) || 0)
  const b = right.replace(/^v/, '').split(/[.-]/).map(value => Number.parseInt(value, 10) || 0)
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    if ((a[index] ?? 0) !== (b[index] ?? 0)) return (a[index] ?? 0) - (b[index] ?? 0)
  }
  return 0
}

function latestStableTag() {
  const output = capture('git', ['-c', 'http.version=HTTP/1.1', 'ls-remote', '--tags', '--refs', repo, 'refs/tags/v*'])
  const tags = output.split('\n').filter(Boolean)
    .map(line => line.split('\t')[1]?.replace('refs/tags/', ''))
    .filter(tag => tag && /^v\d+\.\d+\.\d+$/.test(tag))
  if (tags.length === 0) throw new Error('No stable vX.Y.Z release tags found upstream')
  return tags.sort(compareVersion).at(-1)
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  let completed = false
  if (!existsSync(patchPath)) throw new Error(`Missing integration patch: ${lock.patch}`)
  if (lock.patchSha256 && sha256(patchPath) !== lock.patchSha256) {
    throw new Error('Integration patch differs from upstream.lock.json; update the lock intentionally before updating')
  }
  const tag = options.tag === 'latest' ? latestStableTag() : options.tag
  const candidateRoot = join(tmpRoot, `update-ds-context-${Date.now()}`)
  const candidate = join(candidateRoot, 'candidate')
  mkdirSync(tmpRoot, { recursive: true })
  console.log(`[update:ds-context] fetching ${repo} @ ${tag}`)
  try {
    let cloned = false
    for (let attempt = 1; attempt <= 2 && !cloned; attempt += 1) {
      try {
        run('git', ['-c', 'http.version=HTTP/1.1', 'clone', '--depth', '1', '--branch', tag, repo, candidate])
        cloned = true
      } catch (error) {
        rmSync(candidate, { recursive: true, force: true })
        if (attempt === 2) throw error
        console.warn('[update:ds-context] clone failed; retrying over HTTP/1.1')
      }
    }
    const commit = capture('git', ['rev-parse', 'HEAD'], candidate)
    console.log(`[update:ds-context] upstream commit ${commit}`)
    console.log('[update:ds-context] applying DeepSeek-chan integration patch')
    try {
      run('git', ['apply', '--binary', '--3way', patchPath], candidate)
    } catch {
      throw new Error(`Patch conflict. The installed plugin was NOT changed. Inspect/merge ${candidate}, then update patches/dsh-context/deepseek-chan.patch`)
    }
    const manifestPath = join(candidate, 'package.json')
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    const baseVersion = manifest.version
    if (typeof baseVersion !== 'string') throw new Error('Upstream manifest has no version')
    manifest.name = lock.vendoredPackage
    manifest.version = `${baseVersion}-${lock.suffix}`
    manifest.description = `dsh-context v${baseVersion} vendored inside dsh-chan-wallpaper-context, with DeepSeek-chan skin integration. Upstream by bowenliang123; Apache-2.0.`
    manifest.files = [...new Set([...(manifest.files ?? []), 'NOTICE-dsh-deepseek-chan.md'])]
    manifest.deepseekChan = { upstream: repo.replace(/\.git$/, ''), upstreamTag: tag, upstreamCommit: commit, modified: true }
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
    const noticePath = join(candidate, 'NOTICE-dsh-deepseek-chan.md')
    if (existsSync(noticePath)) {
      let notice = readFileSync(noticePath, 'utf8')
      notice = notice.replace(/This package is a modified vendored copy of `dsh-context` v[^\n]+/, `This package is a modified vendored copy of \`dsh-context\` ${tag} (upstream commit \`${commit}\`) by bowenliang123:`)
      notice = notice.replace(/\(upstream commit `[0-9a-f]+`\)/, `(upstream commit \`${commit}\`)`)
      writeFileSync(noticePath, notice)
    }
    console.log('[update:ds-context] installing upstream build dependencies (offline cache preferred)')
    run('corepack', ['pnpm', 'install', '--frozen-lockfile', '--ignore-scripts', '--prefer-offline'], candidate)
    console.log('[update:ds-context] building candidate')
    run('corepack', ['pnpm', 'run', 'build'], candidate, { env: { CI: '1' } })
    const hostOut = join(candidate, 'lib', 'index.js')
    const clientOut = join(candidate, 'lib', 'client.js')
    for (const file of [hostOut, clientOut]) {
      if (!existsSync(file)) throw new Error(`Build did not emit ${file}`)
      run(process.execPath, ['--check', file], candidate)
    }
    const clientText = readFileSync(clientOut, 'utf8')
    const hostText = readFileSync(hostOut, 'utf8')
    if (!clientText.includes(lock.vendoredPackage) || !clientText.includes('ds-context')) {
      throw new Error('Built client does not carry the nested plugin identity and /ds-context alias')
    }
    if (!hostText.includes(lock.vendoredPackage)) throw new Error('Built host does not resolve the nested package identity')
    const skinDebug = readFileSync(join(candidate, 'src', 'client', 'styles', 'deepseek-chan.css'), 'utf8')
    if (!skinDebug.includes('.lc-card') || !clientText.includes('deepseek-chan.css')) throw new Error('DeepSeek-chan skin was not bundled')
    const report = {
      tag, commit, version: manifest.version,
      hostBytes: readFileSync(hostOut).length, clientBytes: readFileSync(clientOut).length,
      patchSha256: sha256(patchPath),
    }
    console.log(`[update:ds-context] candidate verified: ${JSON.stringify(report)}`)
    if (options.check) {
      console.log(`[update:ds-context] check-only succeeded; installed plugin untouched. Candidate: ${candidate}`)
      completed = true
      if (!options.keep) rmSync(candidateRoot, { recursive: true, force: true })
      return
    }
    const backupRoot = join(tmpRoot, `ds-context-backup-${Date.now()}`)
    mkdirSync(backupRoot, { recursive: true })
    const backup = join(backupRoot, 'dsh-context')
    renameSync(targetDir, backup)
    renameSync(candidate, targetDir)
    rmSync(join(targetDir, '.git'), { recursive: true, force: true })
    let rootValidated = false
    try {
      console.log('[update:ds-context] running parent plugin validation')
      run('corepack', ['pnpm', 'install', '--ignore-scripts', '--force', '--prefer-offline'])
      run('npm', ['run', 'typecheck'])
      run('npm', ['test'])
      run('npm', ['run', 'build'])
      rootValidated = true
    } catch {
      rmSync(targetDir, { recursive: true, force: true })
      renameSync(backup, targetDir)
      throw new Error('Parent validation failed; rolled back to previous nested package')
    } finally {
      if (rootValidated) {
        rmSync(backupRoot, { recursive: true, force: true })
        rmSync(candidateRoot, { recursive: true, force: true })
      } else {
        rmSync(candidateRoot, { recursive: true, force: true })
      }
    }
    const nextLock = {
      ...lock,
      upstream: { ...lock.upstream, tag, commit, version: baseVersion },
      vendoredVersion: manifest.version,
      patchSha256: sha256(patchPath),
      built: {
        hostSha256: sha256(join(targetDir, 'lib', 'index.js')),
        clientSha256: sha256(join(targetDir, 'lib', 'client.js')),
      },
      syncedAt: new Date().toISOString(),
    }
    writeFileSync(lockPath, `${JSON.stringify(nextLock, null, 2)}\n`)
    completed = true
    console.log(`[update:ds-context] installed ${manifest.name}@${manifest.version}; restart/re-enable dsh-chan-wallpaper-context if DSH does not reload automatically`)
  } catch (error) {
    console.error(`[update:ds-context] preserved candidate workspace for diagnosis: ${candidateRoot}`)
    throw error
  } finally {
    if (completed && !options.keep && existsSync(candidateRoot)) rmSync(candidateRoot, { recursive: true, force: true })
  }
}

main().catch(fail)
