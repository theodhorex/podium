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

/* ------------------------------------------------------------------ */
/* Shared CLI process runner                                           */
/* ------------------------------------------------------------------ */

interface CliOptions {
  label: string
  command: string
  args: string[]
  cwd: string
  env?: NodeJS.ProcessEnv
  stdin?: string
  signal: AbortSignal
  timeoutMs?: number
  timeoutMessage: string
  onLine?: (line: string) => void
}

interface CliResult {
  code: number | null
  stderr: string
}

function killProcessTree(child: ReturnType<typeof spawn>, sig: NodeJS.Signals): void {
  if (child.pid == null) return
  if (process.platform === 'win32') {
    try {
      spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
    } catch {
      /* best effort */
    }
    try {
      child.kill(sig)
    } catch {
      /* best effort */
    }
    return
  }
  try {
    process.kill(-child.pid, sig)
  } catch {
    try {
      child.kill(sig)
    } catch {
      /* already gone */
    }
  }
}

function runCli(opts: CliOptions): Promise<CliResult> {
  return new Promise<CliResult>((resolve, reject) => {
    if (opts.signal.aborted) {
      reject(new Error('Dibatalkan.'))
      return
    }

    let child: ReturnType<typeof spawn> | null = null
    let settled = false
    let stdoutBuffer = ''
    let stderr = ''
    let handlerError: unknown = null
    let timedOut = false
    let aborted = false
    let timer: ReturnType<typeof setTimeout> | null = null
    let killTimer: ReturnType<typeof setTimeout> | null = null

    const cleanup = (): void => {
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
      if (killTimer) {
        clearTimeout(killTimer)
        killTimer = null
      }
      opts.signal.removeEventListener('abort', onAbort)
    }

    const settle = (fn: () => void): void => {
      if (settled) return
      settled = true
      cleanup()
      fn()
    }

    const terminate = (): void => {
      if (!child) return
      killProcessTree(child, 'SIGTERM')
      killTimer = setTimeout(() => {
        if (child) killProcessTree(child, 'SIGKILL')
      }, 500)
    }

    const onAbort = (): void => {
      aborted = true
      terminate()
    }

    try {
      child = spawn(opts.command, opts.args, {
        cwd: opts.cwd,
        env: opts.env ?? process.env,
        shell: false,
        detached: process.platform !== 'win32',
        stdio: ['pipe', 'pipe', 'pipe']
      })
    } catch (err) {
      reject(new Error(`Gagal menjalankan ${opts.label}: ${errorMessage(err)}`))
      return
    }

    opts.signal.addEventListener('abort', onAbort, { once: true })
    timer = setTimeout(() => {
      timedOut = true
      terminate()
    }, opts.timeoutMs ?? CLI_TIMEOUT_MS)

    const handleLine = (line: string): void => {
      const clean = line.replace(/\r$/, '')
      if (!clean.trim() || !opts.onLine) return
      try {
        opts.onLine(clean)
      } catch (err) {
        handlerError = err
        terminate()
      }
    }

    child.stdout?.setEncoding('utf8')
    child.stderr?.setEncoding('utf8')

    child.stdout?.on('data', (chunk: string) => {
      stdoutBuffer += chunk
      let idx = stdoutBuffer.indexOf('\n')
      while (idx >= 0) {
        const line = stdoutBuffer.slice(0, idx)
        stdoutBuffer = stdoutBuffer.slice(idx + 1)
        handleLine(line)
        idx = stdoutBuffer.indexOf('\n')
      }
    })

    child.stderr?.on('data', (chunk: string) => {
      stderr = (stderr + chunk).slice(-4000)
    })

    child.on('error', (err) => {
      settle(() => reject(new Error(`Gagal menjalankan ${opts.label}: ${errorMessage(err)}`)))
    })

    child.on('close', (code) => {
      if (stdoutBuffer.trim()) handleLine(stdoutBuffer)
      if (handlerError) {
        settle(() => reject(handlerError))
        return
      }
      if (aborted) {
        settle(() => reject(new Error('Dibatalkan.')))
        return
      }
      if (timedOut) {
        settle(() => reject(new Error(opts.timeoutMessage)))
        return
      }
      settle(() => resolve({ code, stderr }))
    })

    if (child.stdin) {
      child.stdin.on('error', () => undefined)
      if (opts.stdin !== undefined) child.stdin.write(opts.stdin)
      child.stdin.end()
    }
  })
}

function cleanupDir(dir: string): void {
  try {
    rmSync(dir, { recursive: true, force: true })
  } catch {
    /* best effort */
  }
}

/* ------------------------------------------------------------------ */
/* CLI prompt & image helpers                                          */
/* ------------------------------------------------------------------ */

function buildCliPrompt(req: LlmStreamRequest, hasImage: boolean, imagePath?: string): string {
  let prompt = `${req.system}\n\n---\n\n${req.user}`
  if (req.json) {
    prompt += '\n\nReturn ONLY valid JSON (no markdown fences, no commentary).'
  }
  if (hasImage) {
    if (imagePath) {
      prompt += `\n\nA screenshot of the candidate's screen is saved at this local file path: ${imagePath}\nYou may inspect that single image file (and no other file) to answer the task.`
    } else {
      prompt += "\n\nA screenshot of the candidate's screen is attached to this request for you to inspect."
    }
  }
  prompt += `\n\nPodium CLI guardrail: You are acting as a text-only model behind a CLI wrapper. Do not run shell commands, create or edit files, browse the web, or call tools.${
    hasImage ? ' You may only read the supplied screenshot image.' : ''
  } Reply directly with the final answer.`
  return prompt
}

function writeScreenshot(dir: string, dataUrl: string): string {
  const match = /^data:([^;]+);base64,(.*)$/s.exec(dataUrl)
  if (!match) throw new Error('Data gambar yang dilampirkan ke permintaan tidak valid.')
  const mime = match[1].toLowerCase()
  const ext =
    mime.includes('jpeg') || mime.includes('jpg')
      ? '.jpg'
      : mime.includes('webp')
        ? '.webp'
        : mime.includes('gif')
          ? '.gif'
          : '.png'
  mkdirSync(dir, { recursive: true })
  const target = join(dir, `screenshot${ext}`)
  writeFileSync(target, Buffer.from(match[2], 'base64'))
  return target
}

function tailError(text: string, max = 700): string {
  const trimmed = text.trim()
  if (!trimmed) return ''
  return trimmed.length > max ? trimmed.slice(-max) : trimmed
}

/* ------------------------------------------------------------------ */
/* API backends                                                        */
/* ------------------------------------------------------------------ */

async function consumeSse(
  res: Response,
  signal: AbortSignal,
  onData: (data: string) => void
): Promise<void> {
  if (!res.body) throw new Error('Penyedia AI mengembalikan badan respons kosong.')
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  const handleLine = (raw: string): void => {
    const line = raw.replace(/\r$/, '')
    if (!line.startsWith('data:')) return
    const data = line.slice(5).trim()
    if (data) onData(data)
  }

  try {
    while (true) {
      if (signal.aborted) break
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let idx = buffer.indexOf('\n')
      while (idx >= 0) {
        handleLine(buffer.slice(0, idx))
        buffer = buffer.slice(idx + 1)
        idx = buffer.indexOf('\n')
      }
    }
    buffer += decoder.decode()
    if (buffer.trim()) {
      for (const line of buffer.split('\n')) handleLine(line)
    }
  } finally {
    try {
      await reader.cancel()
    } catch {
      /* already closed */
    }
  }
}

async function geminiStream(
  req: LlmStreamRequest,
  settings: Settings,
  signal: AbortSignal,
  onDelta: DeltaFn
): Promise<void> {
  const key = settings.geminiApiKey.trim()
  const model =
    (req.imageDataUrl ? settings.geminiVisionModel : settings.geminiModel).trim() ||
    DEFAULT_SETTINGS.geminiModel
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:streamGenerateContent?alt=sse`

  const parts: Array<Record<string, unknown>> = []
  if (req.imageDataUrl) {
    const match = /^data:([^;]+);base64,(.*)$/s.exec(req.imageDataUrl)
    if (!match) throw new Error('Data gambar yang dilampirkan ke permintaan tidak valid.')
    parts.push({ inlineData: { mimeType: match[1], data: match[2] } })
  }
  parts.push({ text: req.user })

  const generationConfig: Record<string, unknown> = {
    temperature: req.temperature ?? 0.6
  }
  if (req.maxOutputTokens) generationConfig.maxOutputTokens = req.maxOutputTokens
  if (req.json) generationConfig.responseMimeType = 'application/json'

  const res = await fetch(url, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': key
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: req.system }] },
      contents: [{ role: 'user', parts }],
      generationConfig
    })
  })

  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new Error(`Kesalahan Gemini (${res.status}): ${extractApiError(body)}`)
  }

  let produced = 0
  let blockReason = ''
  await consumeSse(res, signal, (data) => {
    if (data === '[DONE]') return
    let json: any
    try {
      json = JSON.parse(data)
    } catch {
      return
    }
    if (json.error) throw new Error(json.error.message || 'Kesalahan Gemini')
    if (json.promptFeedback?.blockReason) blockReason = String(json.promptFeedback.blockReason)
    const candidate = json.candidates?.[0]
    if (candidate?.finishReason && candidate.finishReason !== 'STOP' && candidate.finishReason !== 'MAX_TOKENS') {
      blockReason = blockReason || String(candidate.finishReason)
    }
    const outParts = candidate?.content?.parts
    if (Array.isArray(outParts)) {
      for (const part of outParts) {
        if (typeof part?.text === 'string' && part.text) {
          produced += part.text.length
          onDelta(part.text)
        }
      }
    }
  })

  if (produced === 0 && blockReason && !signal.aborted) {
    throw new Error(
      `Gemini tidak mengembalikan teks (alasan: ${blockReason}). Periksa nama model lalu coba lagi.`
    )
  }
}

async function openaiStream(
  req: LlmStreamRequest,
  settings: Settings,
  signal: AbortSignal,
  onDelta: DeltaFn
): Promise<void> {
  const key = settings.openaiApiKey.trim()
  const base = (settings.openaiBaseUrl.trim() || 'https://api.openai.com/v1').replace(/\/+$/, '')
  const model =
    (req.imageDataUrl ? settings.openaiVisionModel : settings.openaiModel).trim() ||
    DEFAULT_SETTINGS.openaiModel

  const content = req.imageDataUrl
    ? [
        { type: 'text', text: req.user },
        { type: 'image_url', image_url: { url: req.imageDataUrl } }
      ]
    : req.user

  const makeBody = (withJson: boolean): Record<string, unknown> => ({
    model,
    stream: true,
    temperature: req.temperature ?? 0.6,
    ...(req.maxOutputTokens ? { max_tokens: req.maxOutputTokens } : {}),
    ...(withJson ? { response_format: { type: 'json_object' } } : {}),
    messages: [
      { role: 'system', content: req.system },
      { role: 'user', content }
    ]
  })

  const call = (withJson: boolean): Promise<Response> =>
    fetch(`${base}/chat/completions`, {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`
      },
      body: JSON.stringify(makeBody(withJson))
    })

  let res = await call(Boolean(req.json))
  if (!res.ok && res.status === 400 && req.json) {
    const firstError = await res.text().catch(() => '')
    res = await call(false)
    if (!res.ok) {
      const body = await res.text().catch(() => '')
      throw new Error(`Kesalahan AI (${res.status}): ${extractApiError(body || firstError)}`)
    }
  } else if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new Error(`Kesalahan AI (${res.status}): ${extractApiError(body)}`)
  }

  let produced = 0
  await consumeSse(res, signal, (data) => {
    if (data === '[DONE]') return
    let json: any
    try {
      json = JSON.parse(data)
    } catch {
      return
    }
    if (json.error) throw new Error(json.error.message || 'Kesalahan AI')
    const delta = json.choices?.[0]?.delta?.content
    if (typeof delta === 'string' && delta) {
      produced += delta.length
      onDelta(delta)
    }
  })
  if (produced === 0 && !signal.aborted) {
    throw new Error(
      'Penyedia AI mengembalikan respons kosong. Periksa nama model dan pengaturan.'
    )
  }
}

/* ------------------------------------------------------------------ */
/* CLI backends                                                        */
/* ------------------------------------------------------------------ */

function agyFailure(code: number | null, detail: string): string {
  const text = tailError(detail)
  if (/not logged|login|unauthor|401|invalid_grant|auth/i.test(text)) {
    return 'CLI Antigravity (agy) belum login atau sesi Google kedaluwarsa. Jalankan "agy" di terminal untuk masuk, lalu coba lagi.'
  }
  return `CLI Antigravity (agy) gagal${code ? ` (kode ${code})` : ''}${text ? `: ${text}` : '.'}`
}

async function agyStream(
  req: LlmStreamRequest,
  settings: Settings,
  signal: AbortSignal,
  onDelta: DeltaFn
): Promise<void> {
  const exe = findExecutable('agy')
  if (!exe) throw new Error(getProviderStatus(settings).gemini.detail)
  const cwd = mkdtempSync(join(tmpdir(), 'podium-agy-'))
  try {
    const imagePath = req.imageDataUrl ? writeScreenshot(cwd, req.imageDataUrl) : undefined
    const prompt = buildCliPrompt(req, Boolean(imagePath), imagePath)
    const selected = settings.geminiCliModel.trim() || DEFAULT_SETTINGS.geminiCliModel
    const match = /^(.*)-(xhigh|high|medium|low|max|none)$/i.exec(selected)
    const base = match ? match[1] : selected
    const effort = match ? match[2].toLowerCase() : ''
    const args = [
      '--disable-slash-commands',
      '--output-format',
      'stream-json',
      '--model',
      base
    ]
    if (effort) args.push('--effort', effort)
    args.push(`--print=${prompt}`)

    let streamed = ''
    let finalText = ''
    let failure = ''

    const result = await runCli({
      label: 'CLI Antigravity (agy)',
      command: exe,
      args,
      cwd,
      signal,
      timeoutMessage:
        'Waktu habis setelah 120 detik saat menunggu CLI Antigravity (agy). Coba model lain atau periksa koneksi.',
      onLine: (line) => {
        const trimmed = line.trim()
        if (!trimmed.startsWith('{')) return
        let obj: any
        try {
          obj = JSON.parse(trimmed)
        } catch {
          return
        }
        if (obj.event === 'step_update' || obj.step_update) {
          const update = obj.step_update ?? obj
          const delta = update.text_delta ?? update.textDelta
          if (update.step_type === 'agent_response' && typeof delta === 'string' && delta) {
            streamed += delta
            onDelta(delta)
          }
        }
        if (obj.event === 'result' || obj.result) {
          const res = obj.result ?? obj
          if (typeof res.response === 'string') finalText = res.response
          if (res.status && String(res.status).toUpperCase() !== 'SUCCESS') {
            failure =
              pickError(res.error) ||
              pickError(res.message) ||
              (typeof res.response === 'string' && res.response.trim() ? res.response.trim() : '') ||
              `status ${res.status}`
          }
        }
      }
    })

    if (failure) throw new Error(`CLI Antigravity (agy) gagal: ${failure}`)
    if (result.code !== 0) throw new Error(agyFailure(result.code, result.stderr))

    if (finalText) {
      if (!streamed.trim()) {
        onDelta(finalText)
        streamed = finalText
      } else if (finalText.startsWith(streamed)) {
        const missing = finalText.slice(streamed.length)
        if (missing) onDelta(missing)
        streamed = finalText
      } else {
        const finalTrimmed = finalText.trim()
        const streamedTrimmed = streamed.trim()
        if (finalTrimmed.startsWith(streamedTrimmed)) {
          const missing = finalTrimmed.slice(streamedTrimmed.length)
          if (missing.trim()) onDelta(missing)
        }
      }
    }

    if (!streamed.trim()) {
      throw new Error(
        'CLI Antigravity (agy) mengembalikan respons kosong. Coba lagi atau pilih model lain.'
      )
    }
  } finally {
    cleanupDir(cwd)
  }
}

function codexFailure(code: number | null, detail: string): string {
  const text = tailError(detail)
  if (/not logged|login|unauthor|401|invalid.*token|token.*expired|refresh token|authentication/i.test(text)) {
    return 'CLI Codex belum login atau sesi ChatGPT kedaluwarsa. Jalankan "codex login" di terminal, lalu coba lagi.'
  }
  if (/rate.?limit|429|quota|usage limit|too many requests/i.test(text)) {
    return 'Kuota atau batas pakai CLI Codex sedang tercapai. Coba lagi beberapa saat atau pilih model/penyedia lain.'
  }
  return `CLI Codex gagal${code ? ` (kode ${code})` : ''}${text ? `: ${text}` : '.'}`
}

async function codexStream(
  req: LlmStreamRequest,
  settings: Settings,
  signal: AbortSignal,
  onDelta: DeltaFn
): Promise<void> {
  const exe = findExecutable('codex')
  if (!exe) throw new Error(getProviderStatus(settings).openai.detail)
  const realHome = join(homedir(), '.codex')
  const sourceAuth = codexAuthPath()
  if (!existsSync(sourceAuth)) throw new Error(getProviderStatus(settings).openai.detail)

  const root = mkdtempSync(join(tmpdir(), 'podium-codex-'))
  const codexHome = join(root, 'home')
  const cwd = join(root, 'cwd')
  mkdirSync(codexHome, { recursive: true })
  mkdirSync(cwd, { recursive: true })
  const tempAuth = join(codexHome, 'auth.json')
  let originalAuth: string | null = null

  try {
    originalAuth = readFileSync(sourceAuth, 'utf8')
    writeFileSync(tempAuth, originalAuth, { encoding: 'utf8', mode: 0o600 })

    const imagePath = req.imageDataUrl ? writeScreenshot(cwd, req.imageDataUrl) : undefined
    const prompt = buildCliPrompt(req, Boolean(imagePath))
    const model = settings.openaiCliModel.trim() || DEFAULT_SETTINGS.openaiCliModel
    const args = [
      'exec',
      '--skip-git-repo-check',
      '--ephemeral',
      '--ignore-user-config',
      '--ignore-rules',
      '--json',
      '--color',
      'never',
      '--sandbox',
      'read-only',
      '-m',
      model
    ]
    if (imagePath) args.push('-i', imagePath)
    args.push('-')

    let agentText = ''
    const nonfatalErrors: string[] = []
    let fatalError = ''

    const result = await runCli({
      label: 'CLI Codex',
      command: exe,
      args,
      cwd,
      env: { ...process.env, CODEX_HOME: codexHome },
      stdin: prompt,
      signal,
      timeoutMessage:
        'Waktu habis setelah 120 detik saat menunggu CLI Codex. Coba lagi atau pilih model/penyedia lain.',
      onLine: (line) => {
        const trimmed = line.trim()
        if (!trimmed.startsWith('{')) return
        let obj: any
        try {
          obj = JSON.parse(trimmed)
        } catch {
          return
        }
        if (obj.type === 'item.completed' && obj.item) {
          const item = obj.item
          if (item.type === 'agent_message' && typeof item.text === 'string' && item.text) {
            if (!agentText) {
              agentText = item.text
              onDelta(item.text)
            } else if (item.text.startsWith(agentText)) {
              const missing = item.text.slice(agentText.length)
              if (missing) onDelta(missing)
              agentText = item.text
            } else {
              onDelta(`\n\n${item.text}`)
              agentText += `\n\n${item.text}`
            }
          } else if (item.type === 'error' && typeof item.message === 'string') {
            nonfatalErrors.push(item.message)
          }
        } else if (obj.type === 'turn.failed' || obj.type === 'error') {
          fatalError = pickError(obj.error) || pickError(obj) || 'kesalahan tidak diketahui'
        }
      }
    })

    if (fatalError) throw new Error(codexFailure(null, fatalError))
    if (result.code !== 0) {
      throw new Error(codexFailure(result.code, [result.stderr, ...nonfatalErrors].join('\n')))
    }
    if (!agentText.trim()) {
      if (nonfatalErrors.length) {
        throw new Error(codexFailure(null, nonfatalErrors.join('\n')))
      }
      throw new Error('CLI Codex mengembalikan respons kosong. Coba lagi atau pilih model lain.')
    }
  } finally {
    try {
      if (originalAuth !== null && existsSync(tempAuth)) {
        const updated = readFileSync(tempAuth, 'utf8')
        if (updated !== originalAuth && updated.trim()) {
          mkdirSync(realHome, { recursive: true })
          const tmp = `${sourceAuth}.tmp`
          writeFileSync(tmp, updated, { encoding: 'utf8', mode: 0o600 })
          renameSync(tmp, sourceAuth)
          try {
            chmodSync(sourceAuth, 0o600)
          } catch {
            /* best effort */
          }
        }
      }
    } catch {
      /* auth sync is best effort */
    }
    cleanupDir(root)
  }
}

function opencodeFailure(code: number | null, detail: string): string {
  const text = tailError(detail)
  if (/model.*not found|not found.*model|provider.*not found|unknown model|no such model/i.test(text)) {
    return `Model OpenCode tidak ditemukan atau tidak tersedia: ${text}`
  }
  if (/rate.?limit|429|quota|too many requests/i.test(text)) {
    return 'Model OpenCode gratis sedang dibatasi atau sibuk. Coba lagi atau pilih model gratis lain.'
  }
  if (/fetch failed|ECONNREFUSED|service|daemon|connect/i.test(text)) {
    return `CLI OpenCode tidak dapat terhubung ke layanan lokalnya. Pastikan OpenCode sudah terpasang dan berjalan.${text ? ` Detail: ${text}` : ''}`
  }
  return `CLI OpenCode gagal${code ? ` (kode ${code})` : ''}${text ? `: ${text}` : '.'}`
}

async function opencodeStream(
  req: LlmStreamRequest,
  settings: Settings,
  signal: AbortSignal,
  onDelta: DeltaFn
): Promise<void> {
  const exe = findExecutable('opencode')
  if (!exe) throw new Error(getProviderStatus(settings).opencode.detail)
  const cwd = mkdtempSync(join(tmpdir(), 'podium-opencode-'))
  try {
    const imagePath = req.imageDataUrl ? writeScreenshot(cwd, req.imageDataUrl) : undefined
    const prompt = buildCliPrompt(req, Boolean(imagePath))
    const model = settings.opencodeModel.trim() || DEFAULT_SETTINGS.opencodeModel
    const args = ['run', '--format', 'json', '-m', model]
    if (imagePath) args.push('--file', imagePath)
    args.push(prompt)

    const emittedByPart = new Map<string, string>()
    let produced = 0
    let cliError = ''

    const result = await runCli({
      label: 'CLI OpenCode',
      command: exe,
      args,
      cwd,
      signal,
      timeoutMessage:
        'Waktu habis setelah 120 detik saat menunggu CLI OpenCode. Model gratis kadang sibuk — coba lagi atau pilih model lain.',
      onLine: (line) => {
        const trimmed = line.trim()
        if (!trimmed.startsWith('{')) return
        let obj: any
        try {
          obj = JSON.parse(trimmed)
        } catch {
          return
        }
        if (obj.type === 'error' || obj.type === 'session.error') {
          cliError = pickError(obj.error) || pickError(obj) || 'kesalahan tidak diketahui'
          return
        }
        if (obj.type === 'text' && obj.part) {
          const part = obj.part
          if (part.type !== 'text' || typeof part.text !== 'string' || !part.text) return
          const id = typeof part.id === 'string' && part.id ? part.id : ''
          if (!id) {
            produced += part.text.length
            onDelta(part.text)
            return
          }
          const prev = emittedByPart.get(id) ?? ''
          if (part.text === prev) return
          if (part.text.startsWith(prev)) {
            const delta = part.text.slice(prev.length)
            emittedByPart.set(id, part.text)
            if (delta) {
              produced += delta.length
              onDelta(delta)
            }
          } else {
            emittedByPart.set(id, prev + part.text)
            produced += part.text.length
            onDelta(part.text)
          }
        }
      }
    })

    if (cliError) throw new Error(opencodeFailure(result.code, cliError))
    if (result.code !== 0) throw new Error(opencodeFailure(result.code, result.stderr))
    if (!produced) {
      throw new Error('CLI OpenCode mengembalikan respons kosong. Coba lagi atau pilih model lain.')
    }
  } finally {
    cleanupDir(cwd)
  }
}

/* ------------------------------------------------------------------ */
/* Dispatch & IPC                                                      */
/* ------------------------------------------------------------------ */

async function runStream(req: LlmStreamRequest, emit: Emit, signal: AbortSignal): Promise<void> {
  const settings = getSettings()
  const providerStatus = getProviderStatus(settings)[settings.provider]
  if (!providerStatus.ready) throw new Error(providerStatus.detail)
  const onDelta: DeltaFn = (text) => emit({ requestId: req.requestId, type: 'delta', text })

  if (settings.provider === 'gemini') {
    if (settings.geminiApiKey.trim()) await geminiStream(req, settings, signal, onDelta)
    else await agyStream(req, settings, signal, onDelta)
    return
  }
  if (settings.provider === 'openai') {
    if (settings.openaiApiKey.trim()) await openaiStream(req, settings, signal, onDelta)
    else await codexStream(req, settings, signal, onDelta)
    return
  }
  await opencodeStream(req, settings, signal, onDelta)
}

export function registerLlmIpc(): void {
  ipcMain.handle(IPC.llmStatus, (_event, override?: Partial<Settings>) => getProviderStatus(override))

  ipcMain.handle(IPC.llmStream, (event, req: LlmStreamRequest) => {
    const sender = event.sender
    const emit: Emit = (ev) => {
      if (!sender.isDestroyed()) sender.send(IPC.llmEvent, ev)
    }
    const controller = new AbortController()
    controllers.set(req.requestId, controller)

    void runStream(req, emit, controller.signal)
      .then(() => {
        emit({ requestId: req.requestId, type: 'done' })
      })
      .catch((err) => {
        if (controller.signal.aborted) {
          emit({ requestId: req.requestId, type: 'done' })
          return
        }
        emit({ requestId: req.requestId, type: 'error', message: errorMessage(err) })
      })
      .finally(() => {
        controllers.delete(req.requestId)
      })

    return { ok: true }
  })

  ipcMain.on(IPC.llmAbort, (_event, requestId: string) => {
    controllers.get(requestId)?.abort()
  })
}

export function abortAllLlm(): void {
  for (const controller of controllers.values()) controller.abort()
  controllers.clear()
}
