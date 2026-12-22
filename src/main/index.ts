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

