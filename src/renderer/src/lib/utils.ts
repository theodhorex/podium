import {
  GEMINI_API_MODELS,
  GEMINI_CLI_MODELS,
  GPT_API_MODELS,
  GPT_CLI_MODELS,
  OPENCODE_MODELS,
  modelShortLabel
} from '../../../shared/models'
import type { AiProvider, LlmProviderStatus, Settings } from '../../../shared/types'
import { DEFAULT_SETTINGS } from '../../../shared/types'

export function uid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
}

export function formatDate(ts: number): string {
  try {
    return new Intl.DateTimeFormat('id-ID', { month: 'short', day: 'numeric', year: 'numeric' }).format(
      new Date(ts)
    )
  } catch {
    return new Date(ts).toLocaleDateString()
  }
}

export function formatDateTime(ts: number): string {
  try {
    const time = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(
      new Date(ts)
    )
    return `${formatDate(ts)} · ${time}`
  } catch {
    return new Date(ts).toLocaleString()
  }
}

export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  if (s < 60) return `${s} dtk`
  const m = Math.floor(s / 60)
  const r = s % 60
  return r ? `${m} mnt ${r} dtk` : `${m} mnt`
}

export function truncate(text: string, max: number): string {
  const t = text.trim()
  if (t.length <= max) return t
  return `${t.slice(0, Math.max(1, max - 1)).trimEnd()}…`
}

export function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export function parseGlanceLines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .map((line) =>
      line
        .replace(/^[-*•]\s*/, '')
        .replace(/^\d+[.)]\s*/, '')
        .trim()
    )
    .filter((line) => line.length > 0)
}

export function providerDisplayName(provider: AiProvider): string {
  if (provider === 'gemini') return 'Google Gemini'
  if (provider === 'openai') return 'GPT / OpenAI'
  return 'OpenCode'
}

export function providerLabel(settings: Settings): string {
  if (settings.provider === 'gemini') {
    const viaApi = settings.geminiApiKey.trim().length > 0
    const short = viaApi
      ? modelShortLabel(
          GEMINI_API_MODELS,
          settings.geminiModel,
          modelShortLabel(GEMINI_API_MODELS, DEFAULT_SETTINGS.geminiModel)
        )
      : modelShortLabel(
          GEMINI_CLI_MODELS,
          settings.geminiCliModel,
          modelShortLabel(GEMINI_CLI_MODELS, DEFAULT_SETTINGS.geminiCliModel)
        )
    return `Gemini · ${truncate(short, 28)}`
  }
  if (settings.provider === 'openai') {
    const viaApi = settings.openaiApiKey.trim().length > 0
    const short = viaApi
      ? modelShortLabel(
          GPT_API_MODELS,
          settings.openaiModel,
          modelShortLabel(GPT_API_MODELS, DEFAULT_SETTINGS.openaiModel)
        )
      : modelShortLabel(
          GPT_CLI_MODELS,
          settings.openaiCliModel,
          modelShortLabel(GPT_CLI_MODELS, DEFAULT_SETTINGS.openaiCliModel)
        )
    return `GPT · ${truncate(short, 28)}`
  }
  return `OpenCode · ${truncate(
    modelShortLabel(
      OPENCODE_MODELS,
      settings.opencodeModel,
      modelShortLabel(OPENCODE_MODELS, DEFAULT_SETTINGS.opencodeModel)
    ),
    28
  )}`
}

export function providerStatusLabel(status: LlmProviderStatus | null | undefined): string {
  if (!status) return 'Memeriksa…'
  if (!status.ready) return 'Tidak tersedia'
  return status.via === 'api' ? 'Siap · kunci API' : 'Siap · CLI laptop'
}

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}

export function formatHotkey(accel: string, platform: string): string {
  const raw = (accel || '').trim()
  if (!raw) return '—'
  const parts = raw.split('+').map((p) => p.trim())
  if (platform === 'darwin') {
    const map: Record<string, string> = {
      CommandOrControl: '⌘',
      Command: '⌘',
      Cmd: '⌘',
      Control: '⌃',
      Ctrl: '⌃',
      Shift: '⇧',
      Alt: '⌥',
      Option: '⌥'
    }
    return parts.map((p) => map[p] ?? p.toUpperCase()).join('')
  }
  return parts
    .map((p) => {
      if (p === 'CommandOrControl' || p === 'Control' || p === 'CmdOrCtrl') return 'Ctrl'
      if (p === 'Command' || p === 'Cmd') return 'Win'
      if (p === 'Option') return 'Alt'
      return p.length === 1 ? p.toUpperCase() : p
    })
    .join(' + ')
}

export function splitTags(text: string): string[] {
  return text
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
}

export function splitLines(text: string): string[] {
  return text
    .split(/\n/)
    .map((s) => s.replace(/^\s*[-*•]\s*/, '').trim())
    .filter(Boolean)
}
