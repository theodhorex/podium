import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent, ReactElement } from 'react'
import type {
  AwardItem,
  CareerProfile,
  EducationItem,
  ExperienceItem,
  ProfileLink,
  ProjectItem,
  StoryItem
} from '../../../shared/types'
import { buildProfileExtractPrompt } from '../../../shared/prompts'
import {
  ArrowRightIcon,
  CheckIcon,
  PlusIcon,
  SparklesIcon,
  TrashIcon,
  UploadIcon
} from '../lib/icons'
import type { Page, ShowToast } from '../lib/nav'
import { buildSampleProfile } from '../lib/sampleProfile'
import { cx, errorText, splitLines, splitTags, uid } from '../lib/utils'

interface ProfilePageProps {
  profile: CareerProfile
  status: 'saved' | 'saving'
  llmReady: boolean
  onChange: (next: CareerProfile) => void
  onToast: ShowToast
  onNavigate: (page: Page) => void
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Berkas tidak dapat dibaca.'))
    reader.onload = () => {
      const result = String(reader.result || '')
      const idx = result.indexOf(',')
      resolve(idx >= 0 ? result.slice(idx + 1) : result)
    }
    reader.readAsDataURL(file)
  })
}

function TagsInput({
  label,
  values,
  onChange,
  placeholder,
  hint
}: {
  label: string
  values: string[]
  onChange: (next: string[]) => void
  placeholder?: string
  hint?: string
}): ReactElement {
  const [text, setText] = useState(values.join(', '))
  useEffect(() => {
    if (splitTags(text).join('\u0001') !== values.join('\u0001')) setText(values.join(', '))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values])
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <input
        className="input"
        value={text}
        placeholder={placeholder}
        onChange={(e) => {
          setText(e.target.value)
          onChange(splitTags(e.target.value))
        }}
      />
      {values.length > 0 ? (
        <span className="tag-preview">
          {values.map((v, i) => (
            <span key={`${v}-${i}`} className="tag">
              {v}
            </span>
          ))}
        </span>
      ) : null}
      {hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  )
}

function LinesInput({
  label,
  values,
  onChange,
  placeholder,
  rows = 3,
  hint
}: {
  label: string
  values: string[]
  onChange: (next: string[]) => void
  placeholder?: string
  rows?: number
  hint?: string
}): ReactElement {
  const [text, setText] = useState(values.join('\n'))
  useEffect(() => {
    if (splitLines(text).join('\u0001') !== values.join('\u0001')) setText(values.join('\n'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values])
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <textarea
        className="input textarea"
        rows={rows}
        value={text}
        placeholder={placeholder}
        onChange={(e) => {
          setText(e.target.value)
          onChange(splitLines(e.target.value))
        }}
      />
      {hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  )
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
}
function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}
function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.map(asString).filter(Boolean)
}

function parseJsonLoose(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    const parsed: unknown = JSON.parse(cleaned.slice(start, end + 1))
    return asRecord(parsed)
  } catch {
    return null
  }
}

function parseExperiences(value: unknown): ExperienceItem[] {
  return (Array.isArray(value) ? value : [])
    .map((item) => {
      const o = asRecord(item)
      return {
        company: asString(o.company),
        role: asString(o.role),
        period: asString(o.period),
        highlights: asStringArray(o.highlights)
      }
    })
    .filter((e) => e.company || e.role || e.period || e.highlights.length > 0)
}

function mergeExtracted(base: CareerProfile, data: Record<string, unknown>): CareerProfile {
  const experiences = parseExperiences(data.experiences)
  const projects: ProjectItem[] = (Array.isArray(data.projects) ? data.projects : [])
    .map((item) => {
      const o = asRecord(item)
      return {
        name: asString(o.name),
        description: asString(o.description),
        tech: asStringArray(o.tech),
        highlights: asStringArray(o.highlights)
      }
    })
    .filter((p) => p.name || p.description)
  const stories: StoryItem[] = (Array.isArray(data.stories) ? data.stories : [])
    .map((item) => {
      const o = asRecord(item)
      return {
        title: asString(o.title),
        situation: asString(o.situation),
        task: asString(o.task),
        action: asString(o.action),
        result: asString(o.result)
      }
    })
    .filter((s) => s.title || s.action || s.result)
  const links: ProfileLink[] = (Array.isArray(data.links) ? data.links : [])
    .map((item) => {
      const o = asRecord(item)
      return { label: asString(o.label), url: asString(o.url) }
    })
    .filter((link) => link.label || link.url)
  const education: EducationItem[] = (Array.isArray(data.education) ? data.education : [])
    .map((item) => {
      const o = asRecord(item)
      return {
        institution: asString(o.institution),
        degree: asString(o.degree),
        period: asString(o.period),
        details: asStringArray(o.details)
      }
    })
    .filter((edu) => edu.institution || edu.degree || edu.period || edu.details.length > 0)
  const leadership = parseExperiences(data.leadership)
  const awards: AwardItem[] = (Array.isArray(data.awards) ? data.awards : [])
    .map((item) => {
      const o = asRecord(item)
      return {
        title: asString(o.title),
        issuer: asString(o.issuer),
        year: asString(o.year)
      }
    })
    .filter((award) => award.title || award.issuer || award.year)
  const skills = asStringArray(data.skills)
  return {
    ...base,
    name: asString(data.name) || base.name,
    headline: asString(data.headline) || base.headline,
    summary: asString(data.summary) || base.summary,
    location: asString(data.location) || base.location,
    email: asString(data.email) || base.email,
    phone: asString(data.phone) || base.phone,
    links: links.length ? links : base.links,
    skills: skills.length ? skills : base.skills,
    experiences: experiences.length ? experiences : base.experiences,
    projects: projects.length ? projects : base.projects,
    stories: stories.length ? stories : base.stories,
    education: education.length ? education : base.education,
    leadership: leadership.length ? leadership : base.leadership,
    awards: awards.length ? awards : base.awards
  }
}

