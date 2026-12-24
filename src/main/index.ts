import { app, BrowserWindow, desktopCapturer, globalShortcut, ipcMain, screen, session, shell } from 'electron'
import { join } from 'node:path'
import { IPC } from '../shared/api'
import type {
  HotkeyAction,
  LiveAction,
  LiveSnapshot,
  Settings,
  SttSource,
  SttStartOptions
} from '../shared/types'
import { EMPTY_SNAPSHOT } from '../shared/types'
import { registerCaptureIpc } from './capture'
import { registerGithubIpc } from './github'
import { abortAllLlm, registerLlmIpc } from './llm'
import { registerResumeIpc } from './resume'
import { sendSttAudio, setSttEmitter, startStt, stopAllStt, stopStt } from './stt/deepgram'
import {
  getProfile,
  getSession,
  getSettings,
  listSessions,
  removeSession,
  saveProfile,
  saveSession,
  saveSettings
} from './store'

let mainWindow: BrowserWindow | null = null
let overlayWindow: BrowserWindow | null = null
let lastSnapshot: LiveSnapshot | null = null
let overlayVisible = false
let overlayPositioned = false
let quitting = false

const rendererUrl = process.env['ELECTRON_RENDERER_URL']
const preloadPath = join(__dirname, '../preload/index.js')

function sendToMain(channel: string, ...args: unknown[]): void {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, ...args)
}

function notifyOverlayVisibility(): void {
  sendToMain(IPC.overlayVisibility, overlayVisible)
}

function applyContentProtection(): void {
  let hide = true
  try {
    hide = getSettings().hideFromCapture
  } catch {
    /* settings may not be readable yet */
  }
  for (const win of [mainWindow, overlayWindow]) {
    if (win && !win.isDestroyed()) {
      try {
        win.setContentProtection(hide)
      } catch {
        /* not supported on every platform */
      }
    }
  }
}

function isOverlayOpen(): boolean {
  return Boolean(
    overlayVisible && overlayWindow && !overlayWindow.isDestroyed() && overlayWindow.isVisible()
  )
}

function showOverlay(): void {
  if (!overlayWindow || overlayWindow.isDestroyed()) {
    createOverlayWindow()
    return
  }
  if (!overlayPositioned) {
    overlayPositioned = true
    try {
      const area = screen.getPrimaryDisplay().workArea
      const [w] = overlayWindow.getSize()
      overlayWindow.setPosition(Math.max(area.x, area.x + area.width - w - 24), area.y + 24)
    } catch {
      /* positioning is best-effort (e.g. Wayland) */
    }
  }
  overlayWindow.showInactive()
  overlayVisible = true
  if (lastSnapshot && !overlayWindow.isDestroyed()) {
    overlayWindow.webContents.send(IPC.liveSnapshot, lastSnapshot)
  }
  notifyOverlayVisibility()
}

function hideOverlay(): void {
  if (overlayWindow && !overlayWindow.isDestroyed()) overlayWindow.hide()
  overlayVisible = false
  notifyOverlayVisibility()
}

function toggleOverlay(): boolean {
  if (isOverlayOpen()) hideOverlay()
  else showOverlay()
  return isOverlayOpen()
}

function createOverlayWindow(): void {
  if (overlayWindow && !overlayWindow.isDestroyed()) return
  const win = new BrowserWindow({
    width: 470,
    height: 620,
    minWidth: 340,
    minHeight: 200,
    show: false,
    frame: false,
    transparent: true,
    resizable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    backgroundColor: '#00000000',
    title: 'Podium — Overlay',
    webPreferences: {
      preload: preloadPath,
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      spellcheck: false
    }
  })
  overlayWindow = win

  try {
    win.setAlwaysOnTop(true, 'screen-saver')
  } catch {
    win.setAlwaysOnTop(true)
  }
  try {
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  } catch {
    /* ignore */
  }
  applyContentProtection()

  win.on('close', (event) => {
    if (!quitting) {
      event.preventDefault()
      hideOverlay()
    }
  })
  win.on('closed', () => {
    if (overlayWindow === win) {
      overlayWindow = null
      overlayVisible = false
    }
  })
  win.once('ready-to-show', () => {
    showOverlay()
  })
  win.webContents.on('did-finish-load', () => {
    if (!win.isDestroyed() && lastSnapshot) {
      win.webContents.send(IPC.liveSnapshot, lastSnapshot)
    }
  })

  if (rendererUrl) {
    void win.loadURL(`${rendererUrl}?overlay=1`)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'), { query: { overlay: '1' } })
  }
}

function createMainWindow(): void {
  const win = new BrowserWindow({
    width: 1340,
    height: 880,
    minWidth: 1040,
    minHeight: 700,
    show: false,
    backgroundColor: '#100f0c',
    title: 'Podium',
    titleBarStyle: 'hidden',
    ...(process.platform !== 'darwin'
      ? {
          titleBarOverlay: {
            color: '#100f0c',
            symbolColor: '#c8c1b0',
            height: 44
          }
        }
      : {}),
    webPreferences: {
      preload: preloadPath,
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      spellcheck: false
    }
  })
  mainWindow = win

  win.once('ready-to-show', () => {
    win.show()
    applyContentProtection()
    notifyOverlayVisibility()
  })
  win.on('closed', () => {
    mainWindow = null
    if (process.platform !== 'darwin') {
      quitting = true
      if (overlayWindow && !overlayWindow.isDestroyed()) overlayWindow.destroy()
      overlayWindow = null
      overlayVisible = false
      app.quit()
    }
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })

  if (rendererUrl) {
    void win.loadURL(rendererUrl)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function registerHotkeys(): void {
  globalShortcut.unregisterAll()
  const s = getSettings()
  const bind = (accel: string, action: HotkeyAction): void => {
    const trimmed = accel.trim()
    if (!trimmed) return
    try {
      globalShortcut.register(trimmed, () => {
        if (action === 'toggle-overlay') toggleOverlay()
        else sendToMain(IPC.hotkeyEvent, action)
      })
    } catch {
      /* invalid or already taken accelerator — ignore */
    }
  }
  bind(s.hotkeyToggleOverlay, 'toggle-overlay')
  bind(s.hotkeyAnswerNow, 'answer-now')
  bind(s.hotkeyScreenshot, 'screenshot')
}

function setupDisplayMedia(): void {
  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ['screen'] })
      if (sources.length > 0) {
        // On Windows (and macOS 13+) this grants system-audio loopback capture.
        callback({ video: sources[0], audio: 'loopback' })
      } else {
        callback({})
      }
    } catch {
      callback({})
    }
  })
}

function registerIpc(): void {
  ipcMain.handle(IPC.settingsGet, () => getSettings())
  ipcMain.handle(IPC.settingsSave, (_event, next: Settings) => {
    const saved = saveSettings(next)
    applyContentProtection()
    registerHotkeys()
    return saved
  })

  ipcMain.handle(IPC.profileGet, () => getProfile())
  ipcMain.handle(IPC.profileSave, (_event, next) => saveProfile(next))

  ipcMain.handle(IPC.sessionsList, () => listSessions())
  ipcMain.handle(IPC.sessionsGet, (_event, id: string) => getSession(id))
  ipcMain.handle(IPC.sessionsSave, (_event, record) => saveSession(record))
  ipcMain.handle(IPC.sessionsRemove, (_event, id: string) => removeSession(id))

  ipcMain.handle(IPC.sttStart, async (_event, opts: SttStartOptions) => {
    const settings = getSettings()
    return startStt({ ...opts, language: settings.sttLanguage, model: settings.sttModel })
  })
  ipcMain.on(IPC.sttAudio, (_event, source: SttSource, chunk: unknown) => {
    sendSttAudio(source, chunk)
  })
  ipcMain.handle(IPC.sttStop, (_event, source: SttSource) => stopStt(source))
  ipcMain.handle(IPC.sttStopAll, () => stopAllStt())

  registerLlmIpc()
  registerCaptureIpc()
  registerGithubIpc()
  registerResumeIpc()

  ipcMain.on(IPC.livePublish, (_event, snapshot: LiveSnapshot) => {
    lastSnapshot = snapshot
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.webContents.send(IPC.liveSnapshot, snapshot)
    }
  })
  ipcMain.handle(IPC.liveGetSnapshot, () => lastSnapshot ?? EMPTY_SNAPSHOT)
  ipcMain.on(IPC.liveAction, (event, action: LiveAction) => {
    if (mainWindow && !mainWindow.isDestroyed() && event.sender !== mainWindow.webContents) {
      mainWindow.webContents.send(IPC.liveAction, action)
    }
  })

  ipcMain.handle(IPC.overlayOpen, () => {
    showOverlay()
  })
  ipcMain.handle(IPC.overlayClose, () => {
    hideOverlay()
  })
  ipcMain.handle(IPC.overlayToggle, () => toggleOverlay())
  ipcMain.handle(IPC.overlayIsOpen, () => isOverlayOpen())
  ipcMain.handle(IPC.appVersion, () => app.getVersion())
}

const gotLock = app.requestSingleInstanceLock()

if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
    }
  })

  void app.whenReady().then(() => {
    app.setAppUserModelId('ai.podium.desktop')
    setupDisplayMedia()
    registerIpc()
    setSttEmitter((ev) => sendToMain(IPC.sttEvent, ev))
    createMainWindow()
    registerHotkeys()

    app.on('activate', () => {
      if (mainWindow) {
        mainWindow.show()
        return
      }
      lastSnapshot = null
      hideOverlay()
      createMainWindow()
    })
  })

  app.on('before-quit', () => {
    quitting = true
    void stopAllStt()
    abortAllLlm()
    globalShortcut.unregisterAll()
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
