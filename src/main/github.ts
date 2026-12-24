import { ipcMain } from 'electron'
import { IPC } from '../shared/api'
import type { GithubErrorCode, GithubRepo, GithubReposRequest, GithubReposResult } from '../shared/types'

const API = 'https://api.github.com'
const MAX_PAGES = 50

interface RawRepo {
  id?: unknown
  name?: unknown
  full_name?: unknown
  description?: unknown
  html_url?: unknown
  homepage?: unknown
  language?: unknown
  topics?: unknown
  stargazers_count?: unknown
  forks_count?: unknown
  fork?: unknown
  archived?: unknown
  private?: unknown
  updated_at?: unknown
  pushed_at?: unknown
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function asNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function normalizeRepo(raw: RawRepo): GithubRepo {
  return {
    id: Math.trunc(asNumber(raw.id)),
    name: asString(raw.name),
    fullName: asString(raw.full_name) || asString(raw.name),
    description: asString(raw.description),
    htmlUrl: asString(raw.html_url),
    homepage: asString(raw.homepage),
    language: asString(raw.language),
    topics: Array.isArray(raw.topics) ? raw.topics.filter((t): t is string => typeof t === 'string') : [],
    stars: Math.max(0, Math.trunc(asNumber(raw.stargazers_count))),
    forks: Math.max(0, Math.trunc(asNumber(raw.forks_count))),
    fork: Boolean(raw.fork),
    archived: Boolean(raw.archived),
    private: Boolean(raw.private),
    updatedAt: asString(raw.updated_at),
    pushedAt: asString(raw.pushed_at)
  }
}

function headers(token: string): Record<string, string> {
  const base: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'podium-desktop'
  }
  if (token) base.Authorization = `Bearer ${token}`
  return base
}

async function githubMessage(res: Response): Promise<string> {
  try {
    const json = (await res.json()) as { message?: unknown }
    if (typeof json.message === 'string' && json.message.trim()) return json.message.trim()
  } catch {
    /* not JSON */
  }
  return `GitHub API ${res.status}`
}

function classifyStatus(res: Response, message: string): GithubErrorCode {
  if (res.status === 401) return 'auth'
  if (res.status === 404) return 'not-found'
  if (res.status === 429) return 'rate-limit'
  if (res.status === 403) {
    const remaining = res.headers.get('x-ratelimit-remaining')
    if (remaining === '0' || /rate limit/i.test(message)) return 'rate-limit'
    return 'auth'
  }
  return 'unknown'
}

async function fetchJson(url: string, token: string): Promise<{ ok: true; data: unknown; res: Response } | { ok: false; result: GithubReposResult }> {
  let res: Response
  try {
    res = await fetch(url, { headers: headers(token), signal: AbortSignal.timeout(20_000) })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return {
      ok: false,
      result: { ok: false, code: 'network', error: `Tidak dapat terhubung ke GitHub: ${message}` }
    }
  }
  if (!res.ok) {
    const message = await githubMessage(res)
    return {
      ok: false,
      result: { ok: false, code: classifyStatus(res, message), error: message }
    }
  }
  try {
    return { ok: true, data: await res.json(), res }
  } catch {
    return {
      ok: false,
      result: { ok: false, code: 'unknown', error: 'Respons GitHub tidak dapat dibaca.' }
    }
  }
}

async function fetchPaged(path: string, token: string): Promise<{ repos: RawRepo[]; next: string | null } | { error: GithubReposResult }> {
  const batch: RawRepo[] = []
  let next: string | null = null
  const sep = path.includes('?') ? '&' : '?'
  const first = await fetchJson(`${API}${path}${sep}per_page=100`, token)
  if (!first.ok) return { error: first.result }
  if (Array.isArray(first.data)) batch.push(...(first.data as RawRepo[]))
  const link = first.res.headers.get('link') || ''
  const match = /<([^>]+)>;\s*rel="next"/.exec(link)
  if (match) next = match[1]

  let page = 2
  let nextUrl = next
  while (nextUrl && page <= MAX_PAGES) {
    const follows = await fetchJson(nextUrl, token)
    if (!follows.ok) return { error: follows.result }
    if (Array.isArray(follows.data)) batch.push(...(follows.data as RawRepo[]))
    const nextLink = /<([^>]+)>;\s*rel="next"/.exec(follows.res.headers.get('link') || '')
    nextUrl = nextLink ? nextLink[1] : null
    page += 1
  }
  return { repos: batch, next: null }
}

export async function listGithubRepos(input: GithubReposRequest): Promise<GithubReposResult> {
  const token = (input.token || '').trim()
  let username = (input.username || '').trim().replace(/^@/, '')

  if (!username && !token) {
    return { ok: false, code: 'not-found', error: 'Masukkan nama pengguna GitHub terlebih dahulu.' }
  }

  // A token identifies the authenticated account, unlocks private repos and raises
  // the hourly rate limit. Validate it first so typos surface immediately.
  if (token) {
    const me = await fetchJson(`${API}/user`, token)
    if (!me.ok) return me.result
    const login = me.data && typeof me.data === 'object' ? asString((me.data as { login?: unknown }).login) : ''
    if (!username) username = login
    if (username && login && username.toLowerCase() === login.toLowerCase()) {
      const paged = await fetchPaged('/user/repos?sort=updated&visibility=all&affiliation=owner', token)
      if ('error' in paged) return paged.error
      return {
        ok: true,
        login,
        repos: paged.repos.map(normalizeRepo).filter((r) => r.name)
      }
    }
  }

  if (!username) {
    return { ok: false, code: 'not-found', error: 'Nama pengguna GitHub tidak ditemukan.' }
  }
  const paged = await fetchPaged(`/users/${encodeURIComponent(username)}/repos?sort=updated&type=owner`, token)
  if ('error' in paged) return paged.error
  return {
    ok: true,
    login: username,
    repos: paged.repos.map(normalizeRepo).filter((r) => r.name)
  }
}

export function registerGithubIpc(): void {
  ipcMain.handle(IPC.githubListRepos, (_event, input: GithubReposRequest) =>
    listGithubRepos(input && typeof input === 'object' ? input : {})
  )
}
