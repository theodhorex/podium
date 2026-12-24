import { app } from 'electron'
import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildDefaultProfile } from '../shared/defaultProfile'
import type {
  AwardItem,
  CareerProfile,
  EducationItem,
  ExperienceItem,
  ProfileLink,
  ProjectItem,
  SessionRecord,
  SessionSummary,
  Settings,
  StoryItem
} from '../shared/types'
import { DEFAULT_SETTINGS, EMPTY_PROFILE } from '../shared/types'

let dataDirCache: string | null = null

function dataDir(): string {
  if (!dataDirCache) {
    dataDirCache = process.env.PODIUM_DATA_DIR?.trim() || join(app.getPath('userData'), 'data')
    mkdirSync(dataDirCache, { recursive: true })
  }
  return dataDirCache
}

function filePath(name: string): string {
  return join(dataDir(), name)
}

function readJson<T>(name: string, fallback: T): T {
  try {
    const raw = readFileSync(filePath(name), 'utf8')
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeJson(name: string, value: unknown): void {
  const target = filePath(name)
  const tmp = `${target}.tmp`
  writeFileSync(tmp, JSON.stringify(value, null, 2), { encoding: 'utf8', mode: 0o600 })
  renameSync(tmp, target)
  try {
    chmodSync(target, 0o600)
  } catch {
    /* best effort */
  }
}

function clamp(value: number, min: number, max: number): number {
  if (typeof value !== 'number' || Number.isNaN(value)) return min
  return Math.min(max, Math.max(min, value))
}

function str(value: unknown): string {
  if (typeof value === 'string') return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return ''
}

function strArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.map(str).filter((item) => item.length > 0)
}

function objectArray(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item) => item as Record<string, unknown>)
}

function normalizeProfile(base: CareerProfile, input: unknown): CareerProfile {
  const raw =
    input && typeof input === 'object' && !Array.isArray(input)
      ? (input as Record<string, unknown>)
      : {}
  return {
    name: str(raw.name) || base.name,
    headline: str(raw.headline) || base.headline,
    summary: str(raw.summary) || base.summary,
    location: str(raw.location) || base.location,
    email: str(raw.email) || base.email,
    phone: str(raw.phone) || base.phone,
    links: Array.isArray(raw.links)
      ? objectArray(raw.links)
          .map(
            (item): ProfileLink => ({
              label: str(item.label),
              url: str(item.url)
            })
          )
          .filter((item) => item.label.trim() || item.url.trim())
      : base.links,
    skills: Array.isArray(raw.skills) ? strArray(raw.skills) : base.skills,
    experiences: Array.isArray(raw.experiences)
      ? objectArray(raw.experiences).map(
          (item): ExperienceItem => ({
            company: str(item.company),
            role: str(item.role),
            period: str(item.period),
            highlights: strArray(item.highlights)
          })
        )
      : base.experiences,
    projects: Array.isArray(raw.projects)
      ? objectArray(raw.projects).map((item): ProjectItem => {
          const project: ProjectItem = {
            name: str(item.name),
            description: str(item.description),
            tech: strArray(item.tech),
            highlights: strArray(item.highlights)
          }
          if (item.source === 'github' || item.source === 'manual') project.source = item.source
          if (str(item.repoUrl)) project.repoUrl = str(item.repoUrl)
          if (str(item.repoFullName)) project.repoFullName = str(item.repoFullName)
          if (str(item.language)) project.language = str(item.language)
          if (typeof item.stars === 'number' && Number.isFinite(item.stars)) {
            project.stars = Math.max(0, Math.round(item.stars))
          }
          return project
        })
      : base.projects,
    stories: Array.isArray(raw.stories)
      ? objectArray(raw.stories).map(
          (item): StoryItem => ({
            title: str(item.title),
            situation: str(item.situation),
            task: str(item.task),
            action: str(item.action),
            result: str(item.result)
          })
        )
      : base.stories,
    education: Array.isArray(raw.education)
      ? objectArray(raw.education).map(
          (item): EducationItem => ({
            institution: str(item.institution),
            degree: str(item.degree),
            period: str(item.period),
            details: strArray(item.details)
          })
        )
      : base.education,
    leadership: Array.isArray(raw.leadership)
      ? objectArray(raw.leadership).map(
          (item): ExperienceItem => ({
            company: str(item.company),
            role: str(item.role),
            period: str(item.period),
            highlights: strArray(item.highlights)
          })
        )
      : base.leadership,
    awards: Array.isArray(raw.awards)
      ? objectArray(raw.awards).map(
          (item): AwardItem => ({
            title: str(item.title),
            issuer: str(item.issuer),
            year: str(item.year)
          })
        )
      : base.awards,
    resumeText: typeof raw.resumeText === 'string' ? raw.resumeText : base.resumeText,
    updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : base.updatedAt
  }
}

let settingsCache: Settings | null = null

function normalizeSettings(input: Partial<Settings>): Settings {
  const merged: Settings = { ...DEFAULT_SETTINGS, ...input }
  merged.provider = ['gemini', 'openai', 'opencode'].includes(merged.provider)
    ? merged.provider
    : DEFAULT_SETTINGS.provider
  merged.overlayOpacity = clamp(merged.overlayOpacity, 0.35, 1)
  merged.sttLanguage = ['en', 'id', 'multi'].includes(merged.sttLanguage)
    ? merged.sttLanguage
    : 'multi'
  merged.answerLanguage = ['auto', 'en', 'id'].includes(merged.answerLanguage) ? merged.answerLanguage : 'auto'
  merged.uiLanguage = ['id', 'en'].includes(merged.uiLanguage) ? merged.uiLanguage : 'id'
  merged.githubUsername = str(merged.githubUsername).trim()
  merged.githubToken = str(merged.githubToken).trim()
  merged.demoMode = Boolean(merged.demoMode)
  merged.autoAnswer = Boolean(merged.autoAnswer)
  merged.hideFromCapture = Boolean(merged.hideFromCapture)
  return merged
}

export function getSettings(): Settings {
  if (!settingsCache) {
    const stored = readJson<Partial<Settings>>('settings.json', {})
    const merged = normalizeSettings(stored && typeof stored === 'object' ? stored : {})
    // Environment variables are a convenient fallback for development.
    if (!merged.geminiApiKey && process.env.GEMINI_API_KEY) merged.geminiApiKey = process.env.GEMINI_API_KEY
    if (!merged.deepgramApiKey && process.env.DEEPGRAM_API_KEY) merged.deepgramApiKey = process.env.DEEPGRAM_API_KEY
    if (!merged.openaiApiKey && process.env.OPENAI_API_KEY) merged.openaiApiKey = process.env.OPENAI_API_KEY
    settingsCache = merged
  }
  return settingsCache
}

export function saveSettings(next: Settings): Settings {
  const merged = normalizeSettings({ ...getSettings(), ...next })
  settingsCache = merged
  writeJson('settings.json', merged)
  return merged
}

export function getProfile(): CareerProfile {
  const stored = readJson<Partial<CareerProfile> | null>('profile.json', null)
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) {
    return normalizeProfile(EMPTY_PROFILE, buildDefaultProfile())
  }
  return normalizeProfile(EMPTY_PROFILE, stored)
}

export function saveProfile(next: CareerProfile): CareerProfile {
  const saved = normalizeProfile(EMPTY_PROFILE, next)
  saved.updatedAt = Date.now()
  writeJson('profile.json', saved)
  return saved
}

function validId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{1,80}$/.test(id)
}

function readSessions(): SessionRecord[] {
  const stored = readJson<SessionRecord[]>('sessions.json', [])
  return Array.isArray(stored) ? stored.filter((s) => s && typeof s.id === 'string') : []
}

function toSummary(record: SessionRecord): SessionSummary {
  return {
    id: record.id,
    title: record.title,
    startedAt: record.startedAt,
    endedAt: record.endedAt,
    role: record.role,
    mode: record.mode,
    qaCount: Array.isArray(record.qa) ? record.qa.length : 0,
    durationSec: Math.max(0, Math.round((record.endedAt - record.startedAt) / 1000))
  }
}

export function listSessions(): SessionSummary[] {
  return readSessions()
    .map(toSummary)
    .sort((a, b) => b.startedAt - a.startedAt)
}

export function getSession(id: string): SessionRecord | null {
  if (!validId(id)) return null
  return readSessions().find((s) => s.id === id) ?? null
}

export function saveSession(record: SessionRecord): SessionSummary[] {
  if (!validId(record.id)) return listSessions()
  const sessions = readSessions().filter((s) => s.id !== record.id)
  sessions.push(record)
  sessions.sort((a, b) => b.startedAt - a.startedAt)
  // Keep storage bounded.
  const trimmed = sessions.slice(0, 300)
  writeJson('sessions.json', trimmed)
  return trimmed.map(toSummary)
}

export function removeSession(id: string): SessionSummary[] {
  if (!validId(id)) return listSessions()
  const sessions = readSessions().filter((s) => s.id !== id)
  writeJson('sessions.json', sessions)
  return sessions.map(toSummary).sort((a, b) => b.startedAt - a.startedAt)
}
