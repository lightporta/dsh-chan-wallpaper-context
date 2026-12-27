'use strict'

let electron
try {
  electron = require('electron')
} catch (err) {
  process.stderr.write(
    '[dsh-chan-pet] Failed to load Electron APIs (ensure ELECTRON_RUN_AS_NODE is unset): '
    + String(err && err.message ? err.message : err) + '\n'
  )
  process.exit(3)
}

const { app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage } = electron
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')

if (typeof app === 'string' || !app) {
  process.stderr.write('[dsh-chan-pet] Electron ran in Node mode instead of GUI mode.\n')
  process.exit(3)
}

// On Windows and Linux, all controls (except double-click on the pet and dragging position)
// are built directly inside DeepSeek Harness (DSH) rather than external tray/popup menus.
const IS_DSH_ONLY_CONTROLS = process.platform !== 'darwin'

// Guard against EPIPE crashes if parent DSH host exits while stdout/stderr pipes close
for (const stream of [process.stdout, process.stderr]) {
  if (stream && typeof stream.on === 'function') {
    stream.on('error', () => {})
  }
}

function defaultDataDir() {
  if (process.env.DSH_CHAN_PET_DATA_DIR) return process.env.DSH_CHAN_PET_DATA_DIR
  const home = os.homedir()
  if (process.platform === 'darwin') {
    return path.join(home, 'Library', 'Application Support', 'dsh-chan-wallpaper-context-pet')
  }
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming')
    return path.join(appData, 'dsh-chan-wallpaper-context-pet')
  }
  const xdg = process.env.XDG_CONFIG_HOME || path.join(home, '.config')
  return path.join(xdg, 'dsh-chan-wallpaper-context-pet')
}

const APP_DIR = process.env.DSH_CHAN_PET_APP_DIR || __dirname
const DATA_DIR = defaultDataDir()
fs.mkdirSync(DATA_DIR, { recursive: true })

app.setName('dsh-chan-pet')
app.setPath('userData', path.join(DATA_DIR, 'chromium-profile'))
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')

if (process.platform === 'win32') {
  app.setAppUserModelId('com.lightporta.dsh-chan-pet')
  // Disable DWM hardware-GL composition on layered transparent windows to prevent black drag borders
  app.disableHardwareAcceleration()
} else if (process.platform === 'linux') {
  if (process.env.WAYLAND_DISPLAY && process.env.DISPLAY) {
    app.commandLine.appendSwitch('ozone-platform', 'x11')
  }
  app.commandLine.appendSwitch('enable-transparent-visuals')
  app.disableHardwareAcceleration()
}

// Single-instance lock: exit code 42 signals handover wait to host controller (matching macOS main.m)
if (!app.requestSingleInstanceLock()) {
  process.exit(42)
}

if (process.platform === 'darwin' && app.dock) {
  app.dock.hide()
}

const BASE_W = 360
const BASE_H = 430

let petWin = null
let settingsWin = null
let tray = null
let controlServer = null

let scale = 1.0
let expressionName = 'auto'
let languageName = 'zh'
let topmostEnabled = true
let workStatusEnabled = true
let roamEnabled = true
let soundEnabled = true
let lastLiveEventSeq = 0
let lastCommandSeq = 0

let dragTimer = null
let resizeTimer = null
let physicsTimer = null
let roamTimer = null
let settingsDragTimer = null

let dragStartMouse = { x: 0, y: 0 }
let dragStartOrigin = { x: 0, y: 0 }
let prevDragMouse = { x: 0, y: 0 }
let prevDragTime = 0
let lastMoveTime = 0
let dragMoved = false
let lastDx = 0
let velX = 0
let velY = 0
let lastPhysicsTime = 0
let lastImpactTime = 0

let roamStartX = 0
let roamTargetX = 0
let roamStartTime = 0
let roamDurationSec = 1.5
let roamHitEdge = false

let resizeStartMouse = { x: 0, y: 0 }
let resizeStartScale = 1.0

let settingsDragMouse = { x: 0, y: 0 }
let settingsDragOrigin = { x: 0, y: 0 }

function controlPath() {
  return path.join(DATA_DIR, 'control.json')
}
function statePath() {
  return path.join(DATA_DIR, 'state.json')
}
function positionPath() {
  return path.join(DATA_DIR, 'window-position.json')
}

function readJsonSafe(file) {
  try {
    if (!fs.existsSync(file)) return null
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

function writeJsonAtomic(file, obj) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    const tmp = `${file}.tmp.${process.pid}`
    fs.writeFileSync(tmp, JSON.stringify(obj))
    fs.renameSync(tmp, file)
  } catch {
    try { fs.writeFileSync(file, JSON.stringify(obj)) } catch {}
  }
}

function clampedScale(val) {
  return Math.max(0.55, Math.min(2.0, Number(val) || 1.0))
}

function currentWorkArea() {
  if (petWin && !petWin.isDestroyed()) {
    const bounds = petWin.getBounds()
    const disp = screen.getDisplayMatching(bounds)
    if (disp && disp.workArea) return disp.workArea
  }
  return screen.getPrimaryDisplay().workArea
}

function defaultBounds() {
  const area = screen.getPrimaryDisplay().workArea
  const w = Math.round(BASE_W * scale)
  const h = Math.round(BASE_H * scale)
  return {
    x: Math.round(area.x + area.width - w - 18),
    y: Math.round(area.y + area.height - h - 8),
    width: w,
    height: h,
  }
}

function currentStateObject(running) {
  const vis = Boolean(petWin && !petWin.isDestroyed() && petWin.isVisible())
  return {
    visible: vis,
    running: Boolean(running),
    scale,
    expression: expressionName || 'auto',
    language: languageName || 'zh',
    topmost: topmostEnabled,
    workStatusEnabled,
    roamEnabled,
    soundEnabled,
    platform: process.platform,
    controlsMode: IS_DSH_ONLY_CONTROLS ? 'dsh-only' : 'native',
  }
}

function writeControlState() {
  const existing = readJsonSafe(controlPath()) || {}
  const next = {
    ...existing,
    visible: Boolean(petWin && !petWin.isDestroyed() && petWin.isVisible()),
    scale,
    topmost: topmostEnabled,
    expression: expressionName || 'auto',
    language: languageName || 'zh',
    workStatusEnabled,
    roamEnabled,
    soundEnabled,
    revision: Date.now(),
  }
  writeJsonAtomic(controlPath(), next)
}

function writeNativeState(running = true) {
  writeJsonAtomic(statePath(), currentStateObject(running))
}

function evalPetJs(code) {
  if (!petWin || petWin.isDestroyed()) return
  petWin.webContents.executeJavaScript(code).catch(() => {})
}

function evalSettingsJs(code) {
  if (!settingsWin || settingsWin.isDestroyed()) return
  settingsWin.webContents.executeJavaScript(code).catch(() => {})
}

function pushFlagsToPetWeb() {
  const payload = JSON.stringify({
    workStatusEnabled,
    roamEnabled,
    soundEnabled,
    language: languageName || 'zh',
  })
  evalPetJs(`window.__chanPetFlags && window.__chanPetFlags(${payload})`)
}

function pushSettingsState() {
  if (IS_DSH_ONLY_CONTROLS) return
  if (!settingsWin || settingsWin.isDestroyed() || !petWin || petWin.isDestroyed()) return
  const payload = JSON.stringify({
    visible: petWin.isVisible(),
    scale: scale * 100,
    expression: expressionName || 'auto',
    language: languageName || 'zh',
    topmost: topmostEnabled,
    workStatusEnabled,
    roamEnabled,
    soundEnabled,
  })
  evalSettingsJs(`window.__petSettingsState && window.__petSettingsState(${payload})`)
}

function applyTopmost() {
  if (!petWin || petWin.isDestroyed()) return
  if (topmostEnabled) {
    petWin.setAlwaysOnTop(true, process.platform === 'win32' ? 'screen-saver' : 'status')
  } else {
    petWin.setAlwaysOnTop(false)
  }
}

function cancelMotionTimers() {
  if (physicsTimer) { clearInterval(physicsTimer); physicsTimer = null }
  if (roamTimer) { clearInterval(roamTimer); roamTimer = null }
}

function savePosition() {
  if (!petWin || petWin.isDestroyed()) return
  const b = petWin.getBounds()
  writeJsonAtomic(positionPath(), { x: b.x, y: b.y, scale })
}

function applyScale(nextScale) {
  if (!petWin || petWin.isDestroyed()) return
  cancelMotionTimers()
  const area = currentWorkArea()
  let s = clampedScale(nextScale)
  s = Math.min(s, area.height / BASE_H)
  const old = petWin.getBounds()
  const width = Math.round(BASE_W * s)
  const height = Math.round(BASE_H * s)
  // Keep bottom center anchored while scaling (top-down coordinates)
  let x = Math.round(old.x + (old.width - width) / 2)
  let y = Math.round(old.y + (old.height - height))
  if (x + width > area.x + area.width) x = area.x + area.width - width
  if (x < area.x) x = area.x
  if (y + height > area.y + area.height) y = area.y + area.height - height
  if (y < area.y) y = area.y
  scale = s
  petWin.setBounds({ x, y, width, height })
}

function resetPosition() {
  if (!petWin || petWin.isDestroyed()) return
  cancelMotionTimers()
  const def = defaultBounds()
  petWin.setBounds(def)
  savePosition()
}

function runCommand(cmd) {
  const safe = String(cmd || '').replace(/[^a-zA-Z0-9:_-]/g, '')
  if (!safe) return
  evalPetJs(`window.__chanPetCommand && window.__chanPetCommand('${safe}')`)
}

function applyExpressionCommand(name) {
  expressionName = String(name || 'auto').replace(/[^a-zA-Z0-9_-]/g, '') || 'auto'
  evalPetJs(`window.__chanPetExpression && window.__chanPetExpression('${expressionName}')`)
}

function applyLanguageCommand(lang) {
  languageName = lang === 'en' ? 'en' : 'zh'
  evalPetJs(`window.__chanPetLanguage && window.__chanPetLanguage('${languageName}')`)
}

function showPet() {
  if (!petWin || petWin.isDestroyed()) return
  petWin.showInactive ? petWin.showInactive() : petWin.show()
  applyTopmost()
  writeControlState()
  writeNativeState(true)
  pushSettingsState()
}

function hidePet() {
  if (!petWin || petWin.isDestroyed()) return
  cancelMotionTimers()
  petWin.hide()
  writeControlState()
  writeNativeState(true)
  pushSettingsState()
}

function quitPet() {
  cancelMotionTimers()
  const existing = readJsonSafe(controlPath()) || {}
  writeJsonAtomic(controlPath(), { ...existing, visible: false, running: false, revision: Date.now() })
  writeJsonAtomic(statePath(), { ...currentStateObject(false), visible: false })
  if (tray) {
    try { tray.destroy() } catch {}
    tray = null
  }
  if (controlServer) {
    try { controlServer.close() } catch {}
    controlServer = null
  }
  app.exit(0)
}

function forwardLiveEventIfFresh(liveEvent) {
  if (!liveEvent || typeof liveEvent !== 'object') return
  const seq = Number(liveEvent.seq)
  if (!Number.isFinite(seq) || seq <= lastLiveEventSeq) return
  lastLiveEventSeq = seq
  if (!workStatusEnabled) return
  const ts = Number(liveEvent.ts)
  if (Number.isFinite(ts) && Math.abs(Date.now() - ts) > 20000) return
  const json = JSON.stringify(liveEvent)
  evalPetJs(`window.__chanPetLiveEvent && window.__chanPetLiveEvent(${json})`)
}

function forwardControlCommandIfFresh(cmdObj) {
  if (!cmdObj || typeof cmdObj !== 'object') return
  const seq = Number(cmdObj.seq)
  if (!Number.isFinite(seq) || seq <= lastCommandSeq) return
  lastCommandSeq = seq
  const ts = Number(cmdObj.ts)
  if (Number.isFinite(ts) && Math.abs(Date.now() - ts) > 15000) return
  if (cmdObj.type === 'reset') {
    resetPosition()
  } else if (cmdObj.type === 'action' && typeof cmdObj.value === 'string') {
    runCommand(cmdObj.value)
  }
}

function pollControlFile() {
  if (!petWin || petWin.isDestroyed()) return
  const dict = readJsonSafe(controlPath())
  if (!dict) { writeNativeState(true); return }

  if (typeof dict.visible === 'boolean') {
    if (dict.visible && !petWin.isVisible()) {
      petWin.showInactive ? petWin.showInactive() : petWin.show()
      applyTopmost()
    } else if (!dict.visible && petWin.isVisible()) {
      cancelMotionTimers()
      petWin.hide()
    }
  }
  if (typeof dict.scale === 'number' && dict.scale >= 0.55 && dict.scale <= 2.0 && Math.abs(dict.scale - scale) > 0.004) {
    applyScale(dict.scale)
    savePosition()
  }
  if (typeof dict.topmost === 'boolean' && dict.topmost !== topmostEnabled) {
    topmostEnabled = dict.topmost
    applyTopmost()
  }

  let flagsChanged = false
  if (typeof dict.workStatusEnabled === 'boolean' && dict.workStatusEnabled !== workStatusEnabled) {
    workStatusEnabled = dict.workStatusEnabled
    flagsChanged = true
  }
  if (typeof dict.roamEnabled === 'boolean' && dict.roamEnabled !== roamEnabled) {
    roamEnabled = dict.roamEnabled
    if (!roamEnabled) cancelMotionTimers()
    flagsChanged = true
  }
  if (typeof dict.soundEnabled === 'boolean' && dict.soundEnabled !== soundEnabled) {
    soundEnabled = dict.soundEnabled
    flagsChanged = true
  }
  if (typeof dict.expression === 'string' && dict.expression && dict.expression !== expressionName) {
    applyExpressionCommand(dict.expression)
    flagsChanged = true
  }
  if (typeof dict.language === 'string' && dict.language) {
    const safeLang = dict.language === 'en' ? 'en' : 'zh'
    if (safeLang !== languageName) {
      applyLanguageCommand(safeLang)
      flagsChanged = true
    }
  }
  if (flagsChanged) {
    pushFlagsToPetWeb()
    pushSettingsState()
  }
  if (dict.command && typeof dict.command === 'object') {
    forwardControlCommandIfFresh(dict.command)
  }
  if (dict.liveEvent && typeof dict.liveEvent === 'object') {
    forwardLiveEventIfFresh(dict.liveEvent)
  }
  writeNativeState(true)
}

function notifyImpact(side, speed) {
  const now = performance.now() / 1000
  if (now - lastImpactTime < 0.35) return
  lastImpactTime = now
  evalPetJs(`window.__chanPetImpact && window.__chanPetImpact({side:'${side}',speed:${Math.round(speed)}})`)
}

function startThrowPhysicsIfFlicked() {
  const now = performance.now() / 1000
  if (now - lastMoveTime > 0.095) {
    savePosition()
    return
  }
  const speed = Math.hypot(velX, velY)
  if (speed < 340) {
    savePosition()
    return
  }
  const maxSpeed = 2600
  if (speed > maxSpeed) {
    const r = maxSpeed / speed
    velX *= r
    velY *= r
  }
  lastPhysicsTime = now
  if (physicsTimer) clearInterval(physicsTimer)
  physicsTimer = setInterval(() => {
    if (!petWin || petWin.isDestroyed()) { cancelMotionTimers(); return }
    const tNow = performance.now() / 1000
    const dt = Math.min(0.04, Math.max(0.001, tNow - lastPhysicsTime))
    lastPhysicsTime = tNow

    const area = currentWorkArea()
    const b = petWin.getBounds()
    const minX = area.x
    const maxX = area.x + area.width - b.width
    const minY = area.y
    const maxY = area.y + area.height - b.height

    // Top-down screen coordinates: positive velY accelerates downward toward taskbar floor
    velY += 1480 * dt
    velX *= Math.pow(0.88, dt * 60 * 0.04)

    let nx = b.x + velX * dt
    let ny = b.y + velY * dt
    const restitution = 0.66

    if (nx < minX) {
      nx = minX
      const hit = Math.abs(velX)
      velX = hit * restitution
      if (hit > 360) notifyImpact('left', hit)
    } else if (nx > maxX) {
      nx = maxX
      const hit = Math.abs(velX)
      velX = -hit * restitution
      if (hit > 360) notifyImpact('right', hit)
    }

    if (ny < minY) {
      ny = minY
      const hit = Math.abs(velY)
      velY = hit * restitution
      if (hit > 380) notifyImpact('top', hit)
    } else if (ny >= maxY) {
      ny = maxY
      const hit = Math.abs(velY)
      if (hit > 210) {
        velY = -hit * (restitution * 0.78)
        if (hit > 460) notifyImpact('bottom', hit)
      } else {
        velY = 0
      }
      velX *= Math.max(0, 1 - 4.2 * dt)
    }

    petWin.setPosition(Math.round(nx), Math.round(ny))

    const onFloor = Math.abs(ny - maxY) < 1.5
    if (onFloor && Math.abs(velY) < 22 && Math.abs(velX) < 26) {
      clearInterval(physicsTimer)
      physicsTimer = null
      savePosition()
    }
  }, 16)
}

function startRoamByDx(dx, durationMs) {
  if (!petWin || petWin.isDestroyed() || !roamEnabled || dragTimer || physicsTimer) return
  if (roamTimer) { clearInterval(roamTimer); roamTimer = null }
  const area = currentWorkArea()
  const b = petWin.getBounds()
  const minX = area.x + 8
  const maxX = Math.max(minX, area.x + area.width - b.width - 8)
  const rawTarget = b.x + dx
  const clamped = Math.max(minX, Math.min(maxX, rawTarget))
  roamHitEdge = Math.abs(clamped - rawTarget) > 4
  if (Math.abs(clamped - b.x) < 14) {
    evalPetJs('window.__chanPetRoamDone && window.__chanPetRoamDone({moved:false,hitEdge:true})')
    return
  }
  roamStartX = b.x
  roamTargetX = clamped
  roamStartTime = performance.now() / 1000
  roamDurationSec = Math.max(0.45, Math.min(4.5, (Number(durationMs) || 1800) / 1000))
  roamTimer = setInterval(() => {
    if (!petWin || petWin.isDestroyed()) { cancelMotionTimers(); return }
    const elapsed = performance.now() / 1000 - roamStartTime
    const t = Math.min(1, Math.max(0, elapsed / roamDurationSec))
    const eased = 0.5 - 0.5 * Math.cos(t * Math.PI)
    const x = Math.round(roamStartX + (roamTargetX - roamStartX) * eased)
    const cur = petWin.getBounds()
    petWin.setPosition(x, cur.y)
    if (t >= 1) {
      clearInterval(roamTimer)
      roamTimer = null
      savePosition()
      evalPetJs(`window.__chanPetRoamDone && window.__chanPetRoamDone({moved:true,hitEdge:${roamHitEdge ? 'true' : 'false'}})` )
    }
  }, 16)
}

function buildContextMenu() {
  return Menu.buildFromTemplate([
    { label: '设置… / Settings…', click: () => showSettings() },
    { label: '摸摸大肥鱼 / Pat', click: () => runCommand('pat') },
    { label: '喂一碗白饭 / Feed rice', click: () => runCommand('feed') },
    { label: '来句碎碎念 / Chatter', click: () => runCommand('whisper') },
    { label: '换一面 / Turn around', click: () => runCommand('turn') },
    { label: '工作模式 / Work mode', click: () => runCommand('work') },
    { label: '睡觉 · 叫醒 / Sleep · Wake', click: () => runCommand('sleep') },
    { type: 'separator' },
    {
      label: '会话联动 / Follow DSH work',
      type: 'checkbox',
      checked: workStatusEnabled,
      click: () => { workStatusEnabled = !workStatusEnabled; writeControlState(); pushFlagsToPetWeb(); pushSettingsState() },
    },
    {
      label: '桌面溜达 / Desktop roam',
      type: 'checkbox',
      checked: roamEnabled,
      click: () => { roamEnabled = !roamEnabled; if (!roamEnabled) cancelMotionTimers(); writeControlState(); pushFlagsToPetWeb(); pushSettingsState() },
    },
    {
      label: '互动音效 / Click sound',
      type: 'checkbox',
      checked: soundEnabled,
      click: () => { soundEnabled = !soundEnabled; writeControlState(); pushFlagsToPetWeb(); pushSettingsState() },
    },
    {
      label: '大小 / Size',
      submenu: [
        ['小 70% / Small', 0.70],
        ['标准 100% / Medium', 1.00],
        ['大 135% / Large', 1.35],
        ['特大 170% / Extra large', 1.70],
      ].map(([label, preset]) => ({
        label,
        type: 'checkbox',
        checked: Math.abs(scale - preset) < 0.035,
        click: () => { applyScale(preset); savePosition(); writeControlState(); pushSettingsState() },
      })),
    },
    { type: 'separator' },
    { label: '回到右下角 / Reset position', click: () => resetPosition() },
    { label: '隐藏 / Hide', click: () => hidePet() },
    { label: '退出桌面宠物 / Quit', click: () => quitPet() },
  ])
}

function showSettings() {
  // Windows & Linux controls live exclusively inside DeepSeek Harness UI
  if (IS_DSH_ONLY_CONTROLS) return
  if (!settingsWin || settingsWin.isDestroyed()) {
    settingsWin = new BrowserWindow({
      width: 420,
      height: 640,
      frame: false,
      transparent: true,
      resizable: false,
      maximizable: false,
      fullscreenable: false,
      hasShadow: true,
      alwaysOnTop: true,
      backgroundColor: '#00000000',
      webPreferences: {
        preload: path.join(APP_DIR, 'electron-preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
      },
    })
    settingsWin.loadFile(path.join(APP_DIR, 'settings.html'))
    settingsWin.webContents.on('did-finish-load', () => {
      pushSettingsState()
    })
    settingsWin.on('closed', () => { settingsWin = null })
  }
  settingsWin.show()
  settingsWin.focus()
  pushSettingsState()
}

function setupTray() {
  // Windows & Linux have no external system tray menu; all controls live inside DSH
  if (IS_DSH_ONLY_CONTROLS) return
  try {
    let iconPath = path.join(APP_DIR, 'assets', 'front.png')
    const logoPath = path.join(APP_DIR, 'assets', 'deepseek-logo.png')
    if (process.platform === 'darwin' && fs.existsSync(logoPath)) iconPath = logoPath
    let img = nativeImage.createFromPath(iconPath)
    if (!img.isEmpty()) {
      img = img.resize({ width: 18, height: 18 })
      if (process.platform === 'darwin') img.setTemplateImage(true)
    }
    tray = new Tray(img)
    tray.setToolTip('蓝色大肥鱼 · DeepSeek-chan')
    const menu = Menu.buildFromTemplate([
      { label: '显示大肥鱼 · Show', click: () => showPet() },
      { label: '隐藏大肥鱼 · Hide', click: () => hidePet() },
      { label: '喂一碗白饭 · Feed Rice', click: () => runCommand('feed') },
      { label: '设置… · Settings…', click: () => showSettings() },
      { type: 'separator' },
      { label: '退出大肥鱼 · Quit', click: () => quitPet() },
    ])
    tray.setContextMenu(menu)
  } catch {
  }
}

function parseBoolParam(val) {
  if (val === 'true' || val === '1') return true
  if (val === 'false' || val === '0') return false
  return null
}

function startControlServer() {
  controlServer = http.createServer((req, res) => {
    const headers = {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Private-Network': 'true',
      'Cache-Control': 'no-store',
      Connection: 'close',
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204, headers)
      res.end()
      return
    }
    const rawUrl = req.url || '/'
    const parsed = new URL(rawUrl, 'http://127.0.0.1:47831')
    const pathname = parsed.pathname
    if (pathname === '/show') showPet()
    else if (pathname === '/hide') hidePet()
    else if (pathname === '/toggle') { (petWin && petWin.isVisible()) ? hidePet() : showPet() }
    else if (pathname === '/quit') {
      res.writeHead(200, headers)
      res.end('{"ok":true}')
      setTimeout(() => quitPet(), 30)
      return
    } else if (pathname === '/language') {
      const val = parsed.searchParams.get('value') === 'en' ? 'en' : 'zh'
      applyLanguageCommand(val)
      writeControlState()
      writeNativeState(true)
      pushFlagsToPetWeb()
      pushSettingsState()
    } else if (pathname === '/scale') {
      const val = Number(parsed.searchParams.get('value'))
      if (Number.isFinite(val)) {
        applyScale(val)
        savePosition()
        writeControlState()
        writeNativeState(true)
      }
    } else if (pathname === '/expression') {
      const val = parsed.searchParams.get('value') || 'auto'
      applyExpressionCommand(val)
      writeControlState()
      writeNativeState(true)
      pushSettingsState()
    } else if (pathname === '/flags') {
      let changed = false
      const tm = parseBoolParam(parsed.searchParams.get('topmost'))
      if (tm !== null && tm !== topmostEnabled) { topmostEnabled = tm; applyTopmost(); changed = true }
      const ws = parseBoolParam(parsed.searchParams.get('workStatusEnabled'))
      if (ws !== null && ws !== workStatusEnabled) { workStatusEnabled = ws; changed = true }
      const rm = parseBoolParam(parsed.searchParams.get('roamEnabled'))
      if (rm !== null && rm !== roamEnabled) { roamEnabled = rm; if (!roamEnabled) cancelMotionTimers(); changed = true }
      const sd = parseBoolParam(parsed.searchParams.get('soundEnabled'))
      if (sd !== null && sd !== soundEnabled) { soundEnabled = sd; changed = true }
      if (changed) {
        writeControlState()
        writeNativeState(true)
        pushFlagsToPetWeb()
        pushSettingsState()
      }
    } else if (pathname === '/action') {
      const val = parsed.searchParams.get('value') || ''
      if (val) {
        if (petWin && !petWin.isDestroyed() && !petWin.isVisible()) showPet()
        runCommand(val)
      }
    } else if (pathname === '/reset') {
      resetPosition()
      writeNativeState(true)
    }

    if (pathname === '/state') {
      res.writeHead(200, headers)
      res.end(JSON.stringify(currentStateObject(true)))
      return
    }
    res.writeHead(200, headers)
    res.end(JSON.stringify({ ok: true, state: currentStateObject(true) }))
  })
  controlServer.on('error', () => {})
  controlServer.listen(47831, '127.0.0.1', () => {})
}

function startParentMonitor() {
  const pid = Number(process.env.DSH_CHAN_PET_PARENT_PID || 0)
  if (!Number.isFinite(pid) || pid <= 0) return
  setInterval(() => {
    try {
      process.kill(pid, 0)
    } catch (err) {
      if (err && err.code === 'ESRCH') quitPet()
    }
  }, 2000).unref?.()
}

function registerIpcHandlers() {
  ipcMain.on('chanPet', (_event, body) => {
    if (!body || typeof body !== 'object' || !petWin || petWin.isDestroyed()) return
    const type = body.type
    if (type === 'dragStart') {
      cancelMotionTimers()
      dragStartMouse = screen.getCursorScreenPoint()
      prevDragMouse = { ...dragStartMouse }
      prevDragTime = performance.now() / 1000
      lastMoveTime = 0
      velX = 0
      velY = 0
      const b = petWin.getBounds()
      dragStartOrigin = { x: b.x, y: b.y }
      dragMoved = false
      lastDx = 0
      if (dragTimer) clearInterval(dragTimer)
      dragTimer = setInterval(() => {
        if (!petWin || petWin.isDestroyed()) return
        const mouse = screen.getCursorScreenPoint()
        const now = performance.now() / 1000
        const dx = mouse.x - dragStartMouse.x
        const dy = mouse.y - dragStartMouse.y
        if (Math.abs(dx) + Math.abs(dy) > 4) dragMoved = true
        const dt = now - prevDragTime
        if (dt > 0.002) {
          const instVx = (mouse.x - prevDragMouse.x) / dt
          const instVy = (mouse.y - prevDragMouse.y) / dt
          if (Math.abs(mouse.x - prevDragMouse.x) + Math.abs(mouse.y - prevDragMouse.y) > 0.5) {
            lastMoveTime = now
          }
          velX = velX * 0.45 + instVx * 0.55
          velY = velY * 0.45 + instVy * 0.55
          prevDragMouse = { ...mouse }
          prevDragTime = now
        }
        lastDx = dx
        petWin.setPosition(Math.round(dragStartOrigin.x + dx), Math.round(dragStartOrigin.y + dy))
      }, 16)
    } else if (type === 'dragEnd') {
      if (dragTimer) { clearInterval(dragTimer); dragTimer = null }
      const direction = lastDx < 0 ? 'left' : lastDx > 0 ? 'right' : 'none'
      evalPetJs(`window.__chanPetResult && window.__chanPetResult({moved:${dragMoved ? 'true' : 'false'},direction:'${direction}'})`)
      if (dragMoved) startThrowPhysicsIfFlicked()
      else savePosition()
    } else if (type === 'roamStep') {
      startRoamByDx(Number(body.dx) || 0, Number(body.durationMs) || 1800)
    } else if (type === 'roamStop') {
      if (roamTimer) { clearInterval(roamTimer); roamTimer = null }
      savePosition()
    } else if (type === 'menu') {
      if (!IS_DSH_ONLY_CONTROLS) buildContextMenu().popup({ window: petWin })
    } else if (type === 'resize') {
      if (IS_DSH_ONLY_CONTROLS) return
      const factor = body.direction === 'in' ? 1.08 : (1 / 1.08)
      applyScale(scale * factor)
      savePosition()
      writeControlState()
      pushSettingsState()
    } else if (type === 'resizeStart') {
      if (IS_DSH_ONLY_CONTROLS) return
      cancelMotionTimers()
      resizeStartMouse = screen.getCursorScreenPoint()
      resizeStartScale = scale
      if (resizeTimer) clearInterval(resizeTimer)
      resizeTimer = setInterval(() => {
        const mouse = screen.getCursorScreenPoint()
        const delta = (mouse.x - resizeStartMouse.x) + (mouse.y - resizeStartMouse.y)
        applyScale(resizeStartScale * (1 + delta / 300))
      }, 16)
    } else if (type === 'resizeEnd') {
      if (IS_DSH_ONLY_CONTROLS) return
      if (resizeTimer) { clearInterval(resizeTimer); resizeTimer = null }
      savePosition()
      writeControlState()
      pushSettingsState()
    } else if (type === 'settings') {
      if (!IS_DSH_ONLY_CONTROLS) showSettings()
    }
  })

  ipcMain.on('settings', (_event, body) => {
    if (IS_DSH_ONLY_CONTROLS || !body || typeof body !== 'object') return
    const type = String(body.type || '')
    if (type === 'scale') {
      applyScale(Number(body.value) / 100)
      savePosition()
      writeControlState()
    } else if (type === 'expression') {
      applyExpressionCommand(body.value)
      writeControlState()
    } else if (type === 'language') {
      applyLanguageCommand(body.value)
      writeControlState()
      pushFlagsToPetWeb()
    } else if (type === 'visible') {
      body.value ? showPet() : hidePet()
    } else if (type === 'topmost') {
      topmostEnabled = Boolean(body.value)
      applyTopmost()
      writeControlState()
    } else if (type === 'workStatusEnabled') {
      workStatusEnabled = Boolean(body.value)
      writeControlState()
      pushFlagsToPetWeb()
    } else if (type === 'roamEnabled') {
      roamEnabled = Boolean(body.value)
      if (!roamEnabled) cancelMotionTimers()
      writeControlState()
      pushFlagsToPetWeb()
    } else if (type === 'soundEnabled') {
      soundEnabled = Boolean(body.value)
      writeControlState()
      pushFlagsToPetWeb()
    } else if (type === 'action') {
      if (typeof body.value === 'string' && body.value) runCommand(body.value)
    } else if (type === 'reset') {
      resetPosition()
    } else if (type === 'close') {
      if (settingsWin && !settingsWin.isDestroyed()) settingsWin.hide()
    } else if (type === 'windowDragStart') {
      if (!settingsWin || settingsWin.isDestroyed()) return
      settingsDragMouse = screen.getCursorScreenPoint()
      const b = settingsWin.getBounds()
      settingsDragOrigin = { x: b.x, y: b.y }
      if (settingsDragTimer) clearInterval(settingsDragTimer)
      settingsDragTimer = setInterval(() => {
        if (!settingsWin || settingsWin.isDestroyed()) return
        const mouse = screen.getCursorScreenPoint()
        settingsWin.setPosition(
          Math.round(settingsDragOrigin.x + (mouse.x - settingsDragMouse.x)),
          Math.round(settingsDragOrigin.y + (mouse.y - settingsDragMouse.y)),
        )
      }, 16)
    } else if (type === 'windowDragEnd') {
      if (settingsDragTimer) { clearInterval(settingsDragTimer); settingsDragTimer = null }
    } else if (type === 'quit') {
      quitPet()
      return
    }
    pushSettingsState()
  })
}

function createPetWindow() {
  const saved = readJsonSafe(positionPath())
  if (saved && typeof saved.scale === 'number') scale = clampedScale(saved.scale)
  const ctrl = readJsonSafe(controlPath())
  if (ctrl) {
    if (typeof ctrl.scale === 'number') scale = clampedScale(ctrl.scale)
    if (typeof ctrl.expression === 'string') expressionName = ctrl.expression
    if (typeof ctrl.language === 'string') languageName = ctrl.language === 'en' ? 'en' : 'zh'
    if (typeof ctrl.topmost === 'boolean') topmostEnabled = ctrl.topmost
    if (typeof ctrl.workStatusEnabled === 'boolean') workStatusEnabled = ctrl.workStatusEnabled
    if (typeof ctrl.roamEnabled === 'boolean') roamEnabled = ctrl.roamEnabled
    if (typeof ctrl.soundEnabled === 'boolean') soundEnabled = ctrl.soundEnabled
    if (ctrl.command && typeof ctrl.command === 'object' && Number.isFinite(Number(ctrl.command.seq))) {
      lastCommandSeq = Number(ctrl.command.seq)
    }
  }

  let bounds = defaultBounds()
  if (saved && typeof saved.x === 'number' && typeof saved.y === 'number') {
    const area = screen.getDisplayMatching({ x: saved.x, y: saved.y, width: bounds.width, height: bounds.height }).workArea
    bounds.x = Math.round(Math.max(area.x - 60, Math.min(saved.x, area.x + area.width - bounds.width + 60)))
    bounds.y = Math.round(Math.max(area.y - 40, Math.min(saved.y, area.y + area.height - bounds.height + 40)))
  }

  const wantVisible = ctrl && typeof ctrl.visible === 'boolean' ? ctrl.visible : true

  petWin = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    show: wantVisible,
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: topmostEnabled,
    backgroundColor: '#00000000',
    title: 'DeepSeek-chan desktop pet',
    webPreferences: {
      preload: path.join(APP_DIR, 'electron-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  })

  applyTopmost()
  petWin.setVisibleOnAllWorkspaces?.(true, { visibleOnFullScreen: true })
  petWin.loadFile(path.join(APP_DIR, 'index.html'))
  petWin.webContents.on('did-finish-load', () => {
    applyLanguageCommand(languageName)
    if (expressionName && expressionName !== 'auto') applyExpressionCommand(expressionName)
    pushFlagsToPetWeb()
    writeNativeState(true)
    if (process.env.DSH_CHAN_PET_SMOKE === '1') {
      setTimeout(() => quitPet(), 350)
    }
  })

  // Periodic topmost re-assertion on Windows where Explorer/fullscreen apps can steal topmost z-band
  if (process.platform === 'win32') {
    setInterval(() => {
      if (petWin && !petWin.isDestroyed() && petWin.isVisible() && topmostEnabled) {
        petWin.setAlwaysOnTop(true, 'screen-saver')
      }
    }, 4000).unref?.()
  }
}

app.on('window-all-closed', event => {
  event.preventDefault?.()
})

app.whenReady().then(() => {
  // Linux X11 transparent visuals need a short compositor warm-up delay after app ready
  const delay = process.platform === 'linux' ? 260 : 0
  setTimeout(() => {
    registerIpcHandlers()
    createPetWindow()
    setupTray()
    startControlServer()
    startParentMonitor()
    setInterval(pollControlFile, 220)
  }, delay)
})
