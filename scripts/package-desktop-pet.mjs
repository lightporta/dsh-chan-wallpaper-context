#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const PKG = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const VERSION = PKG.version
const ELECTRON_RANGE = process.env.ELECTRON_RANGE || 'electron@33'

function argValue(flag, fallback) {
  const idx = process.argv.indexOf(flag)
  return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback
}

const targetPlatform = argValue('--platform', process.platform)
const targetArch = argValue('--arch', targetPlatform === 'darwin' ? 'universal' : 'x64')
const outDir = resolve(ROOT, argValue('--out-dir', 'dist-release'))

// Windows & Linux editions embed all controls inside DeepSeek Harness (no standalone settings.html popup)
const PET_ELECTRON_FILES = [
  'index.html',
  'pet.css',
  'pet.js',
  'bridge.js',
  'electron-main.cjs',
  'electron-preload.cjs',
  'launch-windows.cmd',
  'launch-linux.sh',
  'assets',
]

function installLocalElectronDist(platform, arch) {
  const cacheRoot = join(ROOT, '.tmp', `electron-npm-${platform}-${arch}`)
  const electronPkgDir = join(cacheRoot, 'node_modules', 'electron')
  const distDir = join(electronPkgDir, 'dist')
  if (existsSync(distDir)) return distDir

  mkdirSync(cacheRoot, { recursive: true })
  writeFileSync(join(cacheRoot, 'package.json'), '{"name":"dsh-chan-pet-runtime","private":true}\n')
  const isWinHost = process.platform === 'win32'
  const npmCmd = isWinHost ? 'npm.cmd' : 'npm'
  const dlCache = join(ROOT, '.tmp', 'electron-dl-cache')
  const installEnv = {
    ...process.env,
    electron_config_cache: dlCache,
  }
  if (platform !== process.platform) installEnv.npm_config_platform = platform
  if (arch !== process.arch) installEnv.npm_config_arch = arch

  execFileSync(npmCmd, ['install', '--no-save', '--no-audit', '--no-fund', ELECTRON_RANGE], {
    cwd: cacheRoot,
    stdio: 'inherit',
    shell: isWinHost,
    env: installEnv,
  })

  if (!existsSync(distDir) && existsSync(join(electronPkgDir, 'install.js'))) {
    execFileSync(process.execPath, [join(electronPkgDir, 'install.js')], {
      cwd: electronPkgDir,
      stdio: 'inherit',
      env: {
        ...installEnv,
        npm_config_platform: platform,
        npm_config_arch: arch,
      },
    })
  }

  if (!existsSync(distDir)) {
    throw new Error(`Electron dist directory was not created at ${distDir}`)
  }
  return distDir
}

function createWindowsZip(stageRoot, innerName, innerDir, outZip) {
  if (process.platform !== 'win32') {
    execFileSync('zip', ['-rq', outZip, innerName], { cwd: stageRoot, stdio: 'inherit' })
    return
  }
  try {
    execFileSync('tar.exe', ['-a', '-cf', outZip, '-C', stageRoot, innerName], { stdio: 'inherit' })
    if (existsSync(outZip)) return
  } catch {
    // Fall back to PowerShell Compress-Archive if bsdtar is unavailable
  }
  execFileSync('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-Command',
    `Compress-Archive -Path '${innerDir.replace(/'/g, "''")}' -DestinationPath '${outZip.replace(/'/g, "''")}' -CompressionLevel Optimal`,
  ], { stdio: 'inherit' })
}

function buildPackage() {
  mkdirSync(outDir, { recursive: true })
  const stageRoot = join(ROOT, '.tmp', `stage-${targetPlatform}-${targetArch}`)
  rmSync(stageRoot, { recursive: true, force: true })
  mkdirSync(stageRoot, { recursive: true })

  if (targetPlatform === 'darwin') {
    const innerName = `dsh-chan-pet-${VERSION}-mac-${targetArch}`
    const innerDir = join(stageRoot, innerName)
    mkdirSync(innerDir, { recursive: true })

    if (process.platform === 'darwin') {
      execFileSync('bash', [join(ROOT, 'scripts', 'build-desktop-pet.sh'), targetArch], {
        cwd: ROOT,
        stdio: 'inherit',
        env: { ...process.env, DSH_CHAN_PET_ARCH: targetArch },
      })
    }
    cpSync(join(ROOT, 'desktop-pet', 'DSHChanPet.app'), join(innerDir, 'DSHChanPet.app'), { recursive: true })
    const macBin = join(innerDir, 'DSHChanPet.app', 'Contents', 'MacOS', 'dsh-chan-pet')
    if (!existsSync(macBin)) {
      throw new Error(`Missing prebuilt macOS binary at ${macBin}`)
    }
    chmodSync(macBin, 0o755)
    if (targetArch === 'universal') {
      const hdr = readFileSync(macBin).subarray(0, 64)
      const magic = hdr.readUInt32BE(0)
      const nfat = hdr.readUInt32BE(4)
      if (magic !== 0xcafebabe || nfat < 2) {
        throw new Error(`Expected universal Mach-O binary (0xcafebabe), got 0x${magic.toString(16)} (slices=${nfat})`)
      }
      const cpuTypes = new Set()
      for (let i = 0; i < nfat; i++) cpuTypes.add(hdr.readUInt32BE(8 + i * 20))
      if (!cpuTypes.has(0x01000007) || !cpuTypes.has(0x0100000c)) {
        throw new Error('Universal Mach-O binary is missing x86_64 or arm64 slice')
      }
    }
    for (const item of ['index.html', 'pet.css', 'pet.js', 'bridge.js', 'settings.html', 'settings.css', 'settings.js', 'assets']) {
      cpSync(join(ROOT, 'desktop-pet', item), join(innerDir, item), { recursive: true })
    }
    writeFileSync(join(innerDir, 'README.txt'),
      `蓝色大肥鱼 · DeepSeek-chan Desktop Pet (${VERSION} macOS ${targetArch})\n\n` +
      `First launch (unsigned open-source app):\n` +
      `  xattr -cr DSHChanPet.app\n` +
      `Then double-click DSHChanPet.app.\n` +
      `Supports macOS menu-bar icon, right-click menu, double-click Sleep/Wake, and built-in DSH Settings controls.\n`)

    const outZip = join(outDir, `dsh-chan-pet-mac-${targetArch}.zip`)
    rmSync(outZip, { force: true })
    if (process.platform === 'darwin') {
      execFileSync('ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', innerDir, outZip], { stdio: 'inherit' })
    } else {
      execFileSync('zip', ['-rqy', outZip, innerName], { cwd: stageRoot, stdio: 'inherit' })
    }
    console.log(`Packaged ${outZip}`)
    return
  }

  if (targetPlatform === 'win32') {
    const innerName = `dsh-chan-pet-${VERSION}-win-${targetArch}`
    const innerDir = join(stageRoot, innerName)
    const appSubdir = join(innerDir, 'app')
    const runtimeDir = join(appSubdir, 'runtime')
    mkdirSync(appSubdir, { recursive: true })

    for (const item of PET_ELECTRON_FILES) {
      cpSync(join(ROOT, 'desktop-pet', item), join(appSubdir, item), { recursive: true })
    }
    const electronDist = installLocalElectronDist('win32', targetArch)
    cpSync(electronDist, runtimeDir, { recursive: true })

    // Windowless VBScript launcher so double-clicking opens the transparent pet with zero console flash
    writeFileSync(join(innerDir, 'dsh-chan-pet.vbs'),
      `Set fso = CreateObject("Scripting.FileSystemObject")\r\n` +
      `Set sh = CreateObject("WScript.Shell")\r\n` +
      `base = fso.GetParentFolderName(WScript.ScriptFullName)\r\n` +
      `exe = base & "\\app\\runtime\\electron.exe"\r\n` +
      `entry = base & "\\app\\electron-main.cjs"\r\n` +
      `sh.Run Chr(34) & exe & Chr(34) & " " & Chr(34) & entry & Chr(34), 0, False\r\n`)
    writeFileSync(join(innerDir, 'dsh-chan-pet.cmd'),
      `@echo off\r\nstart "" "%~dp0app\\runtime\\electron.exe" "%~dp0app\\electron-main.cjs"\r\n`)
    writeFileSync(join(innerDir, 'README.txt'),
      `蓝色大肥鱼 · DeepSeek-chan Desktop Pet (${VERSION} Windows ${targetArch})\r\n\r\n` +
      `Double-click dsh-chan-pet.vbs (or dsh-chan-pet.cmd) to summon your desktop whale-maid.\r\n` +
      `Interaction design (Windows & Linux edition):\r\n` +
      `- Double-click the pet directly to Sleep / Wake (and drag to move her across your screen).\r\n` +
      `- All other controls (Feed Rice, Expressions, Scale, Language, Roaming, Work Linkage, and Quit) are built directly inside DeepSeek Harness Settings!\r\n`)

    const outZip = join(outDir, `dsh-chan-pet-win-${targetArch}.zip`)
    rmSync(outZip, { force: true })
    createWindowsZip(stageRoot, innerName, innerDir, outZip)
    console.log(`Packaged ${outZip}`)
    return
  }

  if (targetPlatform === 'linux') {
    const innerName = `dsh-chan-pet-${VERSION}-linux-${targetArch}`
    const innerDir = join(stageRoot, innerName)
    const runtimeDir = join(innerDir, 'runtime')
    mkdirSync(innerDir, { recursive: true })

    for (const item of PET_ELECTRON_FILES) {
      cpSync(join(ROOT, 'desktop-pet', item), join(innerDir, item), { recursive: true })
    }
    const electronDist = installLocalElectronDist('linux', targetArch)
    cpSync(electronDist, runtimeDir, { recursive: true })

    const shLauncher = join(innerDir, 'dsh-chan-pet.sh')
    cpSync(join(ROOT, 'desktop-pet', 'launch-linux.sh'), shLauncher)
    chmodSync(shLauncher, 0o755)
    chmodSync(join(innerDir, 'launch-linux.sh'), 0o755)
    if (existsSync(join(runtimeDir, 'electron'))) chmodSync(join(runtimeDir, 'electron'), 0o755)
    if (existsSync(join(runtimeDir, 'chrome-sandbox'))) chmodSync(join(runtimeDir, 'chrome-sandbox'), 0o755)

    writeFileSync(join(innerDir, 'README.txt'),
      `蓝色大肥鱼 · DeepSeek-chan Desktop Pet (${VERSION} Linux ${targetArch})\n\n` +
      `Run ./dsh-chan-pet.sh to summon your desktop whale-maid.\n` +
      `Interaction design (Windows & Linux edition):\n` +
      `- Double-click the pet directly to Sleep / Wake (and drag to move her across your screen).\n` +
      `- All other controls (Feed Rice, Expressions, Scale, Language, Roaming, Work Linkage, and Quit) are built directly inside DeepSeek Harness Settings!\n`)

    writeFileSync(join(innerDir, 'dsh-chan-pet.desktop'),
      `[Desktop Entry]\n` +
      `Type=Application\n` +
      `Name=DeepSeek-chan Desktop Pet (蓝色大肥鱼)\n` +
      `Comment=Transparent desktop whale-maid companion for DeepSeek Harness\n` +
      `Exec=./dsh-chan-pet.sh\n` +
      `Icon=./assets/front.png\n` +
      `Terminal=false\n` +
      `Categories=Utility;\n`)
    chmodSync(join(innerDir, 'dsh-chan-pet.desktop'), 0o755)

    const outTar = join(outDir, `dsh-chan-pet-linux-${targetArch}.tar.gz`)
    rmSync(outTar, { force: true })
    execFileSync('tar', ['-czf', outTar, '-C', stageRoot, innerName], { stdio: 'inherit' })
    console.log(`Packaged ${outTar}`)
    return
  }

  throw new Error(`Unsupported target platform: ${targetPlatform}`)
}

buildPackage()
