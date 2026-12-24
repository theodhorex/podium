import type {
  CareerProfile,
  GithubReposRequest,
  GithubReposResult,
  HotkeyAction,
  LiveAction,
  LiveSnapshot,
  LlmProviderStatusMap,
  LlmStreamEvent,
  LlmStreamRequest,
  ResumeParseResult,
  SessionRecord,
  SessionSummary,
  Settings,
  SttEvent,
  SttSource,
  SttStartOptions
} from './types'

export type CaptureResult =
  | { ok: true; dataUrl: string; name: string }
  | { ok: false; error: string }

export interface PodiumApi {
  platform: string
  settings: {
    get(): Promise<Settings>
    save(next: Settings): Promise<Settings>
  }
  profile: {
    get(): Promise<CareerProfile>
    save(next: CareerProfile): Promise<CareerProfile>
    parseResume(file: { name: string; base64: string }): Promise<ResumeParseResult>
  }
  sessions: {
    list(): Promise<SessionSummary[]>
    get(id: string): Promise<SessionRecord | null>
    save(record: SessionRecord): Promise<SessionSummary[]>
    remove(id: string): Promise<SessionSummary[]>
  }
  stt: {
    start(opts: SttStartOptions): Promise<{ ok: boolean; error?: string }>
    audio(source: SttSource, chunk: ArrayBuffer): void
    stop(source: SttSource): Promise<void>
    stopAll(): Promise<void>
    onEvent(cb: (ev: SttEvent) => void): () => void
  }
  llm: {
    stream(req: LlmStreamRequest): Promise<{ ok: boolean; error?: string }>
    abort(requestId: string): void
    status(settings?: Settings): Promise<LlmProviderStatusMap>
    onEvent(cb: (ev: LlmStreamEvent) => void): () => void
  }
  live: {
    publish(snapshot: LiveSnapshot): void
    getSnapshot(): Promise<LiveSnapshot | null>
    onSnapshot(cb: (snapshot: LiveSnapshot) => void): () => void
    sendAction(action: LiveAction): void
    onAction(cb: (action: LiveAction) => void): () => void
  }
  overlay: {
    open(): Promise<void>
    close(): Promise<void>
    toggle(): Promise<boolean>
    isOpen(): Promise<boolean>
    onVisibility(cb: (open: boolean) => void): () => void
  }
  github: {
    listRepos(input: GithubReposRequest): Promise<GithubReposResult>
  }
  capture: {
    screenshot(): Promise<CaptureResult>
  }
  hotkeys: {
    on(cb: (action: HotkeyAction) => void): () => void
  }
  app: {
    version(): Promise<string>
  }
}

export const IPC = {
  settingsGet: 'settings:get',
  settingsSave: 'settings:save',
  profileGet: 'profile:get',
  profileSave: 'profile:save',
  profileParseResume: 'profile:parse-resume',
  sessionsList: 'sessions:list',
  sessionsGet: 'sessions:get',
  sessionsSave: 'sessions:save',
  sessionsRemove: 'sessions:remove',
  sttStart: 'stt:start',
  sttAudio: 'stt:audio',
  sttStop: 'stt:stop',
  sttStopAll: 'stt:stop-all',
  sttEvent: 'stt:event',
  llmStream: 'llm:stream',
  llmAbort: 'llm:abort',
  llmStatus: 'llm:status',
  llmEvent: 'llm:event',
  livePublish: 'live:publish',
  liveSnapshot: 'live:snapshot',
  liveGetSnapshot: 'live:get-snapshot',
  liveAction: 'live:action',
  overlayOpen: 'overlay:open',
  overlayClose: 'overlay:close',
  overlayToggle: 'overlay:toggle',
  overlayIsOpen: 'overlay:is-open',
  overlayVisibility: 'overlay:visibility',
  githubListRepos: 'github:list-repos',
  captureScreenshot: 'capture:screenshot',
  hotkeyEvent: 'hotkey:event',
  appVersion: 'app:version'
} as const
