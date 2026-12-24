import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent, ReactElement } from 'react'
import type {
  AwardItem,
  CareerProfile,
  EducationItem,
  ExperienceItem,
  GithubRepo,
  ProfileLink,
  ProjectItem,
  Settings,
  StoryItem
} from '../../../shared/types'
import { buildProfileExtractPrompt } from '../../../shared/prompts'
import {
  AlertIcon,
  ArrowRightIcon,
  CheckIcon,
  EyeIcon,
  EyeOffIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  TrashIcon,
  UploadIcon
} from '../lib/icons'
import { useI18n } from '../lib/i18n'
import type { Page, ShowToast } from '../lib/nav'
import { getProfileChecks, profileScore } from '../lib/profileScore'
import { buildSampleProfile } from '../lib/sampleProfile'
import {
  cx,
  errorText,
  formatDate,
  formatNumber,
  initials,
  splitLines,
  splitTags,
  uid
} from '../lib/utils'
import {
  Button,
  CardHead,
  Chip,
  Eyebrow,
  Field,
  IconButton,
  OptionalTag,
  PageHeader,
  ProgressRing,
  SaveState,
  cardClass,
  inputClass,
  linkButtonClass,
  monoInputClass
} from '../components/ui'

interface ProfilePageProps {
  profile: CareerProfile
  settings: Settings
  status: 'saved' | 'saving'
  llmReady: boolean
  onChange: (next: CareerProfile) => void
  onChangeSettings: (patch: Partial<Settings>) => void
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
    <Field label={label} hint={hint}>
      <input
        className={inputClass}
        value={text}
        placeholder={placeholder}
        onChange={(e) => {
          setText(e.target.value)
          onChange(splitTags(e.target.value))
        }}
      />
      {values.length > 0 ? (
        <span className="flex flex-wrap gap-1.5 pt-0.5">
          {values.map((v, i) => (
            <span
              key={`${v}-${i}`}
              className="rounded-[5px] border border-line bg-white/[0.04] px-2 py-0.5 text-[11px] text-paper-2"
            >
              {v}
            </span>
          ))}
        </span>
      ) : null}
    </Field>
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
    <Field label={label} hint={hint}>
      <textarea
        className={cx(inputClass, 'resize-y leading-relaxed')}
        rows={rows}
        value={text}
        placeholder={placeholder}
        onChange={(e) => {
          setText(e.target.value)
          onChange(splitLines(e.target.value))
        }}
      />
    </Field>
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

const itemCardClass = 'flex flex-col gap-4 rounded-[13px] border border-line bg-ink-900/45 p-4'
const itemHeadClass = 'flex items-center gap-2.5'
const itemIndexClass =
  'inline-grid h-6 min-w-7 flex-none place-items-center rounded-[6px] border border-accent/20 bg-accent/10 px-1.5 font-mono text-[10px] text-accent-strong'
const emptyBoxClass =
  'rounded-[13px] border border-dashed border-line-strong bg-white/[0.015] px-4 py-3.5 text-xs leading-relaxed text-faint'
const sectionClass = cx(cardClass, 'flex flex-col gap-4 p-5 xl:p-6')

function projectHasRepo(project: ProjectItem, repo: GithubRepo): boolean {
  const full = repo.fullName.trim().toLowerCase()
  const url = repo.htmlUrl.trim().toLowerCase()
  const pFull = (project.repoFullName || '').trim().toLowerCase()
  const pUrl = (project.repoUrl || '').trim().toLowerCase()
  if (pFull && full && pFull === full) return true
  if (pUrl && url && pUrl === url) return true
  return Boolean(
    project.source === 'github' &&
      !pFull &&
      !pUrl &&
      project.name.trim().toLowerCase() === repo.name.trim().toLowerCase()
  )
}

type RepoFilter = 'all' | 'original' | 'fork'

export default function ProfilePage(props: ProfilePageProps): ReactElement {
  const {
    profile,
    settings,
    status,
    llmReady,
    onChange,
    onChangeSettings,
    onToast,
    onNavigate
  } = props
  const { lang, t } = useI18n()
  const [importing, setImporting] = useState(false)
  const [extracting, setExtracting] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)

  const [repos, setRepos] = useState<GithubRepo[] | null>(null)
  const [repoLogin, setRepoLogin] = useState('')
  const [reposLoading, setReposLoading] = useState(false)
  const [repoError, setRepoError] = useState<string | null>(null)
  const [repoQuery, setRepoQuery] = useState('')
  const [repoFilter, setRepoFilter] = useState<RepoFilter>('all')
  const [hideArchived, setHideArchived] = useState(false)
  const [showToken, setShowToken] = useState(false)

  const aiAvailable = llmReady
  const resumeChars = profile.resumeText.trim().length

  const set = (patch: Partial<CareerProfile>): void => onChange({ ...profile, ...patch })
  const setLink = (index: number, patch: Partial<ProfileLink>): void =>
    set({ links: profile.links.map((l, i) => (i === index ? { ...l, ...patch } : l)) })
  const setExp = (index: number, patch: Partial<ExperienceItem>): void =>
    set({ experiences: profile.experiences.map((e, i) => (i === index ? { ...e, ...patch } : e)) })
  const setProject = (index: number, patch: Partial<ProjectItem>): void =>
    set({ projects: profile.projects.map((p, i) => (i === index ? { ...p, ...patch } : p)) })
  const setStory = (index: number, patch: Partial<StoryItem>): void =>
    set({ stories: profile.stories.map((s, i) => (i === index ? { ...s, ...patch } : s)) })
  const setEducation = (index: number, patch: Partial<EducationItem>): void =>
    set({
      education: profile.education.map((e, i) => (i === index ? { ...e, ...patch } : e))
    })
  const setLeadership = (index: number, patch: Partial<ExperienceItem>): void =>
    set({ leadership: profile.leadership.map((e, i) => (i === index ? { ...e, ...patch } : e)) })
  const setAward = (index: number, patch: Partial<AwardItem>): void =>
    set({ awards: profile.awards.map((a, i) => (i === index ? { ...a, ...patch } : a)) })

  const importFile = async (file: File): Promise<void> => {
    setImporting(true)
    try {
      const base64 = await fileToBase64(file)
      const result = await window.podium.profile.parseResume({ name: file.name, base64 })
      if (result.error) {
        onToast(t(result.error), 'error')
        if (!result.text) return
      } else {
        const pagesLabel = result.pages
          ? ` · ${t(result.pages === 1 ? '1 halaman' : '{n} halaman', { n: result.pages })}`
          : ''
        onToast(
          t('Mengimpor {name}{pages} — teks disimpan di bawah.', {
            name: file.name,
            pages: pagesLabel
          }),
          'success'
        )
      }
      set({ resumeText: result.text })
    } catch (err) {
      onToast(
        t('Gagal membaca {name}: {detail}', {
          name: file.name,
          detail: t(errorText(err))
        }),
        'error'
      )
    } finally {
      setImporting(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const onFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0]
    if (file) void importFile(file)
  }

  const onDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault()
    setDragOver(false)
    const file = event.dataTransfer.files?.[0]
    if (file) void importFile(file)
  }

  const extractWithAi = async (): Promise<void> => {
    const text = profile.resumeText.trim()
    if (!text) {
      onToast(t('Impor resume atau tempel teksnya terlebih dahulu.'), 'error')
      return
    }
    if (!aiAvailable) {
      onToast(
        t(
          'Siapkan penyedia AI (OpenCode gratis, atau Gemini/GPT lewat CLI laptop/kunci API) di Pengaturan untuk memakai ekstraksi AI.'
        ),
        'error'
      )
      return
    }
    setExtracting(true)
    try {
      const prompt = buildProfileExtractPrompt(text)
      const requestId = `profile-${uid()}`
      const raw = await new Promise<string>((resolve, reject) => {
        let acc = ''
        let settled = false
        const off = window.podium.llm.onEvent((ev) => {
          if (ev.requestId !== requestId) return
          if (ev.type === 'delta' && ev.text) acc += ev.text
          else if (ev.type === 'done') {
            if (settled) return
            settled = true
            off()
            resolve(acc)
          } else if (ev.type === 'error') {
            if (settled) return
            settled = true
            off()
            reject(new Error((ev.message && t(ev.message)) || t('Ekstraksi AI gagal.')))
          }
        })
        void window.podium.llm
          .stream({
            requestId,
            task: 'profile',
            system: prompt.system,
            user: prompt.user,
            json: true,
            temperature: 0.2,
            maxOutputTokens: 3600
          })
          .then((res) => {
            if (!res.ok && !settled) {
              settled = true
              off()
              reject(
                new Error((res.error && t(res.error)) || t('Tidak dapat memulai permintaan AI.'))
              )
            }
          })
          .catch((err) => {
            if (!settled) {
              settled = true
              off()
              reject(err instanceof Error ? err : new Error(String(err)))
            }
          })
      })
      const parsed = parseJsonLoose(raw)
      if (!parsed) throw new Error(t('Respons AI bukan JSON yang valid. Coba lagi.'))
      onChange(mergeExtracted(profile, parsed))
      onToast(t('Profil diekstrak dari resume Anda — tinjau dan ubah di bawah.'), 'success')
    } catch (err) {
      onToast(t('Ekstraksi gagal: {detail}', { detail: t(errorText(err)) }), 'error')
    } finally {
      setExtracting(false)
    }
  }

  const loadDefaultProfile = (): void => {
    onChange(buildSampleProfile())
    onToast(
      t('Profil Anda dimuat ulang dari data bawaan — tinjau dan sesuaikan lagi bila perlu.'),
      'success'
    )
  }

  const githubErrorMessage = (code: string, detail: string): string => {
    switch (code) {
      case 'auth':
        return t(
          'Token GitHub ditolak. Periksa apakah token masih berlaku dan memiliki izin membaca repositori.'
        )
      case 'not-found':
        return t(
          'Pengguna GitHub tidak ditemukan. Periksa nama pengguna, atau isi token untuk akun privat.'
        )
      case 'rate-limit':
        return t(
          'Batas permintaan GitHub tercapai. Tunggu sebentar atau tambahkan token GitHub untuk batas lebih tinggi.'
        )
      case 'network':
        return t(
          'Tidak dapat terhubung ke GitHub. Periksa koneksi internet Anda lalu coba lagi.'
        )
      default:
        return t('Gagal memuat repositori GitHub: {detail}', {
          detail: detail ? t(detail) : t('kesalahan tidak diketahui')
        })
    }
  }

  const loadRepos = async (): Promise<void> => {
    if (reposLoading) return
    const username = settings.githubUsername.trim()
    const token = settings.githubToken.trim()
    if (!username && !token) {
      setRepoError(t('Masukkan nama pengguna GitHub atau token terlebih dahulu.'))
      return
    }
    setReposLoading(true)
    setRepoError(null)
    try {
      const res = await window.podium.github.listRepos({
        username: username || undefined,
        token: token || undefined
      })
      if (!res.ok) {
        setRepos(null)
        setRepoError(githubErrorMessage(res.code, res.error))
        return
      }
      setRepos(res.repos)
      setRepoLogin(res.login ?? username)
    } catch (err) {
      setRepos(null)
      setRepoError(
        t('Gagal memuat repositori GitHub: {detail}', { detail: errorText(err) })
      )
    } finally {
      setReposLoading(false)
    }
  }

  const addRepo = (repo: GithubRepo): void => {
    const description =
      repo.description.trim() || (repo.topics.length > 0 ? repo.topics.join(', ') : '')
    const tech: string[] = []
    const seen = new Set<string>()
    for (const raw of [repo.language, ...repo.topics]) {
      const value = raw.trim()
      const key = value.toLowerCase()
      if (!value || seen.has(key)) continue
      seen.add(key)
      tech.push(value)
    }
    const next: ProjectItem = {
      name: repo.name,
      description,
      tech,
      highlights: [],
      source: 'github',
      repoUrl: repo.htmlUrl,
      repoFullName: repo.fullName,
      language: repo.language || undefined,
      stars: Number.isFinite(repo.stars) ? repo.stars : undefined
    }
    set({ projects: [next, ...profile.projects] })
    onToast(
      t('{name} ditambahkan ke proyek — deskripsi bisa diubah di bawah.', { name: repo.name }),
      'success'
    )
  }

  const removeRepo = (repo: GithubRepo): void => {
    set({ projects: profile.projects.filter((project) => !projectHasRepo(project, repo)) })
    onToast(t('{name} dihapus dari proyek.', { name: repo.name }), 'info')
  }

  const visibleRepos = useMemo(() => {
    if (!repos) return []
    const q = repoQuery.trim().toLowerCase()
    return repos.filter((repo) => {
      if (repoFilter === 'original' && repo.fork) return false
      if (repoFilter === 'fork' && !repo.fork) return false
      if (hideArchived && repo.archived) return false
      if (!q) return true
      return [repo.name, repo.fullName, repo.description, repo.language, ...repo.topics].some(
        (field) => field.toLowerCase().includes(q)
      )
    })
  }, [repos, repoQuery, repoFilter, hideArchived])

  const checks = getProfileChecks(profile)
  const completed = checks.filter((check) => check.ok).length
  const score = profileScore(profile)

  const countLabel = (n: number, singular: string, plural: string): string =>
    t(n === 1 ? singular : plural, { n })

  return (
    <div className="flex h-full animate-page-in flex-col gap-5 overflow-y-auto px-7 pt-6 pb-8 xl:px-8">
      <PageHeader
        eyebrow={t('Profil karier')}
        title={
          <>
            {t('Karier Anda,')} <em>{t('siap dibicarakan')}</em>.
          </>
        }
        lede={t(
          'Semua di sini mendasari jawaban copilot pada pengalaman nyata Anda. Impor resume untuk memulai cepat, lalu sempurnakan yang penting. Tidak ada yang meninggalkan perangkat ini kecuali saat Anda meminta jawaban atau ekstraksi dari penyedia AI yang Anda pilih.'
        )}
        actions={
          <>
            <SaveState status={status} />
            <Button variant="ghost" onClick={loadDefaultProfile}>
              <RefreshIcon size={14} /> {t('Muat profil saya')}
            </Button>
          </>
        }
      />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(280px,320px)]">
        <div className="flex min-w-0 flex-col gap-5">
          <section className={sectionClass}>
            <CardHead
              title={t('Resume')}
              sub={t('Impor berkas PDF, DOCX, TXT, atau Markdown. Berkas diurai di perangkat ini.')}
              action={
                <>
                  <Button
                    variant="soft"
                    size="sm"
                    onClick={() => fileRef.current?.click()}
                    disabled={importing}
                  >
                    <UploadIcon size={15} /> {importing ? t('Membaca…') : t('Pilih berkas')}
                  </Button>
                  <input
                    ref={fileRef}
                    type="file"
                    className="sr-only"
                    accept=".pdf,.docx,.txt,.md,.markdown"
                    onChange={onFileChange}
                  />
                </>
              }
            />

            <div
              className={cx(
                'flex items-center gap-3 rounded-[12px] border border-dashed px-4 py-3.5 text-xs leading-relaxed transition',
                dragOver
                  ? 'border-accent/60 bg-accent/[0.07] text-paper'
                  : 'border-line-strong bg-white/[0.02] text-muted'
              )}
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver(true)
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
            >
              <UploadIcon size={18} className="flex-none text-accent" />
              <span>
                {t(
                  'Letakkan resume Anda di sini, atau tempel teksnya di bawah. Berkas asli tetap di komputer Anda.'
                )}
              </span>
            </div>

            <Field
              label={t('Teks resume')}
              hint={t(
                '{count} karakter tersimpan · teks lengkap disertakan dalam prompt (hingga batas tertentu) agar detail halus tidak hilang.',
                { count: formatNumber(resumeChars, lang) }
              )}
            >
              <textarea
                className={cx(monoInputClass, 'min-h-[170px] resize-y leading-relaxed')}
                rows={8}
                value={profile.resumeText}
                placeholder={t(
                  'Tempel teks resume Anda di sini, atau impor berkas di atas…'
                )}
                onChange={(e) => set({ resumeText: e.target.value })}
              />
            </Field>

            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="primary"
                size="sm"
                onClick={() => void extractWithAi()}
                disabled={extracting || resumeChars === 0 || !aiAvailable}
              >
                {extracting ? t('Mengekstrak…') : t('Isi profil otomatis dengan AI')}
              </Button>
              <span className="min-w-[220px] flex-1 text-[11.5px] leading-relaxed text-faint">
                {aiAvailable
                  ? t(
                      'Menggunakan penyedia AI yang Anda pilih untuk menyusun resume menjadi kolom di bawah — termasuk kontak, tautan, pendidikan, kepemimpinan, dan penghargaan.'
                    )
                  : t(
                      'Siapkan OpenCode gratis atau Gemini/GPT (lewat CLI laptop/kunci API) di Pengaturan untuk mengisi otomatis — atau isi kolom di bawah secara manual.'
                    )}
              </span>
            </div>
          </section>

          <section className={sectionClass}>
            <CardHead
              title={t('Dasar-dasar')}
              sub={t('Cara Anda ingin diperkenalkan dalam 30 detik.')}
            />
            <div className="grid gap-4 md:grid-cols-2">
              <Field label={t('Nama lengkap')}>
                <input
                  className={inputClass}
                  value={profile.name}
                  placeholder={t('mis. Nama Lengkap')}
                  onChange={(e) => set({ name: e.target.value })}
                />
              </Field>
              <Field label={t('Headline')}>
                <input
                  className={inputClass}
                  value={profile.headline}
                  placeholder={t('mis. Full-Stack Developer')}
                  onChange={(e) => set({ headline: e.target.value })}
                />
              </Field>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <Field label={t('Lokasi')}>
                <input
                  className={inputClass}
                  value={profile.location}
                  placeholder={t('mis. Yogyakarta, Indonesia')}
                  onChange={(e) => set({ location: e.target.value })}
                />
              </Field>
              <Field label={t('Email')}>
                <input
                  className={inputClass}
                  type="email"
                  value={profile.email}
                  placeholder="nama@email.com"
                  onChange={(e) => set({ email: e.target.value })}
                />
              </Field>
              <Field label={t('Telepon')}>
                <input
                  className={inputClass}
                  type="tel"
                  value={profile.phone}
                  placeholder="+62 8xx-xxxx-xxxx"
                  onChange={(e) => set({ phone: e.target.value })}
                />
              </Field>
            </div>
            <Field label={t('Ringkasan profesional')}>
              <textarea
                className={cx(inputClass, 'resize-y leading-relaxed')}
                rows={3}
                value={profile.summary}
                placeholder={t(
                  'Dua atau tiga kalimat: apa yang Anda kerjakan, bidang terkuat Anda, dan apa yang Anda cari.'
                )}
                onChange={(e) => set({ summary: e.target.value })}
              />
            </Field>
            <TagsInput
              label={t('Keahlian')}
              values={profile.skills}
              onChange={(skills) => set({ skills })}
              placeholder={t('Go, Python, PostgreSQL, Desain sistem…')}
              hint={t('Pisahkan dengan koma atau baris baru.')}
            />
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
                    {t('Tautan')}
                  </span>
                  <span className="mt-1 block text-[11.5px] leading-relaxed text-faint">
                    {t('Portofolio, GitHub, LinkedIn, blog, atau media sosial.')}
                  </span>
                </div>
                <Button
                  variant="soft"
                  size="sm"
                  onClick={() => set({ links: [...profile.links, { label: '', url: '' }] })}
                >
                  <PlusIcon size={15} /> {t('Tambah tautan')}
                </Button>
              </div>
              {profile.links.length === 0 ? (
                <div className={emptyBoxClass}>
                  {t('Belum ada tautan — tambahkan portofolio atau profil profesional Anda.')}
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {profile.links.map((link, index) => (
                    <div
                      key={index}
                      className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] items-center gap-2"
                    >
                      <input
                        className={inputClass}
                        value={link.label}
                        placeholder={t('Label (mis. GitHub)')}
                        aria-label={t('Label tautan {n}', { n: index + 1 })}
                        onChange={(e) => setLink(index, { label: e.target.value })}
                      />
                      <input
                        className={monoInputClass}
                        value={link.url}
                        placeholder="https://…"
                        aria-label={t('URL tautan {n}', { n: index + 1 })}
                        spellCheck={false}
                        onChange={(e) => setLink(index, { url: e.target.value })}
                      />
                      <IconButton
                        size="sm"
                        onClick={() =>
                          set({ links: profile.links.filter((_, i) => i !== index) })
                        }
                        aria-label={t('Hapus tautan {n}', { n: index + 1 })}
                        title={t('Hapus tautan')}
                      >
                        <TrashIcon size={15} />
                      </IconButton>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className={sectionClass}>
            <CardHead
              title={t('Pengalaman')}
              sub={t(
                'Posisi dengan pencapaian konkret — angka dan hasil membuat jawaban kredibel.'
              )}
              action={
                <Button
                  variant="soft"
                  size="sm"
                  onClick={() =>
                    set({
                      experiences: [
                        { company: '', role: '', period: '', highlights: [] },
                        ...profile.experiences
                      ]
                    })
                  }
                >
                  <PlusIcon size={15} /> {t('Tambah posisi')}
                </Button>
              }
            />
            {profile.experiences.length === 0 ? (
              <div className={emptyBoxClass}>
                {t(
                  'Belum ada posisi. Tambahkan posisi terbaru Anda lebih dulu — satu posisi kuat lebih baik daripada daftar tipis.'
                )}
              </div>
            ) : null}
            <div className="flex flex-col gap-3">
              {profile.experiences.map((exp, index) => (
                <div key={index} className={itemCardClass}>
                  <div className={itemHeadClass}>
                    <span className={itemIndexClass}>
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-paper">
                      {exp.role || t('Posisi baru')}
                      {exp.company ? ` · ${exp.company}` : ''}
                    </span>
                    <IconButton
                      size="sm"
                      onClick={() =>
                        set({ experiences: profile.experiences.filter((_, i) => i !== index) })
                      }
                      aria-label={t('Hapus posisi {n}', { n: index + 1 })}
                      title={t('Hapus posisi')}
                    >
                      <TrashIcon size={15} />
                    </IconButton>
                  </div>
                  <div className="grid gap-4 md:grid-cols-3">
                    <Field label={t('Posisi')}>
                      <input
                        className={inputClass}
                        value={exp.role}
                        placeholder="Senior Backend Engineer"
                        onChange={(e) => setExp(index, { role: e.target.value })}
                      />
                    </Field>
                    <Field label={t('Perusahaan')}>
                      <input
                        className={inputClass}
                        value={exp.company}
                        placeholder={t('Nama perusahaan')}
                        onChange={(e) => setExp(index, { company: e.target.value })}
                      />
                    </Field>
                    <Field label={t('Periode')}>
                      <input
                        className={inputClass}
                        value={exp.period}
                        placeholder="2022 — Sekarang"
                        onChange={(e) => setExp(index, { period: e.target.value })}
                      />
                    </Field>
                  </div>
                  <LinesInput
                    label={t('Poin pencapaian')}
                    values={exp.highlights}
                    onChange={(highlights) => setExp(index, { highlights })}
                    rows={3}
                    placeholder={t(
                      'Memangkas waktu respons API 40% lewat caching dan query tuning\nMemimpin migrasi layanan pembayaran ke arsitektur event-driven'
                    )}
                    hint={t(
                      'Satu pencapaian per baris. Mulai dengan kata kerja aksi dan sertakan hasil.'
                    )}
                  />
                </div>
              ))}
            </div>
          </section>

          <section className={sectionClass}>
            <CardHead
              title={t('Proyek')}
              sub={t(
                'Proyek yang menunjukkan keahlian Anda — dengan dampak atau keputusan teknis yang menarik untuk dibicarakan.'
              )}
              action={
                <Button
                  variant="soft"
                  size="sm"
                  onClick={() =>
                    set({
                      projects: [
                        {
                          name: '',
                          description: '',
                          tech: [],
                          highlights: [],
                          source: 'manual'
                        },
                        ...profile.projects
                      ]
                    })
                  }
                >
                  <PlusIcon size={15} /> {t('Tambah proyek')}
                </Button>
              }
            />

            <div className="flex flex-col gap-4 rounded-[14px] border border-line bg-ink-950/40 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 max-w-[620px]">
                  <Eyebrow>{t('Dari GitHub')}</Eyebrow>
                  <h3 className="display-title mt-1.5 text-[22px] text-paper">
                    {t('Impor dari GitHub')}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted">
                    {t(
                      'Muat semua repositori Anda, lalu pilih yang layak masuk profil. Deskripsi diisi dari deskripsi atau topik repositori — bukan README — dan bisa diubah bebas setelah ditambahkan.'
                    )}
                  </p>
                </div>
                {repos !== null && repoLogin ? <Chip tone="steel">@{repoLogin}</Chip> : null}
              </div>

              <form
                className="flex flex-col gap-4"
                onSubmit={(e) => {
                  e.preventDefault()
                  void loadRepos()
                }}
              >
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label={t('Nama pengguna GitHub')}>
                    <input
                      className={monoInputClass}
                      value={settings.githubUsername}
                      placeholder={t('mis. octocat')}
                      onChange={(e) => onChangeSettings({ githubUsername: e.target.value })}
                      autoComplete="off"
                      spellCheck={false}
                    />
                  </Field>
                  <Field
                    label={
                      <>
                        {t('Token akses pribadi')} <OptionalTag />
                      </>
                    }
                    hint={
                      <>
                        {t(
                          'Token hanya disimpan di berkas pengaturan lokal dan dipakai untuk membaca repositori. Untuk repositori privat, aktifkan cakupan'
                        )}{' '}
                        <code className="rounded-[4px] border border-line bg-white/[0.05] px-1.5 py-0.5 font-mono text-[0.86em] text-accent-strong">
                          repo
                        </code>
                        .{' '}
                        <a
                          className={linkButtonClass}
                          href="https://github.com/settings/tokens/new?scopes=repo&description=Podium"
                          target="_blank"
                          rel="noreferrer noopener"
                        >
                          {t('Buat token di GitHub')} <ArrowRightIcon size={11} />
                        </a>
                      </>
                    }
                  >
                    <div className="flex items-center gap-2">
                      <input
                        className={cx(monoInputClass, 'min-w-0 flex-1')}
                        type={showToken ? 'text' : 'password'}
                        value={settings.githubToken}
                        placeholder={t('ghp_… (opsional)')}
                        onChange={(e) => onChangeSettings({ githubToken: e.target.value })}
                        autoComplete="off"
                        spellCheck={false}
                      />
                      <IconButton
                        size="sm"
                        onClick={() => setShowToken((value) => !value)}
                        aria-label={showToken ? t('Sembunyikan token') : t('Tampilkan token')}
                        title={showToken ? t('Sembunyikan token') : t('Tampilkan token')}
                      >
                        {showToken ? <EyeOffIcon size={15} /> : <EyeIcon size={15} />}
                      </IconButton>
                    </div>
                  </Field>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Button type="submit" variant="soft" size="sm" disabled={reposLoading}>
                    <RefreshIcon size={14} />{' '}
                    {reposLoading
                      ? t('Memuat repositori…')
                      : repos
                        ? t('Muat ulang repositori')
                        : t('Muat repositori')}
                  </Button>
                  <span className="min-w-[220px] flex-1 text-[11.5px] leading-relaxed text-faint">
                    {t(
                      'Repositori publik cukup dengan nama pengguna. Tambahkan token untuk repositori privat dan batas permintaan yang lebih tinggi.'
                    )}
                  </span>
                </div>
              </form>

              {repoError ? (
                <div className="flex items-start gap-2.5 rounded-[12px] border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-[#ffc9bf]">
                  <AlertIcon size={14} className="mt-0.5 flex-none" />
                  <span>{repoError}</span>
                </div>
              ) : null}

              {repos !== null ? (
                repos.length === 0 ? (
                  <div className={emptyBoxClass}>
                    {t('Akun GitHub ini tidak memiliki repositori yang terlihat.')}
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <div className="relative min-w-[180px] flex-1">
                        <SearchIcon
                          size={14}
                          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint"
                        />
                        <input
                          className={cx(inputClass, 'py-1.5 pl-8 text-xs')}
                          value={repoQuery}
                          onChange={(e) => setRepoQuery(e.target.value)}
                          placeholder={t('Cari nama, bahasa, atau topik…')}
                          aria-label={t('Cari repositori')}
                        />
                      </div>
                      <select
                        className={cx(
                          inputClass,
                          'h-8 w-auto cursor-pointer py-1 text-[11.5px] [&>option]:bg-ink-850'
                        )}
                        value={repoFilter}
                        onChange={(e) => setRepoFilter(e.target.value as RepoFilter)}
                        aria-label={t('Filter repositori')}
                      >
                        <option value="all">{t('Semua')}</option>
                        <option value="original">{t('Tanpa fork')}</option>
                        <option value="fork">{t('Hanya fork')}</option>
                      </select>
                      <label className="inline-flex cursor-pointer items-center gap-2 text-[11.5px] text-muted">
                        <input
                          type="checkbox"
                          className="h-3.5 w-3.5 cursor-pointer accent-accent"
                          checked={hideArchived}
                          onChange={(e) => setHideArchived(e.target.checked)}
                        />
                        {t('Sembunyikan arsip')}
                      </label>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-faint">
                      <span>
                        {t('{shown} dari {total} repositori', {
                          shown: visibleRepos.length,
                          total: repos.length
                        })}
                      </span>
                      <span>{t('Diurutkan dari yang terbaru diperbarui')}</span>
                    </div>
                    {visibleRepos.length === 0 ? (
                      <div className={emptyBoxClass}>
                        {t('Tidak ada repositori yang cocok dengan pencarian atau filter.')}
                      </div>
                    ) : (
                      <div className="flex max-h-[460px] flex-col gap-2 overflow-y-auto pr-1">
                        {visibleRepos.map((repo) => {
                          const added = profile.projects.some((project) =>
                            projectHasRepo(project, repo)
                          )
                          const updatedAt = repo.updatedAt ? Date.parse(repo.updatedAt) : NaN
                          return (
                            <div
                              key={repo.id || repo.fullName}
                              className="flex flex-col gap-2.5 rounded-[13px] border border-line bg-ink-900/45 p-3.5"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2.5">
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <a
                                      href={repo.htmlUrl}
                                      target="_blank"
                                      rel="noreferrer noopener"
                                      className="truncate text-[13px] font-semibold text-paper transition hover:text-accent-strong"
                                    >
                                      {repo.name}
                                    </a>
                                    {repo.private ? <Chip tone="steel">{t('Privat')}</Chip> : null}
                                    {repo.fork ? <Chip>{t('Fork')}</Chip> : null}
                                    {repo.archived ? <Chip tone="warn">{t('Arsip')}</Chip> : null}
                                  </div>
                                  <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[10px] text-faint">
                                    {repo.language ? <span>{repo.language}</span> : null}
                                    {repo.stars > 0 ? (
                                      <span>
                                        {t('{n} bintang', {
                                          n: formatNumber(repo.stars, lang)
                                        })}
                                      </span>
                                    ) : null}
                                    {Number.isFinite(updatedAt) ? (
                                      <span>
                                        {t('Diperbarui {date}', {
                                          date: formatDate(updatedAt, lang)
                                        })}
                                      </span>
                                    ) : null}
                                  </div>
                                </div>
                                {added ? (
                                  <div className="flex items-center gap-1.5">
                                    <Chip tone="ok">
                                      <CheckIcon size={11} /> {t('Ditambahkan')}
                                    </Chip>
                                    <IconButton
                                      size="sm"
                                      onClick={() => removeRepo(repo)}
                                      aria-label={t('Hapus {name} dari proyek', {
                                        name: repo.name
                                      })}
                                      title={t('Hapus dari proyek')}
                                    >
                                      <TrashIcon size={14} />
                                    </IconButton>
                                  </div>
                                ) : (
                                  <Button variant="soft" size="sm" onClick={() => addRepo(repo)}>
                                    <PlusIcon size={14} /> {t('Tambahkan')}
                                  </Button>
                                )}
                              </div>
                              <p className="m-0 text-[11.5px] leading-relaxed text-muted">
                                {repo.description.trim() || t('Tanpa deskripsi di GitHub.')}
                              </p>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              ) : null}
            </div>

            {profile.projects.length === 0 ? (
              <div className={emptyBoxClass}>
                {t('Belum ada proyek. Tambahkan manual, atau impor dari GitHub di atas.')}
              </div>
            ) : null}
            <div className="flex flex-col gap-3">
              {profile.projects.map((project, index) => {
                const fromGithub =
                  project.source === 'github' ||
                  Boolean(project.repoFullName || project.repoUrl)
                return (
                  <div key={index} className={itemCardClass}>
                    <div className={itemHeadClass}>
                      <span className={itemIndexClass}>
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-paper">
                        {project.name || t('Proyek baru')}
                      </span>
                      <IconButton
                        size="sm"
                        onClick={() =>
                          set({ projects: profile.projects.filter((_, i) => i !== index) })
                        }
                        aria-label={t('Hapus proyek {n}', { n: index + 1 })}
                        title={t('Hapus proyek')}
                      >
                        <TrashIcon size={15} />
                      </IconButton>
                    </div>
                    {fromGithub ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <Chip tone="accent">GitHub</Chip>
                        {project.repoUrl ? (
                          <a
                            className={linkButtonClass}
                            href={project.repoUrl}
                            target="_blank"
                            rel="noreferrer noopener"
                          >
                            {project.repoFullName || t('Buka repositori')}{' '}
                            <ArrowRightIcon size={12} />
                          </a>
                        ) : project.repoFullName ? (
                          <span className="font-mono text-[11px] text-muted">
                            {project.repoFullName}
                          </span>
                        ) : null}
                        {project.language ? <Chip>{project.language}</Chip> : null}
                        {typeof project.stars === 'number' && project.stars > 0 ? (
                          <Chip>
                            {t('{n} bintang', { n: formatNumber(project.stars, lang) })}
                          </Chip>
                        ) : null}
                      </div>
                    ) : null}
                    <div className="grid gap-4 md:grid-cols-2">
                      <Field label={t('Nama proyek')}>
                        <input
                          className={inputClass}
                          value={project.name}
                          placeholder={t('Nama proyek atau repositori')}
                          onChange={(e) => setProject(index, { name: e.target.value })}
                        />
                      </Field>
                      <Field label={t('Teknologi')} hint={t('Pisahkan dengan koma.')}>
                        <input
                          className={inputClass}
                          value={project.tech.join(', ')}
                          placeholder="TypeScript, Go, PostgreSQL…"
                          onChange={(e) => setProject(index, { tech: splitTags(e.target.value) })}
                        />
                      </Field>
                    </div>
                    <Field
                      label={t('Deskripsi')}
                      hint={
                        fromGithub
                          ? t(
                              'Diisi dari deskripsi/topik repositori, bukan README — ubah bebas di sini.'
                            )
                          : undefined
                      }
                    >
                      <textarea
                        className={cx(inputClass, 'resize-y leading-relaxed')}
                        rows={3}
                        value={project.description}
                        placeholder={t('Fungsinya dan untuk siapa, dalam satu atau dua kalimat.')}
                        onChange={(e) => setProject(index, { description: e.target.value })}
                      />
                    </Field>
                    <LinesInput
                      label={t('Poin pencapaian')}
                      values={project.highlights}
                      onChange={(highlights) => setProject(index, { highlights })}
                      rows={2}
                      placeholder={t(
                        'Meningkatkan latensi pencarian 40%\nDipakai 2.000 pengguna aktif…'
                      )}
                      hint={t('Satu pencapaian per baris. Fokus pada dampak bila ada.')}
                    />
                  </div>
                )
              })}
            </div>
          </section>

          <section className={sectionClass}>
            <CardHead
              title={t('Pendidikan')}
              sub={t('Studi formal, bootcamp, atau pelatihan yang relevan dengan posisi target.')}
              action={
                <Button
                  variant="soft"
                  size="sm"
                  onClick={() =>
                    set({
                      education: [
                        { institution: '', degree: '', period: '', details: [] },
                        ...profile.education
                      ]
                    })
                  }
                >
                  <PlusIcon size={15} /> {t('Tambah pendidikan')}
                </Button>
              }
            />
            {profile.education.length === 0 ? (
              <div className={emptyBoxClass}>
                {t(
                  'Belum ada riwayat pendidikan — tambahkan institusi, gelar, dan periode studi Anda.'
                )}
              </div>
            ) : null}
            <div className="flex flex-col gap-3">
              {profile.education.map((edu, index) => (
                <div key={index} className={itemCardClass}>
                  <div className={itemHeadClass}>
                    <span className={itemIndexClass}>
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-paper">
                      {edu.degree || edu.institution || t('Pendidikan baru')}
                    </span>
                    <IconButton
                      size="sm"
                      onClick={() =>
                        set({ education: profile.education.filter((_, i) => i !== index) })
                      }
                      aria-label={t('Hapus pendidikan')}
                      title={t('Hapus pendidikan')}
                    >
                      <TrashIcon size={15} />
                    </IconButton>
                  </div>
                  <div className="grid gap-4 md:grid-cols-3">
                    <Field label={t('Institusi')}>
                      <input
                        className={inputClass}
                        value={edu.institution}
                        placeholder={t('Universitas / sekolah')}
                        onChange={(e) => setEducation(index, { institution: e.target.value })}
                      />
                    </Field>
                    <Field label={t('Gelar / jurusan')}>
                      <input
                        className={inputClass}
                        value={edu.degree}
                        placeholder={t('S1 Informatika')}
                        onChange={(e) => setEducation(index, { degree: e.target.value })}
                      />
                    </Field>
                    <Field label={t('Periode')}>
                      <input
                        className={inputClass}
                        value={edu.period}
                        placeholder={t('Agu 2023 — Sep 2027')}
                        onChange={(e) => setEducation(index, { period: e.target.value })}
                      />
                    </Field>
                  </div>
                  <LinesInput
                    label={t('Detail')}
                    values={edu.details}
                    onChange={(details) => setEducation(index, { details })}
                    rows={2}
                    placeholder={t('IPK, mata kuliah relevan, atau kegiatan kampus…')}
                    hint={t('Satu detail per baris.')}
                  />
                </div>
              ))}
            </div>
          </section>

          <section className={sectionClass}>
            <CardHead
              title={t('Kepemimpinan & organisasi')}
              sub={t(
                'Peran organisasi, komunitas, atau kepanitiaan — berguna untuk pertanyaan perilaku dan kepemimpinan.'
              )}
              action={
                <Button
                  variant="soft"
                  size="sm"
                  onClick={() =>
                    set({
                      leadership: [
                        { company: '', role: '', period: '', highlights: [] },
                        ...profile.leadership
                      ]
                    })
                  }
                >
                  <PlusIcon size={15} /> {t('Tambah peran')}
                </Button>
              }
            />
            {profile.leadership.length === 0 ? (
              <div className={emptyBoxClass}>
                {t(
                  'Belum ada pengalaman kepemimpinan atau organisasi — tambahkan peran yang pernah Anda jalani.'
                )}
              </div>
            ) : null}
            <div className="flex flex-col gap-3">
              {profile.leadership.map((item, index) => (
                <div key={index} className={itemCardClass}>
                  <div className={itemHeadClass}>
                    <span className={itemIndexClass}>
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-paper">
                      {item.role || item.company || t('Peran baru')}
                    </span>
                    <IconButton
                      size="sm"
                      onClick={() =>
                        set({ leadership: profile.leadership.filter((_, i) => i !== index) })
                      }
                      aria-label={t('Hapus peran')}
                      title={t('Hapus peran')}
                    >
                      <TrashIcon size={15} />
                    </IconButton>
                  </div>
                  <div className="grid gap-4 md:grid-cols-3">
                    <Field label={t('Peran / jabatan')}>
                      <input
                        className={inputClass}
                        value={item.role}
                        placeholder={t('Ketua divisi / anggota')}
                        onChange={(e) => setLeadership(index, { role: e.target.value })}
                      />
                    </Field>
                    <Field label={t('Organisasi')}>
                      <input
                        className={inputClass}
                        value={item.company}
                        placeholder={t('Nama organisasi atau komunitas')}
                        onChange={(e) => setLeadership(index, { company: e.target.value })}
                      />
                    </Field>
                    <Field label={t('Periode')}>
                      <input
                        className={inputClass}
                        value={item.period}
                        placeholder="2024 — Sekarang"
                        onChange={(e) => setLeadership(index, { period: e.target.value })}
                      />
                    </Field>
                  </div>
                  <LinesInput
                    label={t('Poin kontribusi')}
                    values={item.highlights}
                    onChange={(highlights) => setLeadership(index, { highlights })}
                    rows={2}
                    placeholder={t('Mengoordinasikan program kerja…\nMemimpin tim lintas divisi…')}
                    hint={t('Satu kontribusi atau hasil per baris.')}
                  />
                </div>
              ))}
            </div>
          </section>

          <section className={sectionClass}>
            <CardHead
              title={t('Penghargaan & kompetisi')}
              sub={t(
                'Prestasi, beasiswa, hackathon, atau sertifikasi yang memperkuat cerita Anda.'
              )}
              action={
                <Button
                  variant="soft"
                  size="sm"
                  onClick={() =>
                    set({
                      awards: [{ title: '', issuer: '', year: '' }, ...profile.awards]
                    })
                  }
                >
                  <PlusIcon size={15} /> {t('Tambah penghargaan')}
                </Button>
              }
            />
            {profile.awards.length === 0 ? (
              <div className={emptyBoxClass}>
                {t(
                  'Belum ada penghargaan — tambahkan prestasi atau sertifikasi yang relevan.'
                )}
              </div>
            ) : null}
            <div className="flex flex-col gap-3">
              {profile.awards.map((award, index) => (
                <div key={index} className={itemCardClass}>
                  <div className={itemHeadClass}>
                    <span className={itemIndexClass}>
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-paper">
                      {award.title || t('Penghargaan baru')}
                    </span>
                    <IconButton
                      size="sm"
                      onClick={() =>
                        set({ awards: profile.awards.filter((_, i) => i !== index) })
                      }
                      aria-label={t('Hapus penghargaan')}
                      title={t('Hapus penghargaan')}
                    >
                      <TrashIcon size={15} />
                    </IconButton>
                  </div>
                  <div className="grid gap-4 md:grid-cols-3">
                    <Field label={t('Nama penghargaan')}>
                      <input
                        className={inputClass}
                        value={award.title}
                        placeholder={t('Juara 1 Hackathon…')}
                        onChange={(e) => setAward(index, { title: e.target.value })}
                      />
                    </Field>
                    <Field label={t('Penerbit / penyelenggara')}>
                      <input
                        className={inputClass}
                        value={award.issuer}
                        placeholder={t('Penyelenggara')}
                        onChange={(e) => setAward(index, { issuer: e.target.value })}
                      />
                    </Field>
                    <Field label={t('Tahun')}>
                      <input
                        className={inputClass}
                        value={award.year}
                        placeholder="2025"
                        onChange={(e) => setAward(index, { year: e.target.value })}
                      />
                    </Field>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className={sectionClass}>
            <CardHead
              title={t('Cerita andalan')}
              sub={t(
                'Cerita STAR untuk pertanyaan perilaku — perbedaan pendapat, kegagalan, kepemimpinan, tekanan.'
              )}
              action={
                <Button
                  variant="soft"
                  size="sm"
                  onClick={() =>
                    set({
                      stories: [
                        { title: '', situation: '', task: '', action: '', result: '' },
                        ...profile.stories
                      ]
                    })
                  }
                >
                  <PlusIcon size={15} /> {t('Tambah cerita')}
                </Button>
              }
            />
            {profile.stories.length === 0 ? (
              <div className={emptyBoxClass}>
                {t(
                  'Belum ada cerita. Siapkan dua atau tiga situasi nyata yang bisa Anda sesuaikan dengan sebagian besar pertanyaan perilaku.'
                )}
              </div>
            ) : null}
            <div className="flex flex-col gap-3">
              {profile.stories.map((story, index) => (
                <div key={index} className={itemCardClass}>
                  <div className={itemHeadClass}>
                    <span className={itemIndexClass}>
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-paper">
                      {story.title || t('Cerita baru')}
                    </span>
                    <IconButton
                      size="sm"
                      onClick={() =>
                        set({ stories: profile.stories.filter((_, i) => i !== index) })
                      }
                      aria-label={t('Hapus cerita')}
                      title={t('Hapus cerita')}
                    >
                      <TrashIcon size={15} />
                    </IconButton>
                  </div>
                  <Field label={t('Judul')}>
                    <input
                      className={inputClass}
                      value={story.title}
                      placeholder={t(
                        'mis. Perbedaan pendapat dengan rekan tim soal penulisan ulang checkout'
                      )}
                      onChange={(e) => setStory(index, { title: e.target.value })}
                    />
                  </Field>
                  <div className="grid gap-4 md:grid-cols-2">
                    <Field label={t('Situasi')}>
                      <textarea
                        className={cx(inputClass, 'resize-y leading-relaxed')}
                        rows={3}
                        value={story.situation}
                        onChange={(e) => setStory(index, { situation: e.target.value })}
                      />
                    </Field>
                    <Field label={t('Tugas')}>
                      <textarea
                        className={cx(inputClass, 'resize-y leading-relaxed')}
                        rows={3}
                        value={story.task}
                        onChange={(e) => setStory(index, { task: e.target.value })}
                      />
                    </Field>
                    <Field label={t('Tindakan')}>
                      <textarea
                        className={cx(inputClass, 'resize-y leading-relaxed')}
                        rows={3}
                        value={story.action}
                        onChange={(e) => setStory(index, { action: e.target.value })}
                      />
                    </Field>
                    <Field label={t('Hasil')}>
                      <textarea
                        className={cx(inputClass, 'resize-y leading-relaxed')}
                        rows={3}
                        value={story.result}
                        onChange={(e) => setStory(index, { result: e.target.value })}
                      />
                    </Field>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-1">
          <section className={cx(cardClass, 'p-5')}>
            <div className="flex items-center gap-3.5">
              <span className="display-title grid h-14 w-14 flex-none place-items-center rounded-[12px] bg-accent text-[22px] text-accent-ink">
                {initials(profile.name, 'P')}
              </span>
              <div className="min-w-0">
                <div className="truncate text-[15px] font-semibold text-paper">
                  {profile.name.trim() || t('Nama Anda')}
                </div>
                <div className="mt-0.5 truncate text-xs text-muted">
                  {profile.headline.trim() || t('Tambahkan headline')}
                </div>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {profile.location.trim() ? (
                <Chip className="max-w-full">
                  <span className="truncate">{profile.location}</span>
                </Chip>
              ) : null}
              {profile.email.trim() ? (
                <Chip className="max-w-full">
                  <span className="truncate">{profile.email}</span>
                </Chip>
              ) : null}
              {profile.skills.slice(0, 3).map((skill, index) => (
                <Chip key={`${skill}-${index}`} tone="steel">
                  {skill}
                </Chip>
              ))}
              {profile.skills.length > 3 ? (
                <Chip tone="steel">+{profile.skills.length - 3}</Chip>
              ) : null}
            </div>
            <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3 font-mono text-[9.5px] tracking-wide text-faint uppercase">
              <span>
                {countLabel(profile.experiences.length, '1 pengalaman', '{n} pengalaman')}
              </span>
              <span>{countLabel(profile.projects.length, '1 proyek', '{n} proyek')}</span>
              <span>{countLabel(profile.stories.length, '1 cerita', '{n} cerita')}</span>
            </div>
          </section>

          <section className={cx(cardClass, 'p-5')}>
            <Eyebrow>{t('Kekuatan profil')}</Eyebrow>
            <div className="mt-4 flex items-center gap-4">
              <ProgressRing value={score / 100} size={92} stroke={7}>
                <span className="display-title text-[24px] text-paper">
                  {score}
                  <span className="font-sans text-xs font-medium text-muted">%</span>
                </span>
              </ProgressRing>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-paper">
                  {score >= 100
                    ? t('Siap sepenuhnya')
                    : score >= 70
                      ? t('Hampir lengkap')
                      : t('Perlu dilengkapi')}
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                  {t(
                    '{done} dari {total} bagian sudah terisi. Bagian yang kosong tetap bisa Anda lengkapi kapan saja.',
                    { done: completed, total: checks.length }
                  )}
                </p>
              </div>
            </div>
            <ul className="mt-4 flex list-none flex-col gap-2 p-0">
              {checks.map((check) => (
                <li
                  key={check.label}
                  className={cx(
                    'flex items-center gap-2.5 text-xs',
                    check.ok ? 'text-paper-2' : 'text-muted'
                  )}
                >
                  <span
                    className={cx(
                      'grid h-5 w-5 flex-none place-items-center rounded-[5px] border',
                      check.ok
                        ? 'border-ok/30 bg-ok/15 text-ok'
                        : 'border-line bg-white/[0.03] text-faint'
                    )}
                  >
                    {check.ok ? (
                      <CheckIcon size={11} />
                    ) : (
                      <span className="h-1 w-1 rounded-[1px] bg-faint" />
                    )}
                  </span>
                  {t(check.label)}
                </li>
              ))}
            </ul>
            <Button
              variant="primary"
              size="sm"
              className="mt-4 w-full"
              onClick={() => onNavigate('live')}
            >
              {t('Coba di Copilot langsung')} <ArrowRightIcon size={14} />
            </Button>
            <p className="mt-3 text-[11px] leading-relaxed text-faint">
              {t(
                'Jawaban hanya mengklaim apa yang ada di profil ini. Jaga agar jujur dan spesifik.'
              )}
            </p>
          </section>
        </aside>
      </div>
    </div>
  )
}
