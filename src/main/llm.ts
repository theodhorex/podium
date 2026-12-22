import { ipcMain } from 'electron'
import { spawn } from 'node:child_process'
import {
  accessSync,
  chmodSync,
  constants,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { IPC } from '../shared/api'
import type {
  LlmProviderStatus,
  LlmProviderStatusMap,
  LlmStreamEvent,
  LlmStreamRequest,
  Settings
} from '../shared/types'
import { DEFAULT_SETTINGS } from '../shared/types'
import { getSettings } from './store'

const controllers = new Map<string, AbortController>()
const CLI_TIMEOUT_MS = 120_000

type Emit = (ev: LlmStreamEvent) => void
type DeltaFn = (text: string) => void

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

function extractApiError(body: string): string {
  try {
    const json = JSON.parse(body) as { error?: { message?: string } | string; message?: string }
    if (typeof json.error === 'string') return json.error
    if (json.error && typeof json.error === 'object' && json.error.message) return json.error.message
    if (json.message) return json.message
  } catch {
    /* not JSON */
  }
  return body.slice(0, 240) || 'Kesalahan tidak diketahui'
}

function pickError(value: unknown): string {
  if (typeof value === 'string') return value.trim()
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>
    for (const key of ['message', 'detail', 'description', 'response']) {
      if (typeof obj[key] === 'string' && (obj[key] as string).trim()) {
        return (obj[key] as string).trim()
      }
    }
    for (const key of ['error', 'data', 'cause']) {
      const nested = pickError(obj[key])
      if (nested) return nested
    }
  }
  return ''
}

/* ------------------------------------------------------------------ */
/* Provider readiness                                                  */
/* ------------------------------------------------------------------ */

function findExecutable(name: string): string | null {
  const dirs = [
    ...new Set(
      [
        ...(process.env.PATH || '').split(delimiter),
        join(homedir(), '.local', 'bin'),
        join(homedir(), '.bun', 'bin'),
        join(homedir(), 'bin'),
        '/usr/local/bin'
      ].filter(Boolean)
    )
  ]
  const exts = process.platform === 'win32' ? ['', '.exe', '.cmd', '.bat'] : ['']
  for (const dir of dirs) {
    for (const ext of exts) {
      const candidate = join(dir, name + ext)
      try {
        if (!statSync(candidate).isFile()) continue
        accessSync(candidate, constants.X_OK)
        return candidate
      } catch {
        /* keep looking */
      }
    }
  }
  return null
}

function codexAuthPath(): string {
  return join(homedir(), '.codex', 'auth.json')
}

export function getProviderStatus(override?: Partial<Settings>): LlmProviderStatusMap {
  const settings: Settings = { ...getSettings(), ...(override || {}) }
  const agy = findExecutable('agy')
  const codex = findExecutable('codex')
  const opencode = findExecutable('opencode')
  const codexLogin = existsSync(codexAuthPath())

  const gemini: LlmProviderStatus = settings.geminiApiKey.trim()
    ? {
        ready: true,
        via: 'api',
        detail: 'Kunci API Gemini tersimpan dan siap dipakai.'
      }
    : agy
      ? {
          ready: true,
          via: 'cli',
          detail: 'Memakai CLI Antigravity (agy) dengan login Google di laptop ini — tanpa kunci API.'
        }
      : {
          ready: false,
          via: 'none',
          detail:
            'Kunci API Gemini kosong dan CLI agy tidak ditemukan. Isi kunci API atau pasang CLI Antigravity (agy).'
        }

  const openai: LlmProviderStatus = settings.openaiApiKey.trim()
    ? {
        ready: true,
        via: 'api',
        detail: 'Kunci API GPT tersimpan dan siap dipakai.'
      }
    : codex && codexLogin
      ? {
          ready: true,
          via: 'cli',
          detail: 'Memakai CLI Codex dengan login ChatGPT di laptop ini — tanpa kunci API.'
        }
      : codex
        ? {
            ready: false,
            via: 'none',
            detail:
              'CLI codex ditemukan, tetapi belum login. Jalankan "codex login" di terminal atau isi kunci API.'
          }
        : {
            ready: false,
            via: 'none',
            detail:
              'Kunci API GPT kosong dan CLI codex tidak ditemukan. Isi kunci API atau pasang CLI Codex.'
          }

  const opencodeStatus: LlmProviderStatus = opencode
    ? {
        ready: true,
        via: 'cli',
        detail: 'Memakai CLI OpenCode di laptop ini — tanpa kunci API.'
      }
    : {
        ready: false,
        via: 'none',
        detail: 'CLI opencode tidak ditemukan di PATH. Pasang OpenCode atau pilih Gemini/GPT.'
      }

  return { gemini, openai, opencode: opencodeStatus }
}

