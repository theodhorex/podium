export type Speaker = 'interviewer' | 'candidate' | 'system'

export interface TranscriptEntry {
  id: string
  speaker: Speaker
  text: string
  ts: number
  final: boolean
}

export interface ExperienceItem {
  company: string
  role: string
  period: string
  highlights: string[]
}

export interface ProjectItem {
  name: string
  description: string
  tech: string[]
  highlights: string[]
  /** Present when the project was imported from GitHub (still fully editable). */
  source?: 'manual' | 'github'
  repoUrl?: string
  repoFullName?: string
  language?: string
  stars?: number
}

export interface GithubRepo {
  id: number
  name: string
  fullName: string
  description: string
  htmlUrl: string
  homepage: string
  language: string
  topics: string[]
  stars: number
  forks: number
  fork: boolean
  archived: boolean
  private: boolean
  updatedAt: string
  pushedAt: string
}

export interface GithubReposRequest {
  username?: string
  token?: string
  includeForks?: boolean
}

export type GithubErrorCode = 'auth' | 'not-found' | 'rate-limit' | 'network' | 'unknown'

export type GithubReposResult =
  | { ok: true; repos: GithubRepo[]; login?: string }
  | { ok: false; error: string; code: GithubErrorCode }

export interface StoryItem {
  title: string
  situation: string
  task: string
  action: string
  result: string
}

export interface ProfileLink {
  label: string
  url: string
}

export interface EducationItem {
  institution: string
  degree: string
  period: string
  details: string[]
}

export interface AwardItem {
  title: string
  issuer: string
  year: string
}

export interface CareerProfile {
  name: string
  headline: string
  summary: string
  location: string
  email: string
  phone: string
  links: ProfileLink[]
  skills: string[]
  experiences: ExperienceItem[]
  projects: ProjectItem[]
  stories: StoryItem[]
  education: EducationItem[]
  leadership: ExperienceItem[]
  awards: AwardItem[]
  resumeText: string
  updatedAt: number
}

export type AiProvider = 'gemini' | 'openai' | 'opencode'
export type SttLanguage = 'en' | 'id' | 'multi'
export type AnswerLanguage = 'auto' | 'en' | 'id'
export type UiLanguage = 'id' | 'en'
export type AnswerMode = 'full' | 'glance'

export interface Settings {
  provider: AiProvider
  geminiApiKey: string
  geminiModel: string
  geminiVisionModel: string
  geminiCliModel: string
  openaiApiKey: string
  openaiBaseUrl: string
  openaiModel: string
  openaiVisionModel: string
  openaiCliModel: string
  opencodeModel: string
  sttLanguage: SttLanguage
  deepgramApiKey: string
  sttModel: string
  demoMode: boolean
  autoAnswer: boolean
  answerLanguage: AnswerLanguage
  uiLanguage: UiLanguage
  githubUsername: string
  githubToken: string
  hideFromCapture: boolean
  overlayOpacity: number
  hotkeyToggleOverlay: string
  hotkeyAnswerNow: string
  hotkeyScreenshot: string
  targetRole: string
  jobDescription: string
}

export const DEFAULT_SETTINGS: Settings = {
  provider: 'opencode',
  geminiApiKey: '',
  geminiModel: 'gemini-flash-latest',
  geminiVisionModel: 'gemini-flash-latest',
  geminiCliModel: 'gemini-4-hydrogen-high',
  openaiApiKey: '',
  openaiBaseUrl: 'https://api.openai.com/v1',
  openaiModel: 'gpt-4o-mini',
  openaiVisionModel: 'gpt-4o-mini',
  openaiCliModel: 'gpt-6.3-astra',
  opencodeModel: 'opencode/deepseek-v4.1-flash-free',
  sttLanguage: 'multi',
  deepgramApiKey: '',
  sttModel: 'nova-3',
  demoMode: true,
  autoAnswer: true,
  answerLanguage: 'auto',
  uiLanguage: 'id',
  githubUsername: '',
  githubToken: '',
  hideFromCapture: true,
  overlayOpacity: 0.96,
  hotkeyToggleOverlay: 'CommandOrControl+Shift+O',
  hotkeyAnswerNow: 'CommandOrControl+Shift+Enter',
  hotkeyScreenshot: 'CommandOrControl+Shift+S',
  targetRole: '',
  jobDescription: ''
}

export const EMPTY_PROFILE: CareerProfile = {
  name: '',
  headline: '',
  summary: '',
  location: '',
  email: '',
  phone: '',
  links: [],
  skills: [],
  experiences: [],
  projects: [],
  stories: [],
  education: [],
  leadership: [],
  awards: [],
  resumeText: '',
  updatedAt: 0
}

export type LlmProviderVia = 'api' | 'cli' | 'none'

export interface LlmProviderStatus {
  ready: boolean
  via: LlmProviderVia
  detail: string
}

export type LlmProviderStatusMap = Record<AiProvider, LlmProviderStatus>

export type LlmTask = 'answer' | 'glance' | 'coding' | 'profile' | 'test'

export interface LlmStreamRequest {
  requestId: string
  task: LlmTask
  system: string
  user: string
  imageDataUrl?: string
  json?: boolean
  temperature?: number
  maxOutputTokens?: number
}

export interface LlmStreamEvent {
  requestId: string
  type: 'delta' | 'done' | 'error'
  text?: string
  message?: string
}

export type SttSource = 'interviewer' | 'candidate'

export interface SttStartOptions {
  source: SttSource
  sampleRate: number
  language: string
  model: string
}

export type SttEvent =
  | {
      kind: 'transcript'
      source: SttSource
      text: string
      isFinal: boolean
      speechFinal: boolean
    }
  | { kind: 'utterance_end'; source: SttSource }
  | {
      kind: 'status'
      source: SttSource
      state: 'connecting' | 'connected' | 'reconnecting' | 'closed' | 'error'
      message?: string
    }

export interface LiveLine {
  id: string
  speaker: Speaker
  text: string
  final: boolean
}

export type AnswerStatus = 'idle' | 'streaming' | 'done' | 'error'

export interface LiveSnapshot {
  active: boolean
  demo: boolean
  demoPlaying: boolean
  listening: boolean
  statusText: string
  question: string
  questionCoding: boolean
  answer: string
  glance: string
  mode: AnswerMode
  answerStatus: AnswerStatus
  glanceStatus: AnswerStatus
  answerError?: string
  recentLines: LiveLine[]
  elapsedSec: number
  hasAnswer: boolean
  savedAt?: number
}

export const EMPTY_SNAPSHOT: LiveSnapshot = {
  active: false,
  demo: true,
  demoPlaying: false,
  listening: false,
  statusText: 'Siaga',
  question: '',
  questionCoding: false,
  answer: '',
  glance: '',
  mode: 'full',
  answerStatus: 'idle',
  glanceStatus: 'idle',
  recentLines: [],
  elapsedSec: 0,
  hasAnswer: false
}

export type LiveAction =
  | { type: 'start-session' }
  | { type: 'play-demo' }
  | { type: 'pause-demo' }
  | { type: 'answer-now' }
  | { type: 'set-mode'; mode: AnswerMode }
  | { type: 'capture-screen' }
  | { type: 'stop-session' }
  | { type: 'next-demo' }

export interface AnswerRecord {
  id: string
  question: string
  answer: string
  glance: string
  coding: boolean
  source: 'auto' | 'manual' | 'screen' | 'typed'
  createdAt: number
}

export interface SessionRecord {
  id: string
  title: string
  startedAt: number
  endedAt: number
  role: string
  mode: 'demo' | 'live'
  providerLabel: string
  transcript: TranscriptEntry[]
  qa: AnswerRecord[]
}

export interface SessionSummary {
  id: string
  title: string
  startedAt: number
  endedAt: number
  role: string
  mode: 'demo' | 'live'
  qaCount: number
  durationSec: number
}

export interface ResumeParseResult {
  text: string
  pages?: number
  error?: string
}

export type HotkeyAction = 'toggle-overlay' | 'answer-now' | 'screenshot'
