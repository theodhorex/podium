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
import { demoAnswer, demoCoding, demoGlance, detectQuestionLang, getDemoScript } from './demo'
import { makeT } from './i18n'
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
  if (!state.active) return state.savedAt ? 'Tersimpan' : 'Siaga'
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
  const t = makeT(settings.uiLanguage)
  return role ? t('{role} — latihan', { role }) : t('Sesi latihan')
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

export function useLiveSession(opts: UseLiveSessionOptions): LiveSessionApi {
  const [state, rawDispatch] = useReducer(reducer, undefined, makeInitialState)
  const stateRef = useRef<EngineState>(state)
  const settingsRef = useRef(opts.settings)
  const profileRef = useRef(opts.profile)
  const llmReadyRef = useRef(opts.llmReady)
  const onSavedRef = useRef(opts.onSaved)
  settingsRef.current = opts.settings
  profileRef.current = opts.profile
  llmReadyRef.current = opts.llmReady
  onSavedRef.current = opts.onSaved

  const dispatch = useCallback((action: EngineAction) => {
    stateRef.current = reducer(stateRef.current, action)
    rawDispatch(action)
  }, [])

  const answerRequestsRef = useRef<{ answerId: string; glanceId: string } | null>(null)
  const demoTimersRef = useRef<Map<string, DemoTimer>>(new Map())
  const captureStopsRef = useRef<{ interviewer: CaptureHandle | null; candidate: CaptureHandle | null }>({
    interviewer: null,
    candidate: null
  })
  const captureTokenRef = useRef(0)
  const pendingQuestionRef = useRef('')
  const pendingTimerRef = useRef<number | null>(null)
  const lastAutoAnsweredRef = useRef('')
  const lastInterviewerTextRef = useRef('')
  const capturingShotRef = useRef(false)
  const toastErrorRef = useRef<(message: string | null) => void>(() => undefined)

  // ---- demo simulated streaming -------------------------------------------
  const handleLlmEvent = (ev: LlmStreamEvent): void => {
    const pending = answerRequestsRef.current
    if (!pending) return
    if (ev.requestId === pending.answerId) {
      if (ev.type === 'delta' && ev.text) dispatch({ type: 'ANSWER_DELTA', text: ev.text })
      else if (ev.type === 'done') dispatch({ type: 'ANSWER_DONE' })
      else if (ev.type === 'error')
        dispatch({
          type: 'ANSWER_ERROR',
          message: ev.message || makeT(settingsRef.current.uiLanguage)('Permintaan AI gagal.')
        })
    } else if (ev.requestId === pending.glanceId) {
      if (ev.type === 'delta' && ev.text) dispatch({ type: 'GLANCE_DELTA', text: ev.text })
      else if (ev.type === 'done') dispatch({ type: 'GLANCE_DONE' })
      else if (ev.type === 'error') dispatch({ type: 'GLANCE_ERROR' })
    }
  }
  const handleLlmEventRef = useRef(handleLlmEvent)
  handleLlmEventRef.current = handleLlmEvent

  const abortOne = (requestId: string): void => {
    const timer = demoTimersRef.current.get(requestId)
    if (timer) {
      if (timer.kind === 'interval') window.clearInterval(timer.id)
      else window.clearTimeout(timer.id)
      demoTimersRef.current.delete(requestId)
      return
    }
    try {
      window.podium.llm.abort(requestId)
    } catch {
      /* ignore */
    }
  }

  const cancelPending = (): void => {
    const pending = answerRequestsRef.current
    answerRequestsRef.current = null
    if (pending) {
      abortOne(pending.answerId)
      abortOne(pending.glanceId)
    }
    for (const [id, timer] of demoTimersRef.current) {
      if (timer.kind === 'interval') window.clearInterval(timer.id)
      else window.clearTimeout(timer.id)
      demoTimersRef.current.delete(id)
    }
  }

  const startDemoStream = (requestId: string, fullText: string): void => {
    const tokens = fullText.match(/\S+\s*/g) ?? [fullText]
    const perTick = Math.max(1, Math.ceil(tokens.length / 110))
    let index = 0
    const id = window.setInterval(() => {
      if (!stateRef.current.active) {
        window.clearInterval(id)
        demoTimersRef.current.delete(requestId)
        return
      }
      if (index >= tokens.length) {
        window.clearInterval(id)
        demoTimersRef.current.delete(requestId)
        handleLlmEventRef.current({ requestId, type: 'done' })
        return
      }
      const chunk = tokens.slice(index, index + perTick).join('')
      index += perTick
      handleLlmEventRef.current({ requestId, type: 'delta', text: chunk })
    }, 24)
    demoTimersRef.current.set(requestId, { kind: 'interval', id })
  }
  const startDemoStreamRef = useRef(startDemoStream)
  startDemoStreamRef.current = startDemoStream

  const pushStreamError = (requestId: string, message: string): void => {
    handleLlmEventRef.current({ requestId, type: 'error', message })
  }

  // ---- asking the copilot -------------------------------------------------
  interface RequestAnswerOptions {
    source: AnswerRecord['source']
    coding?: boolean
    imageDataUrl?: string
    lineText?: string
    demoIndex?: number
  }

  const requestAnswer = (rawQuestion: string, options: RequestAnswerOptions): void => {
    const st = stateRef.current
    if (!st.active) return
    const t = makeT(settingsRef.current.uiLanguage)
    const coding = Boolean(options.coding)
    const question =
      (rawQuestion || '').trim() || (coding ? t('Selesaikan tugas koding yang tampil di layar.') : '')
    if (!question) {
      toastErrorRef.current(t('Belum ada pertanyaan — tunggu pewawancara atau ketik di bawah.'))
      return
    }
    cancelPending()
    const settings = settingsRef.current
    const profile = profileRef.current
    const id = uid()
    const line: TranscriptEntry | undefined = options.lineText
      ? {
          id: uid(),
          speaker: options.source === 'screen' ? 'system' : 'interviewer',
          text: options.lineText,
          ts: Date.now(),
          final: true
        }
      : undefined
    dispatch({
      type: 'ASK',
      id,
      question,
      coding,
      source: options.source,
      line,
      demoIndex: options.demoIndex
    })

    const history = stateRef.current.lines
      .filter((l) => l.final)
      .map((l) => ({ ...l, final: true }))
    const answerId = `ans-${id}`
    const glanceId = `gl-${id}`
    answerRequestsRef.current = { answerId, glanceId }

    if (st.demo) {
      const lang = detectQuestionLang(question, settings)
      const full = coding ? demoCoding(question, lang) : demoAnswer(question, profile, settings)
      const glance = demoGlance(question, profile, settings)
      startDemoStreamRef.current(answerId, full)
      startDemoStreamRef.current(glanceId, glance)
      return
    }

    const input = { profile, settings, history, question }
    if (coding) {
      const prompt = buildCodingPrompt({ ...input, hasImage: Boolean(options.imageDataUrl) })
      void window.podium.llm
        .stream({
          requestId: answerId,
          task: 'coding',
          system: prompt.system,
          user: prompt.user,
          imageDataUrl: options.imageDataUrl,
          temperature: 0.3,
          maxOutputTokens: 1600
        })
        .then((res) => {
          if (!res.ok) pushStreamError(answerId, (res.error && t(res.error)) || t('Tidak dapat memulai permintaan AI.'))
        })
        .catch((err) => pushStreamError(answerId, errorText(err)))
    } else {
      const prompt = buildAnswerPrompt(input)
      void window.podium.llm
        .stream({
          requestId: answerId,
          task: 'answer',
          system: prompt.system,
          user: prompt.user,
          temperature: 0.65,
          maxOutputTokens: 800
        })
        .then((res) => {
          if (!res.ok) pushStreamError(answerId, (res.error && t(res.error)) || t('Tidak dapat memulai permintaan AI.'))
        })
        .catch((err) => pushStreamError(answerId, errorText(err)))
    }
    const glancePrompt = buildGlancePrompt(input)
    void window.podium.llm
      .stream({
        requestId: glanceId,
        task: 'glance',
        system: glancePrompt.system,
        user: glancePrompt.user,
        temperature: 0.4,
        maxOutputTokens: 260
      })
      .then((res) => {
        if (!res.ok) pushStreamError(glanceId, (res.error && t(res.error)) || t('Tidak dapat memulai permintaan AI.'))
      })
      .catch((err) => pushStreamError(glanceId, errorText(err)))
  }
  const requestAnswerRef = useRef(requestAnswer)
  requestAnswerRef.current = requestAnswer

  // ---- audio capture + STT (live mode) ------------------------------------
  const runCapture = async (): Promise<void> => {
    const token = ++captureTokenRef.current
    const settings = settingsRef.current
    const t = makeT(settings.uiLanguage)
    const isStale = (): boolean => token !== captureTokenRef.current || !stateRef.current.active

    if (!settings.deepgramApiKey.trim()) {
      dispatch({
        type: 'ERROR',
        message: t(
          'Tambahkan kunci API Deepgram di Pengaturan → Speech-to-text untuk menangkap audio. Anda tetap bisa mengetik pertanyaan di bawah.'
        )
      })
      return
    }

    // Interviewer channel: system loopback or a chosen input device.
    let stream: MediaStream | null = null
    try {
      const st = stateRef.current
      if (st.inputKind === 'system') stream = await openSystemAudioStream()
      else if (st.deviceId) stream = await openDeviceStream(st.deviceId)
      else stream = await openMicStream()
      if (isStale() || !stream) {
        stream?.getTracks().forEach((t) => t.stop())
        return
      }
      const started = await window.podium.stt.start({
        source: 'interviewer',
        sampleRate: 16000,
        language: settings.sttLanguage,
        model: settings.sttModel
      })
      if (!started.ok) {
        throw new Error((started.error && t(started.error)) || t('Tidak dapat memulai transkripsi.'))
      }
      if (isStale()) {
        stream.getTracks().forEach((t) => t.stop())
        void window.podium.stt.stop('interviewer')
        return
      }
      const handle = await startStreamCapture(stream, {
        onChunk: (pcm) => window.podium.stt.audio('interviewer', pcm)
      })
      if (isStale()) {
        handle.stop()
        void window.podium.stt.stop('interviewer')
        return
      }
      captureStopsRef.current.interviewer = handle
      dispatch({ type: 'CAPTURE_STATE', source: 'interviewer', capturing: true })
    } catch (err) {
      stream?.getTracks().forEach((t) => t.stop())
      if (isStale()) return
      dispatch({ type: 'CAPTURE_STATE', source: 'interviewer', capturing: false })
      dispatch({
        type: 'ERROR',
        message: t('Audio pewawancara: {detail}', { detail: errorText(err) })
      })
    }

    if (isStale() || !stateRef.current.micEnabled) return

    // Candidate channel: microphone (optional context so the AI knows what was already said).
    let mic: MediaStream | null = null
    try {
      mic = await openMicStream()
      if (isStale()) {
        mic.getTracks().forEach((t) => t.stop())
        return
      }
      const started = await window.podium.stt.start({
        source: 'candidate',
        sampleRate: 16000,
        language: settings.sttLanguage,
        model: settings.sttModel
      })
      if (!started.ok) {
        throw new Error((started.error && t(started.error)) || t('Tidak dapat memulai transkripsi.'))
      }
      if (isStale()) {
        mic.getTracks().forEach((t) => t.stop())
        void window.podium.stt.stop('candidate')
        return
      }
      const handle = await startStreamCapture(mic, {
        onChunk: (pcm) => window.podium.stt.audio('candidate', pcm)
      })
      if (isStale()) {
        handle.stop()
        void window.podium.stt.stop('candidate')
        return
      }
      captureStopsRef.current.candidate = handle
      dispatch({ type: 'CAPTURE_STATE', source: 'candidate', capturing: true })
    } catch (err) {
      mic?.getTracks().forEach((t) => t.stop())
      if (isStale()) return
      dispatch({ type: 'CAPTURE_STATE', source: 'candidate', capturing: false })
      dispatch({
        type: 'ERROR',
        message: t(
          'Mikrofon tidak tersedia ({detail}). Audio pewawancara tetap aktif — Anda bisa mematikan mikrofon di panel audio.',
          { detail: errorText(err) }
        )
      })
    }
  }
  const runCaptureRef = useRef(runCapture)
  runCaptureRef.current = runCapture

  const stopCaptures = async (): Promise<void> => {
    captureTokenRef.current += 1
    const handles = captureStopsRef.current
    captureStopsRef.current = { interviewer: null, candidate: null }
    try {
      handles.interviewer?.stop()
    } catch {
      /* ignore */
    }
    try {
      handles.candidate?.stop()
    } catch {
      /* ignore */
    }
    try {
      await window.podium.stt.stopAll()
    } catch {
      /* ignore */
    }
  }
  const stopCapturesRef = useRef(stopCaptures)
  stopCapturesRef.current = stopCaptures

  const clearPendingQuestion = (): void => {
    if (pendingTimerRef.current) {
      window.clearTimeout(pendingTimerRef.current)
      pendingTimerRef.current = null
    }
    pendingQuestionRef.current = ''
  }

  const restartCapture = async (): Promise<void> => {
    const st = stateRef.current
    if (!st.active || st.demo) return
    clearPendingQuestion()
    await stopCapturesRef.current()
    if (!stateRef.current.active) return
    await runCaptureRef.current()
  }

  // ---- session lifecycle --------------------------------------------------
  const beginSession = (demo: boolean): void => {
    cancelPending()
    clearPendingQuestion()
    lastAutoAnsweredRef.current = ''
    lastInterviewerTextRef.current = ''
    dispatch({ type: 'START', demo, sessionId: uid(), startedAt: Date.now() })
    if (!demo) void runCaptureRef.current()
  }

  const askDemo = (index: number): void => {
    const item = getDemoScript(settingsRef.current.uiLanguage)[index]
    if (!item) return
    if (!stateRef.current.active || !stateRef.current.demo) return
    requestAnswerRef.current(item.question, {
      source: 'auto',
      coding: Boolean(item.coding),
      lineText: item.question,
      demoIndex: index
    })
  }
  const askDemoRef = useRef(askDemo)
  askDemoRef.current = askDemo

  const beginWithMode = (autoPlayDemo: boolean): void => {
    if (stateRef.current.active) return
    const s = settingsRef.current
    const demo = s.demoMode || !llmReadyRef.current
    beginSession(demo)
    if (demo && autoPlayDemo) {
      dispatch({ type: 'DEMO_PLAYING', playing: true })
      window.setTimeout(() => {
        const st = stateRef.current
        if (st.active && st.demo && st.demoPlaying && st.answer.status === 'idle' && !st.question) {
          askDemoRef.current(0)
        }
      }, 320)
    }
  }
  const beginWithModeRef = useRef(beginWithMode)
  beginWithModeRef.current = beginWithMode

  const start = (): void => beginWithModeRef.current(true)

  const persist = async (final: boolean): Promise<void> => {
    const st = stateRef.current
    if (!st.sessionId || !st.startedAt) return
    const hasTranscript = st.lines.some((l) => l.final)
    if (st.qa.length === 0 && !hasTranscript) return
    const record = buildSessionRecord(st, settingsRef.current, Date.now())
    try {
      await window.podium.sessions.save(record)
      if (final) {
        dispatch({ type: 'SAVED', savedAt: Date.now() })
        onSavedRef.current?.()
      }
    } catch (err) {
      if (final) {
        const t = makeT(settingsRef.current.uiLanguage)
        dispatch({ type: 'ERROR', message: t('Gagal menyimpan sesi: {detail}', { detail: errorText(err) }) })
      }
    }
  }
  const persistRef = useRef(persist)
  persistRef.current = persist

  const stopSession = (): void => {
    const st = stateRef.current
    if (!st.active) return
    cancelPending()
    clearPendingQuestion()
    if (st.startedAt) {
      dispatch({ type: 'TICK', elapsedSec: Math.max(0, Math.floor((Date.now() - st.startedAt) / 1000)) })
    }
    dispatch({ type: 'STOP' })
    void stopCapturesRef.current()
    void persistRef.current(true)
  }
  const stopSessionRef = useRef(stopSession)
  stopSessionRef.current = stopSession
  const stop = (): void => stopSessionRef.current()

  const playDemo = (): void => {
    const st = stateRef.current
    if (!st.active) {
      start()
      return
    }
    if (!st.demo) return
    const scriptLength = getDemoScript(settingsRef.current.uiLanguage).length
    if (st.demoIndex < 0 || st.demoIndex + 1 >= scriptLength) {
      dispatch({ type: 'DEMO_PLAYING', playing: true })
      askDemoRef.current(0)
      return
    }
    dispatch({ type: 'DEMO_PLAYING', playing: true })
    if (st.answer.status === 'idle' || st.answer.status === 'error') {
      askDemoRef.current(st.demoIndex)
    }
  }
  const playDemoRef = useRef(playDemo)
  playDemoRef.current = playDemo

  const stopDemo = (): void => {
    if (!stateRef.current.demoPlaying) return
    dispatch({ type: 'DEMO_PLAYING', playing: false })
  }

  const nextDemoQuestion = (): void => {
    const st = stateRef.current
    if (!st.active) {
      // Starting from the overlay's "Next demo" behaves like starting the demo.
      const s = settingsRef.current
      if (s.demoMode || !llmReadyRef.current) {
        beginSession(true)
        dispatch({ type: 'DEMO_PLAYING', playing: true })
        askDemoRef.current(0)
      } else {
        start()
      }
      return
    }
    if (!st.demo) return
    const scriptLength = getDemoScript(settingsRef.current.uiLanguage).length
    const next = st.demoIndex < 0 || st.demoIndex + 1 >= scriptLength ? 0 : st.demoIndex + 1
    askDemoRef.current(next)
  }
  const nextDemoQuestionRef = useRef(nextDemoQuestion)
  nextDemoQuestionRef.current = nextDemoQuestion

  const answerNow = (): void => {
    const st = stateRef.current
    const t = makeT(settingsRef.current.uiLanguage)
    if (!st.active) {
      toastErrorRef.current(t('Mulai sesi terlebih dahulu, lalu minta jawaban.'))
      return
    }
    const q = (st.question || lastInterviewerTextRef.current || '').trim()
    if (!q) {
      toastErrorRef.current(
        t('Belum ada pertanyaan yang terdeteksi — tunggu pewawancara atau ketik di bawah.')
      )
      return
    }
    if (st.demo && st.demoPlaying) dispatch({ type: 'DEMO_PLAYING', playing: false })
    const coding = st.question.trim() === q ? st.questionCoding : looksLikeCoding(q)
    requestAnswerRef.current(q, { source: 'manual', coding })
  }
  const answerNowRef = useRef(answerNow)
  answerNowRef.current = answerNow

  const submitTyped = (raw: string): void => {
    const text = raw.trim()
    if (!text) return
    if (!stateRef.current.active) beginWithModeRef.current(false)
    const st = stateRef.current
    if (!st.active) return
    if (st.demo && st.demoPlaying) dispatch({ type: 'DEMO_PLAYING', playing: false })
    lastAutoAnsweredRef.current = ''
    requestAnswerRef.current(text, {
      source: 'typed',
      coding: looksLikeCoding(text),
      lineText: text,
      demoIndex: st.demo ? -1 : undefined
    })
  }
  const submitTypedRef = useRef(submitTyped)
  submitTypedRef.current = submitTyped

  const captureScreen = async (): Promise<void> => {
    if (capturingShotRef.current) return
    capturingShotRef.current = true
    const t = makeT(settingsRef.current.uiLanguage)
    try {
      if (!stateRef.current.active) beginWithModeRef.current(false)
      const res = await window.podium.capture.screenshot()
      if (!res.ok) {
        toastErrorRef.current(t(res.error))
        return
      }
      const st = stateRef.current
      if (!st.active) return
      if (st.demo) dispatch({ type: 'DEMO_PLAYING', playing: false, resetIndex: true })
      // A screenshot is a coding task on its own: only keep the current question
      // when it was already a coding question, otherwise replace it so the stage
      // never shows a stale behavioural question next to a code solution.
      const existing = st.question.trim()
      const reuseQuestion = Boolean(existing) && st.questionCoding
      const q = reuseQuestion ? existing : t('Selesaikan tugas koding yang tampil di layar.')
      const lineText = reuseQuestion
        ? t('Tangkapan layar · {question}', { question: existing })
        : t('Tangkapan layar dibagikan — selesaikan tugas di layar.')
      requestAnswerRef.current(q, {
        source: 'screen',
        coding: true,
        imageDataUrl: res.dataUrl,
        lineText,
        demoIndex: st.demo ? -1 : undefined
      })
    } catch (err) {
      toastErrorRef.current(t('Tangkap layar gagal: {detail}', { detail: errorText(err) }))
    } finally {
      capturingShotRef.current = false
    }
  }
  const captureScreenRef = useRef(captureScreen)
  captureScreenRef.current = captureScreen

  const setMode = (mode: AnswerMode): void => dispatch({ type: 'SET_MODE', mode })
  const selectAnswer = (id: string): void => dispatch({ type: 'SELECT_ANSWER', id })
  const clearError = (): void => dispatch({ type: 'ERROR', message: null })

  const refreshDevices = async (warmUp = false): Promise<void> => {
    const devices = await listAudioInputs(warmUp)
    const t = makeT(settingsRef.current.uiLanguage)
    dispatch({
      type: 'DEVICES',
      devices: devices.map((d, i) => ({
        deviceId: d.deviceId,
        label: d.label || t('Input audio {n}', { n: i + 1 })
      }))
    })
  }

  const setInputKind = (kind: 'system' | 'device'): void => {
    dispatch({ type: 'SET_INPUT', kind })
    if (stateRef.current.active && !stateRef.current.demo) void restartCapture()
  }

  const setDeviceId = (deviceId: string): void => {
    dispatch({ type: 'SET_INPUT', kind: 'device', deviceId })
    if (stateRef.current.active && !stateRef.current.demo) void restartCapture()
  }

  const setMicEnabled = (enabled: boolean): void => {
    dispatch({ type: 'SET_MIC', enabled })
    if (stateRef.current.active && !stateRef.current.demo) void restartCapture()
  }

  // ---- STT events ---------------------------------------------------------
  const handleSttEvent = (ev: SttEvent): void => {
    if (ev.kind === 'status') {
      dispatch({ type: 'STT_STATUS', source: ev.source, state: ev.state, message: ev.message })
      if (ev.state === 'error' && ev.source === 'interviewer' && ev.message) {
        dispatch({ type: 'ERROR', message: makeT(settingsRef.current.uiLanguage)(ev.message) })
      }
      return
    }
    if (ev.kind !== 'transcript') return
    const text = ev.text.trim()
    if (!text) return
    dispatch({ type: 'STT_TRANSCRIPT', source: ev.source, text, final: ev.isFinal })
    if (ev.source !== 'interviewer' || !ev.isFinal) return
    const st = stateRef.current
    if (!st.active || st.demo) return
    lastInterviewerTextRef.current = text
    const prev = pendingQuestionRef.current
    const combined = (prev ? `${prev} ${text}` : text).trim().slice(-700)
    pendingQuestionRef.current = combined
    if (pendingTimerRef.current) window.clearTimeout(pendingTimerRef.current)
    pendingTimerRef.current = window.setTimeout(() => {
      pendingTimerRef.current = null
      const now = stateRef.current
      if (!now.active || now.demo) return
      if (!settingsRef.current.autoAnswer) return
      const q = pendingQuestionRef.current.trim()
      if (!q || !looksLikeQuestion(q)) return
      if (lastAutoAnsweredRef.current === q) return
      lastAutoAnsweredRef.current = q
      pendingQuestionRef.current = ''
      requestAnswerRef.current(q, { source: 'auto', coding: looksLikeCoding(q) })
    }, 450)
  }
  const handleSttEventRef = useRef(handleSttEvent)
  handleSttEventRef.current = handleSttEvent

  const handleOverlayAction = (action: LiveAction): void => {
    switch (action.type) {
      case 'start-session':
        start()
        break
      case 'play-demo':
        playDemoRef.current()
        break
      case 'pause-demo':
        stopDemo()
        break
      case 'answer-now':
        answerNowRef.current()
        break
      case 'set-mode':
        dispatch({ type: 'SET_MODE', mode: action.mode })
        break
      case 'capture-screen':
        void captureScreenRef.current()
        break
      case 'stop-session':
        stopSessionRef.current()
        break
      case 'next-demo':
        nextDemoQuestionRef.current()
        break
      default:
        break
    }
  }
  const handleOverlayActionRef = useRef(handleOverlayAction)
  handleOverlayActionRef.current = handleOverlayAction

  // ---- snapshot publishing ------------------------------------------------
  const snapshot = useMemo(() => buildSnapshot(state), [state])
  const snapshotRef = useRef<LiveSnapshot>(EMPTY_SNAPSHOT)

  useEffect(() => {
    snapshotRef.current = snapshot
    try {
      window.podium.live.publish(snapshot)
    } catch {
      /* preload not ready (e.g. plain browser preview) */
    }
  }, [snapshot])

  // ---- subscriptions ------------------------------------------------------
  const cancelPendingRef = useRef(cancelPending)
  cancelPendingRef.current = cancelPending
  const clearPendingRef = useRef(clearPendingQuestion)
  clearPendingRef.current = clearPendingQuestion

  useEffect(() => {
    const offLlm = window.podium.llm.onEvent((ev) => handleLlmEventRef.current(ev))
    const offStt = window.podium.stt.onEvent((ev) => handleSttEventRef.current(ev))
    const offAction = window.podium.live.onAction((action) => handleOverlayActionRef.current(action))
    const offHotkeys = window.podium.hotkeys.on((action) => {
      if (action === 'answer-now') answerNowRef.current()
      else if (action === 'screenshot') void captureScreenRef.current()
    })
    return () => {
      offLlm()
      offStt()
      offAction()
      offHotkeys()
      cancelPendingRef.current()
      clearPendingRef.current()
      void stopCapturesRef.current()
    }
  }, [])

  // ---- elapsed timer ------------------------------------------------------
  useEffect(() => {
    if (!state.active || !state.startedAt) return
    const startedAt = state.startedAt
    const tick = (): void => {
      dispatch({ type: 'TICK', elapsedSec: Math.max(0, Math.floor((Date.now() - startedAt) / 1000)) })
    }
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [state.active, state.startedAt])

  // ---- auto-save (debounced) ---------------------------------------------
  useEffect(() => {
    if (!state.active) return
    const id = window.setTimeout(() => {
      void persistRef.current(false)
    }, 1400)
    return () => window.clearTimeout(id)
  }, [state.active, state.lines, state.qa, state.answer.text, state.startedAt])

  // ---- demo auto-advance --------------------------------------------------
  useEffect(() => {
    if (!state.active || !state.demo || !state.demoPlaying) return
    if (state.answer.status !== 'done') return
    const id = window.setTimeout(() => {
      const st = stateRef.current
      if (!st.active || !st.demo || !st.demoPlaying) return
      const next = st.demoIndex + 1
      if (next >= getDemoScript(settingsRef.current.uiLanguage).length) {
        dispatch({ type: 'DEMO_PLAYING', playing: false })
      } else {
        askDemoRef.current(next)
      }
    }, 1800)
    return () => window.clearTimeout(id)
  }, [state.active, state.demo, state.demoPlaying, state.answer.status, state.demoIndex])

  // ---- audio devices (initial, without permission prompt) -----------------
  useEffect(() => {
    void refreshDevicesRef.current(false)
  }, [])
  const refreshDevicesRef = useRef(refreshDevices)
  refreshDevicesRef.current = refreshDevices

  // Expose a setter so App can surface transient errors (e.g. missing key) in its toast.
  const showError = useCallback((message: string | null) => {
    dispatch({ type: 'ERROR', message })
  }, [])
  toastErrorRef.current = showError

  return {
    state,
    snapshot,
    start,
    stop,
    answerNow,
    setMode,
    submitTyped,
    captureScreen,
    playDemo,
    stopDemo,
    nextDemoQuestion,
    refreshDevices,
    setInputKind,
    setDeviceId,
    setMicEnabled,
    selectAnswer,
    clearError
  }
}
