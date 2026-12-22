import WebSocket from 'ws'
import type { SttEvent, SttSource, SttStartOptions } from '../../shared/types'
import { getSettings } from '../store'

interface Session {
  source: SttSource
  ws: WebSocket | null
  opts: SttStartOptions
  active: boolean
  closing: boolean
  keepAlive?: NodeJS.Timeout
  reconnectTimer?: NodeJS.Timeout
  attempts: number
  apiKey: string
  fatal: boolean
}

const sessions = new Map<SttSource, Session>()
let emit: (ev: SttEvent) => void = () => {}

export function setSttEmitter(fn: (ev: SttEvent) => void): void {
  emit = fn
}

function cleanupTimers(s: Session): void {
  if (s.keepAlive) {
    clearInterval(s.keepAlive)
    s.keepAlive = undefined
  }
  if (s.reconnectTimer) {
    clearTimeout(s.reconnectTimer)
    s.reconnectTimer = undefined
  }
}

function connect(s: Session): void {
  if (!s.active || s.closing) return
  const params = new URLSearchParams({
    model: s.opts.model || 'nova-3',
    language: s.opts.language || 'multi',
    smart_format: 'true',
    interim_results: 'true',
    punctuate: 'true',
    vad_events: 'true',
    endpointing: '300',
    utterance_end_ms: '1200',
    encoding: 'linear16',
    sample_rate: String(s.opts.sampleRate || 16000),
    channels: '1'
  })

  emit({
    kind: 'status',
    source: s.source,
    state: s.attempts > 0 ? 'reconnecting' : 'connecting'
  })

  const ws = new WebSocket(`wss://api.deepgram.com/v1/listen?${params.toString()}`, {
    headers: { Authorization: `Token ${s.apiKey}` }
  })
  s.ws = ws

  ws.on('open', () => {
    if (s.ws !== ws) return
    s.attempts = 0
    emit({ kind: 'status', source: s.source, state: 'connected' })
    s.keepAlive = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ type: 'KeepAlive' }))
        } catch {
          /* socket closing */
        }
      }
    }, 7000)
  })

  ws.on('message', (raw) => {
    if (s.ws !== ws) return
    handleMessage(s, ws, raw)
  })

  ws.on('error', (err) => {
    if (s.ws !== ws) return
    // The close handler decides whether to reconnect; just surface the reason.
    emit({
      kind: 'status',
      source: s.source,
      state: s.active && !s.closing ? 'reconnecting' : 'error',
      message: err.message
    })
  })

  ws.on('close', (code, reasonBuf) => {
    if (s.ws !== ws) return
    cleanupTimers(s)
    s.ws = null
    if (!s.active || s.closing || s.fatal) return
    const reason = reasonBuf?.toString?.() || ''
    s.attempts += 1
    if (s.attempts > 4) {
      s.active = false
      emit({
        kind: 'status',
        source: s.source,
        state: 'error',
        message: `Koneksi speech-to-text ditutup (kode ${code}${reason ? `: ${reason}` : ''}). Periksa kunci Deepgram dan model di Pengaturan.`
      })
      return
    }
    const delay = Math.min(600 * 2 ** (s.attempts - 1), 5000)
    emit({
      kind: 'status',
      source: s.source,
      state: 'reconnecting',
      message: `Koneksi terputus (kode ${code}${reason ? `: ${reason}` : ''}), menyambung ulang…`
    })
    s.reconnectTimer = setTimeout(() => {
      s.reconnectTimer = undefined
      connect(s)
    }, delay)
  })
}

function handleMessage(s: Session, ws: WebSocket, raw: WebSocket.RawData): void {
  let msg: any
  try {
    const text = Array.isArray(raw)
      ? Buffer.concat(raw as Buffer[]).toString('utf8')
      : raw instanceof ArrayBuffer
        ? Buffer.from(raw).toString('utf8')
        : Buffer.isBuffer(raw)
          ? raw.toString('utf8')
          : Buffer.concat(raw as Buffer[]).toString('utf8')
    msg = JSON.parse(text)
  } catch {
    return
  }

  if (msg.type === 'Results') {
    const alt = msg.channel?.alternatives?.[0]
    const transcript: string = typeof alt?.transcript === 'string' ? alt.transcript.trim() : ''
    if (!transcript) return
    emit({
      kind: 'transcript',
      source: s.source,
      text: transcript,
      isFinal: Boolean(msg.is_final),
      speechFinal: Boolean(msg.speech_final)
    })
    return
  }

  if (msg.type === 'UtteranceEnd') {
    emit({ kind: 'utterance_end', source: s.source })
    return
  }

  if (msg.type === 'Error') {
    const message = String(msg.message || msg.description || 'Kesalahan speech-to-text')
    s.fatal = true
    s.active = false
    emit({ kind: 'status', source: s.source, state: 'error', message })
    try {
      ws.close()
    } catch {
      /* ignore */
    }
  }
}

