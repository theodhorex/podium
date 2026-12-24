import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '../shared/api'
import type { PodiumApi } from '../shared/api'
import type {
  HotkeyAction,
  LiveAction,
  LiveSnapshot,
  LlmStreamEvent,
  LlmStreamRequest,
  Settings,
  SttEvent,
  SttSource,
  SttStartOptions
} from '../shared/types'

function on<T extends unknown[]>(channel: string, cb: (...args: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, ...args: unknown[]): void => {
    cb(...(args as T))
  }
  ipcRenderer.on(channel, listener)
  return () => {
    ipcRenderer.removeListener(channel, listener)
  }
}

const api: PodiumApi = {
  platform: process.platform,
  settings: {
    get: () => ipcRenderer.invoke(IPC.settingsGet),
    save: (next: Settings) => ipcRenderer.invoke(IPC.settingsSave, next)
  },
  profile: {
    get: () => ipcRenderer.invoke(IPC.profileGet),
    save: (next) => ipcRenderer.invoke(IPC.profileSave, next),
    parseResume: (file) => ipcRenderer.invoke(IPC.profileParseResume, file)
  },
  sessions: {
    list: () => ipcRenderer.invoke(IPC.sessionsList),
    get: (id) => ipcRenderer.invoke(IPC.sessionsGet, id),
    save: (record) => ipcRenderer.invoke(IPC.sessionsSave, record),
    remove: (id) => ipcRenderer.invoke(IPC.sessionsRemove, id)
  },
  stt: {
    start: (opts: SttStartOptions) => ipcRenderer.invoke(IPC.sttStart, opts),
    audio: (source: SttSource, chunk: ArrayBuffer) => ipcRenderer.send(IPC.sttAudio, source, chunk),
    stop: (source: SttSource) => ipcRenderer.invoke(IPC.sttStop, source),
    stopAll: () => ipcRenderer.invoke(IPC.sttStopAll),
    onEvent: (cb: (ev: SttEvent) => void) => on<[SttEvent]>(IPC.sttEvent, cb)
  },
  llm: {
    stream: (req: LlmStreamRequest) => ipcRenderer.invoke(IPC.llmStream, req),
    abort: (requestId: string) => ipcRenderer.send(IPC.llmAbort, requestId),
    status: (settings?: Settings) => ipcRenderer.invoke(IPC.llmStatus, settings),
    onEvent: (cb: (ev: LlmStreamEvent) => void) => on<[LlmStreamEvent]>(IPC.llmEvent, cb)
  },
  live: {
    publish: (snapshot: LiveSnapshot) => ipcRenderer.send(IPC.livePublish, snapshot),
    getSnapshot: () => ipcRenderer.invoke(IPC.liveGetSnapshot),
    onSnapshot: (cb: (snapshot: LiveSnapshot) => void) => on<[LiveSnapshot]>(IPC.liveSnapshot, cb),
    sendAction: (action: LiveAction) => ipcRenderer.send(IPC.liveAction, action),
    onAction: (cb: (action: LiveAction) => void) => on<[LiveAction]>(IPC.liveAction, cb)
  },
  github: {
    listRepos: (input) => ipcRenderer.invoke(IPC.githubListRepos, input)
  },
  overlay: {
    open: () => ipcRenderer.invoke(IPC.overlayOpen),
    close: () => ipcRenderer.invoke(IPC.overlayClose),
    toggle: () => ipcRenderer.invoke(IPC.overlayToggle),
    isOpen: () => ipcRenderer.invoke(IPC.overlayIsOpen),
    onVisibility: (cb: (open: boolean) => void) => on<[boolean]>(IPC.overlayVisibility, cb)
  },
  capture: {
    screenshot: () => ipcRenderer.invoke(IPC.captureScreenshot)
  },
  hotkeys: {
    on: (cb: (action: HotkeyAction) => void) => on<[HotkeyAction]>(IPC.hotkeyEvent, cb)
  },
  app: {
    version: () => ipcRenderer.invoke(IPC.appVersion)
  }
}

contextBridge.exposeInMainWorld('podium', api)
