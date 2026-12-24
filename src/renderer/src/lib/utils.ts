import {
  GEMINI_API_MODELS,
  GEMINI_CLI_MODELS,
  GPT_API_MODELS,
  GPT_CLI_MODELS,
  OPENCODE_MODELS,
  modelShortLabel
} from '../../../shared/models'
import type { ModelOption } from '../../../shared/models'
import type { AiProvider, LlmProviderStatus, Settings, UiLanguage } from '../../../shared/types'
import { DEFAULT_SETTINGS } from '../../../shared/types'
import { localeCode, translate } from './i18n'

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

export function formatNumber(n: number, lang: UiLanguage = 'id'): string {
  try {
    return new Intl.NumberFormat(localeCode(lang)).format(n)
  } catch {
    return String(n)
  }
}

export function formatDate(ts: number, lang: UiLanguage = 'id'): string {
  if (!Number.isFinite(ts)) return ''
  try {
    return new Intl.DateTimeFormat(localeCode(lang), {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    }).format(new Date(ts))
  } catch {
    return new Date(ts).toLocaleDateString()
  }
}

export function formatDateTime(ts: number, lang: UiLanguage = 'id'): string {
  if (!Number.isFinite(ts)) return ''
  try {
    const time = new Intl.DateTimeFormat(localeCode(lang), {
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(ts))
    return `${formatDate(ts, lang)} · ${time}`
  } catch {
    return new Date(ts).toLocaleString()
  }
}

export function formatDuration(sec: number, lang: UiLanguage = 'id'): string {
  const s = Math.max(0, Math.round(sec))
  const en = lang === 'en'
  if (s < 60) return en ? `${s}s` : `${s} dtk`
  const m = Math.floor(s / 60)
  const r = s % 60
  if (en) return r ? `${m}m ${r}s` : `${m}m`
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

function localizedModelShort(
  options: ModelOption[],
  id: string,
  fallbackId: string,
  lang: UiLanguage
): string {
  const fallback = modelShortLabel(options, fallbackId)
  return translate(lang, modelShortLabel(options, id, fallback))
}

export function providerLabel(settings: Settings, lang: UiLanguage = 'id'): string {
  if (settings.provider === 'gemini') {
    const viaApi = settings.geminiApiKey.trim().length > 0
    const short = viaApi
      ? localizedModelShort(GEMINI_API_MODELS, settings.geminiModel, DEFAULT_SETTINGS.geminiModel, lang)
      : localizedModelShort(
          GEMINI_CLI_MODELS,
          settings.geminiCliModel,
          DEFAULT_SETTINGS.geminiCliModel,
          lang
        )
    return `Gemini · ${truncate(short, 28)}`
  }
  if (settings.provider === 'openai') {
    const viaApi = settings.openaiApiKey.trim().length > 0
    const short = viaApi
      ? localizedModelShort(GPT_API_MODELS, settings.openaiModel, DEFAULT_SETTINGS.openaiModel, lang)
      : localizedModelShort(
          GPT_CLI_MODELS,
          settings.openaiCliModel,
          DEFAULT_SETTINGS.openaiCliModel,
          lang
        )
    return `GPT · ${truncate(short, 28)}`
  }
  return `OpenCode · ${truncate(
    localizedModelShort(OPENCODE_MODELS, settings.opencodeModel, DEFAULT_SETTINGS.opencodeModel, lang),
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

export function initials(name: string, fallback = 'P'): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return fallback
  const letters = parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
  return letters || fallback
}
