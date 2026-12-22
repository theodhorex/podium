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
    backgroundColor: '#0b0d0c',
    title: 'Podium',
    titleBarStyle: 'hidden',
    ...(process.platform !== 'darwin'
      ? {
          titleBarOverlay: {
            color: '#0b0d0c',
            symbolColor: '#aab6ad',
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

