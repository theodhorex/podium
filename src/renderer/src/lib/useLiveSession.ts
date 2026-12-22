import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react'
import type {
  AnswerMode,
  AnswerRecord,
  AnswerStatus,
  CareerProfile,
  LiveAction,
  LiveSnapshot,
  LlmStreamEvent,
  SessionRecord,
  Settings,
  SttEvent,
  SttSource,
  TranscriptEntry
} from '../../../shared/types'
import { EMPTY_PROFILE, EMPTY_SNAPSHOT } from '../../../shared/types'
import { buildAnswerPrompt, buildCodingPrompt, buildGlancePrompt } from '../../../shared/prompts'
import {
  listAudioInputs,
  openDeviceStream,
  openMicStream,
  openSystemAudioStream,
  startStreamCapture
} from './audio'
import type { CaptureHandle } from './audio'
import { DEMO_SCRIPT, demoAnswer, demoCoding, demoGlance, detectQuestionLang } from './demo'
import { looksLikeQuestion } from './question'
import { errorText, providerLabel, truncate, uid } from './utils'

export interface AudioDevice {
  deviceId: string
  label: string
}

export interface AnswerView {
  text: string
  status: AnswerStatus
  error?: string
  glanceText: string
  glanceStatus: AnswerStatus
}

export interface CurrentAnswer {
  id: string
  question: string
  coding: boolean
  source: AnswerRecord['source']
  createdAt: number
}

interface SttState {
  state: 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'closed' | 'error'
  message?: string
}

export interface EngineState {
  active: boolean
  demo: boolean
  demoPlaying: boolean
  demoIndex: number
  inputKind: 'system' | 'device'
  deviceId: string
  micEnabled: boolean
  devices: AudioDevice[]
  capturing: { interviewer: boolean; candidate: boolean }
  sttStatus: { interviewer: SttState; candidate: SttState }
  lines: TranscriptEntry[]
  question: string
  questionCoding: boolean
  mode: AnswerMode
  answer: AnswerView
  current: CurrentAnswer | null
  qa: AnswerRecord[]
  sessionId: string | null
  startedAt: number | null
  elapsedSec: number
  savedAt?: number
  error: string | null
}

const EMPTY_ANSWER: AnswerView = {
  text: '',
  status: 'idle',
  glanceText: '',
  glanceStatus: 'idle'
}

type EngineAction =
  | { type: 'START'; demo: boolean; sessionId: string; startedAt: number }
  | { type: 'STOP' }
  | { type: 'DEMO_PLAYING'; playing: boolean; resetIndex?: boolean }
  | {
      type: 'ASK'
      id: string
      question: string
      coding: boolean
      source: AnswerRecord['source']
      line?: TranscriptEntry
      demoIndex?: number
    }
  | { type: 'ANSWER_DELTA'; text: string }
  | { type: 'ANSWER_DONE' }
  | { type: 'ANSWER_ERROR'; message: string }
  | { type: 'GLANCE_DELTA'; text: string }
  | { type: 'GLANCE_DONE' }
  | { type: 'GLANCE_ERROR' }
  | { type: 'SET_MODE'; mode: AnswerMode }
  | { type: 'SELECT_ANSWER'; id: string }
  | { type: 'TICK'; elapsedSec: number }
  | { type: 'SAVED'; savedAt: number }
  | { type: 'ERROR'; message: string | null }
  | { type: 'STT_STATUS'; source: SttSource; state: SttState['state']; message?: string }
  | { type: 'STT_TRANSCRIPT'; source: SttSource; text: string; final: boolean }
  | { type: 'CAPTURE_STATE'; source: SttSource; capturing: boolean }
  | { type: 'DEVICES'; devices: AudioDevice[] }
  | { type: 'SET_INPUT'; kind: 'system' | 'device'; deviceId?: string }
  | { type: 'SET_MIC'; enabled: boolean }

function makeInitialState(): EngineState {
  return {
    active: false,
    demo: true,
    demoPlaying: false,
    demoIndex: -1,
    inputKind: 'system',
    deviceId: '',
    micEnabled: true,
    devices: [],
    capturing: { interviewer: false, candidate: false },
    sttStatus: { interviewer: { state: 'idle' }, candidate: { state: 'idle' } },
    lines: [],
    question: '',
    questionCoding: false,
    mode: 'full',
    answer: EMPTY_ANSWER,
    current: null,
    qa: [],
    sessionId: null,
    startedAt: null,
    elapsedSec: 0,
    error: null
  }
}

function upsertQa(qa: AnswerRecord[], cur: CurrentAnswer | null, answer: AnswerView): AnswerRecord[] {
  if (!cur) return qa
  const text = answer.text.trim()
  const glance = answer.glanceText.trim()
  if (!text && !glance) return qa
  const idx = qa.findIndex((q) => q.id === cur.id)
  const record: AnswerRecord = {
    id: cur.id,
    question: cur.question,
    answer: text,
    glance,
    coding: cur.coding,
    source: cur.source,
    createdAt: cur.createdAt
  }
  if (idx >= 0) {
    if (
      qa[idx].answer === record.answer &&
      qa[idx].glance === record.glance &&
      qa[idx].question === record.question
    ) {
      return qa
    }
    const copy = qa.slice()
    copy[idx] = record
    return copy
  }
  return [...qa, record]
}

function reducer(state: EngineState, action: EngineAction): EngineState {
  switch (action.type) {
    case 'START':
      return {
        ...makeInitialState(),
        devices: state.devices,
        inputKind: state.inputKind,
        deviceId: state.deviceId,
        micEnabled: state.micEnabled,
        mode: state.mode,
        active: true,
        demo: action.demo,
        sessionId: action.sessionId,
        startedAt: action.startedAt
      }

    case 'STOP': {
      const wasStreaming = state.answer.status === 'streaming'
      const glanceStreaming = state.answer.glanceStatus === 'streaming'
      const answer: AnswerView = {
        ...state.answer,
        status: wasStreaming ? (state.answer.text.trim() ? 'done' : 'idle') : state.answer.status,
        glanceStatus: glanceStreaming
          ? state.answer.glanceText.trim()
            ? 'done'
            : 'idle'
          : state.answer.glanceStatus
      }
      return {
        ...state,
        active: false,
        demoPlaying: false,
        capturing: { interviewer: false, candidate: false },
        sttStatus: { interviewer: { state: 'idle' }, candidate: { state: 'idle' } },
        answer
      }
    }

    case 'DEMO_PLAYING':
      return {
        ...state,
        demoPlaying: action.playing,
        demoIndex: action.resetIndex ? -1 : state.demoIndex
      }

    case 'ASK': {
      const lines = action.line
        ? [...state.lines.filter((l) => l.final), action.line]
        : state.lines.filter((l) => l.final)
      return {
        ...state,
        lines,
        question: action.question,
        questionCoding: action.coding,
        answer: { text: '', status: 'streaming', glanceText: '', glanceStatus: 'streaming' },
        current: {
          id: action.id,
          question: action.question,
          coding: action.coding,
          source: action.source,
          createdAt: Date.now()
        },
        demoIndex: action.demoIndex !== undefined ? action.demoIndex : state.demoIndex,
        error: null
      }
    }

    case 'ANSWER_DELTA':
      return {
        ...state,
        answer: { ...state.answer, text: state.answer.text + action.text }
      }

    case 'ANSWER_DONE': {
      const answer: AnswerView = { ...state.answer, status: 'done', error: undefined }
      return { ...state, answer, qa: upsertQa(state.qa, state.current, answer) }
    }

    case 'ANSWER_ERROR': {
      const answer: AnswerView = { ...state.answer, status: 'error', error: action.message }
      return { ...state, answer, qa: upsertQa(state.qa, state.current, answer) }
    }

    case 'GLANCE_DELTA':
      return {
        ...state,
        answer: { ...state.answer, glanceText: state.answer.glanceText + action.text }
      }

    case 'GLANCE_DONE': {
      const answer: AnswerView = { ...state.answer, glanceStatus: 'done' }
      return { ...state, answer, qa: upsertQa(state.qa, state.current, answer) }
    }

    case 'GLANCE_ERROR': {
      const answer: AnswerView = { ...state.answer, glanceStatus: 'error' }
      return { ...state, answer, qa: upsertQa(state.qa, state.current, answer) }
    }

    case 'SET_MODE':
      return { ...state, mode: action.mode }

    case 'SELECT_ANSWER': {
      const rec = state.qa.find((q) => q.id === action.id)
      if (!rec) return state
      return {
        ...state,
        question: rec.question,
        questionCoding: rec.coding,
        current: {
          id: rec.id,
          question: rec.question,
          coding: rec.coding,
          source: rec.source,
          createdAt: rec.createdAt
        },
        answer: {
          text: rec.answer,
          status: rec.answer ? 'done' : 'idle',
          glanceText: rec.glance,
          glanceStatus: rec.glance ? 'done' : 'idle'
        }
      }
    }

    case 'TICK':
      if (state.elapsedSec === action.elapsedSec) return state
      return { ...state, elapsedSec: action.elapsedSec }

    case 'SAVED':
      return { ...state, savedAt: action.savedAt }

    case 'ERROR':
      if (action.message === null && state.error === null) return state
      return { ...state, error: action.message }

    case 'STT_STATUS':
      return {
        ...state,
        sttStatus: {
          ...state.sttStatus,
          [action.source]: { state: action.state, message: action.message }
        }
      }

    case 'STT_TRANSCRIPT': {
      const speaker: TranscriptEntry['speaker'] =
        action.source === 'interviewer' ? 'interviewer' : 'candidate'
      const lines = state.lines.slice()
      let idx = -1
      for (let i = lines.length - 1; i >= 0; i--) {
        if (lines[i].speaker === speaker && !lines[i].final) {
          idx = i
          break
        }
      }
      if (action.final) {
        if (idx >= 0) {
          lines[idx] = { ...lines[idx], text: action.text, final: true }
        } else {
          lines.push({ id: uid(), speaker, text: action.text, ts: Date.now(), final: true })
        }
      } else if (idx >= 0) {
        lines[idx] = { ...lines[idx], text: action.text }
      } else {
        lines.push({ id: uid(), speaker, text: action.text, ts: Date.now(), final: false })
      }
      return { ...state, lines }
    }

    case 'CAPTURE_STATE':
      return {
        ...state,
        capturing: { ...state.capturing, [action.source]: action.capturing },
        sttStatus: action.capturing
          ? { ...state.sttStatus, [action.source]: { state: 'connecting' } }
          : state.sttStatus
      }

    case 'DEVICES':
      return { ...state, devices: action.devices }

    case 'SET_INPUT':
      return {
        ...state,
        inputKind: action.kind,
        deviceId: action.kind === 'device' ? (action.deviceId ?? state.deviceId) : state.deviceId
      }

    case 'SET_MIC':
      return { ...state, micEnabled: action.enabled }

    default:
      return state
  }
}

function describeStatus(state: EngineState): string {
  if (!state.active) return state.savedAt ? 'Sesi tersimpan' : 'Siaga'
  if (state.demo) return state.demoPlaying ? 'Demo · putar otomatis' : 'Mode demo'
  const iv = state.sttStatus.interviewer
  const cand = state.sttStatus.candidate
  if (!state.capturing.interviewer && !state.capturing.candidate) {
    return iv.state === 'error' ? 'Kesalahan transkripsi' : 'Audio mati'
  }
  const primary = state.capturing.interviewer ? iv.state : cand.state
  if (primary === 'error') return 'Kesalahan transkripsi'
  if (primary === 'reconnecting') return 'Menyambung ulang…'
  if (primary === 'connecting' || primary === 'idle') return 'Menyambung…'
  return 'Mendengarkan'
}

export function buildSnapshot(state: EngineState): LiveSnapshot {
  const answerText = state.answer.text
  const glanceText = state.answer.glanceText
  return {
    active: state.active,
    demo: state.demo,
    demoPlaying: state.demoPlaying,
    listening: state.active && (state.capturing.interviewer || state.capturing.candidate),
    statusText: describeStatus(state),
    question: state.question,
    questionCoding: state.questionCoding,
    answer: answerText,
    glance: glanceText,
    mode: state.mode,
    answerStatus: state.answer.status,
    glanceStatus: state.answer.glanceStatus,
    answerError: state.answer.error,
    recentLines: state.lines.slice(-6).map((l) => ({
      id: l.id,
      speaker: l.speaker,
      text: l.text,
      final: l.final
    })),
    elapsedSec: state.elapsedSec,
    hasAnswer: answerText.trim().length > 0 || glanceText.trim().length > 0,
    savedAt: state.savedAt
  }
}

function sessionTitle(state: EngineState, settings: Settings): string {
  const q = state.qa.find((a) => a.question.trim())?.question
  if (q) return truncate(q, 70)
  const iv = state.lines.find((l) => l.final && l.speaker === 'interviewer')?.text
  if (iv) return truncate(iv, 70)
  const role = settings.targetRole.trim()
  return role ? `${role} — latihan` : 'Sesi latihan'
}

function buildSessionRecord(state: EngineState, settings: Settings, endedAt: number): SessionRecord {
  return {
    id: state.sessionId || uid(),
    title: sessionTitle(state, settings),
    startedAt: state.startedAt || endedAt,
    endedAt,
    role: settings.targetRole.trim() || 'Wawancara umum',
    mode: state.demo ? 'demo' : 'live',
    providerLabel: state.demo ? 'Mode demo' : providerLabel(settings),
    transcript: state.lines
      .filter((l) => l.final)
      .map((l) => ({ id: l.id, speaker: l.speaker, text: l.text, ts: l.ts, final: true })),
    qa: state.qa.map((a) => ({ ...a }))
  }
}

const CODING_RE =
  /\b(code|implement|implementasi|implementasikan|write (a |an )?(function|class|method|program|query|script|component|api)|algorithm|algoritma|complexity|kompleksitas|big[- ]?o|data structure|struktur data|leetcode|system design|desain sistem|design (a|an) .*(rate limiter|ratelimiter|url shortener|api|cache|queue|system|service|pipeline)|rate limiter|pembatas laju|sql query|kueri sql|regex|debug|refactor|faktorkan ulang|kode|skrip|komponen|rancang|merancang|tulis (fungsi|kode|program|algoritma|query)|buatkan (fungsi|kode|program|algoritma)|selesaikan (tugas|soal)|cache|lru|two sum|debounce)\b/i

export function looksLikeCoding(text: string): boolean {
  return CODING_RE.test(text)
}

type DemoInterval = { kind: 'interval'; id: number }
type DemoTimeout = { kind: 'timeout'; id: number }
type DemoTimer = DemoInterval | DemoTimeout

export interface UseLiveSessionOptions {
  settings: Settings
  profile: CareerProfile
  llmReady: boolean
  onSaved?: () => void
}

export interface LiveSessionApi {
  state: EngineState
  snapshot: LiveSnapshot
  start: () => void
  stop: () => void
  answerNow: () => void
  setMode: (mode: AnswerMode) => void
  submitTyped: (text: string) => void
  captureScreen: () => Promise<void>
  playDemo: () => void
  stopDemo: () => void
  nextDemoQuestion: () => void
  refreshDevices: (warmUp?: boolean) => Promise<void>
  setInputKind: (kind: 'system' | 'device') => void
  setDeviceId: (deviceId: string) => void
  setMicEnabled: (enabled: boolean) => void
  selectAnswer: (id: string) => void
  clearError: () => void
}

