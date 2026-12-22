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

export default function ProfilePage(props: ProfilePageProps): ReactElement {
  const { profile, status, llmReady, onChange, onToast, onNavigate } = props
  const [importing, setImporting] = useState(false)
  const [extracting, setExtracting] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)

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
        onToast(result.error, 'error')
        if (!result.text) return
      } else {
        onToast(
          `Mengimpor ${file.name}${result.pages ? ` · ${result.pages} halaman` : ''} — teks disimpan di bawah.`,
          'success'
        )
      }
      set({ resumeText: result.text })
    } catch (err) {
      onToast(`Gagal membaca ${file.name}: ${errorText(err)}`, 'error')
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
      onToast('Impor resume atau tempel teksnya terlebih dahulu.', 'error')
      return
    }
    if (!aiAvailable) {
      onToast(
        'Siapkan penyedia AI (OpenCode gratis, atau Gemini/GPT lewat CLI laptop/kunci API) di Pengaturan untuk memakai ekstraksi AI.',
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
            reject(new Error(ev.message || 'Ekstraksi AI gagal.'))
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
              reject(new Error(res.error || 'Tidak dapat memulai permintaan AI.'))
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
      if (!parsed) throw new Error('Respons AI bukan JSON yang valid. Coba lagi.')
      onChange(mergeExtracted(profile, parsed))
      onToast('Profil diekstrak dari resume Anda — tinjau dan ubah di bawah.', 'success')
    } catch (err) {
      onToast(`Ekstraksi gagal: ${errorText(err)}`, 'error')
    } finally {
      setExtracting(false)
    }
  }

  const loadDefaultProfile = (): void => {
    onChange(buildSampleProfile())
    onToast(
      'Profil Anda dimuat ulang dari data bawaan — tinjau dan sesuaikan lagi bila perlu.',
      'success'
    )
  }

  const checks = [
    { label: 'Nama dan headline', ok: Boolean(profile.name.trim() && profile.headline.trim()) },
    { label: 'Ringkasan profesional singkat', ok: profile.summary.trim().length >= 40 },
    {
      label: 'Kontak atau tautan',
      ok: Boolean(
        profile.location.trim() ||
          profile.email.trim() ||
          profile.phone.trim() ||
          profile.links.some((link) => link.label.trim() || link.url.trim())
      )
    },
    { label: 'Minimal tiga keahlian', ok: profile.skills.length >= 3 },
    {
      label: 'Pengalaman dengan pencapaian',
      ok: profile.experiences.some((e) => e.highlights.some((h) => h.trim().length > 0))
    },
    {
      label: 'Proyek yang menonjol',
      ok: profile.projects.some((p) => p.name.trim() || p.description.trim())
    },
    {
      label: 'Pendidikan atau pelatihan',
      ok: profile.education.some((e) => e.institution.trim() || e.degree.trim())
    },
    {
      label: 'Cerita STAR',
      ok: profile.stories.some((s) => s.title.trim() && (s.action.trim() || s.result.trim()))
    },
    {
      label: 'Kepemimpinan atau penghargaan',
      ok:
        profile.leadership.some((item) => item.role.trim() || item.company.trim()) ||
        profile.awards.some((award) => award.title.trim())
    }
  ]
  const score = Math.round((checks.filter((c) => c.ok).length / checks.length) * 100)

  return (
    <div className="page profile-page">
      <div className="page-head">
        <div className="page-head-copy">
          <div className="eyebrow">Profil karier</div>
          <h1 className="display">Karier Anda, siap dibicarakan.</h1>
          <p className="lede">
            Semua di sini mendasari jawaban copilot pada pengalaman nyata Anda. Impor resume untuk
            memulai cepat, lalu sempurnakan yang penting. Tidak ada yang meninggalkan perangkat ini
            kecuali saat Anda meminta jawaban atau ekstraksi dari penyedia AI yang Anda pilih.
          </p>
        </div>
        <div className="page-actions">
          <span className={cx('save-state', status === 'saving' && 'saving')}>
            {status === 'saving' ? 'Menyimpan…' : <><CheckIcon size={13} /> Tersimpan secara lokal</>}
          </span>
          <button type="button" className="btn btn-ghost" onClick={loadDefaultProfile}>
            <SparklesIcon size={15} /> Muat profil saya
          </button>
        </div>
      </div>

      <div className="profile-layout">
        <div className="profile-main">
          <section className="card">
            <div className="card-head">
              <div>
                <h2 className="card-title">Resume</h2>
                <p className="card-sub">
                  Impor berkas PDF, DOCX, TXT, atau Markdown. Berkas diurai di perangkat ini.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() => fileRef.current?.click()}
                disabled={importing}
              >
                <UploadIcon size={15} /> {importing ? 'Membaca…' : 'Pilih berkas'}
              </button>
              <input
                ref={fileRef}
                type="file"
                className="visually-hidden"
                accept=".pdf,.docx,.txt,.md,.markdown"
                onChange={onFileChange}
              />
            </div>

            <div
              className={cx('dropzone', dragOver && 'dragover')}
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver(true)
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
            >
              <UploadIcon size={18} />
              <span>
                Letakkan resume Anda di sini, atau tempel teksnya di bawah. Berkas asli tetap di
                komputer Anda.
              </span>
            </div>

            <label className="field">
              <span className="field-label">Teks resume</span>
              <textarea
                className="input textarea mono-input"
                rows={8}
                value={profile.resumeText}
                placeholder="Tempel teks resume Anda di sini, atau impor berkas di atas…"
                onChange={(e) => set({ resumeText: e.target.value })}
              />
              <span className="field-hint">
                {resumeChars.toLocaleString('id-ID')} karakter tersimpan · teks lengkap disertakan
                dalam prompt (hingga batas tertentu) agar detail halus tidak hilang.
              </span>
            </label>

            <div className="resume-actions">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void extractWithAi()}
                disabled={extracting || resumeChars === 0 || !aiAvailable}
              >
                <SparklesIcon size={14} />
                {extracting ? 'Mengekstrak…' : 'Isi profil otomatis dengan AI'}
              </button>
              <span className="field-hint">
                {aiAvailable
                  ? 'Menggunakan penyedia AI yang Anda pilih untuk menyusun resume menjadi kolom di bawah — termasuk kontak, tautan, pendidikan, kepemimpinan, dan penghargaan.'
                  : 'Siapkan OpenCode gratis atau Gemini/GPT (lewat CLI laptop/kunci API) di Pengaturan untuk mengisi otomatis — atau isi kolom di bawah secara manual.'}
              </span>
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <h2 className="card-title">Dasar-dasar</h2>
                <p className="card-sub">Cara Anda ingin diperkenalkan dalam 30 detik.</p>
              </div>
            </div>
            <div className="form-grid two">
              <label className="field">
                <span className="field-label">Nama lengkap</span>
                <input
                  className="input"
                  value={profile.name}
                  placeholder="mis. Nama Lengkap"
                  onChange={(e) => set({ name: e.target.value })}
                />
              </label>
              <label className="field">
                <span className="field-label">Headline</span>
                <input
                  className="input"
                  value={profile.headline}
                  placeholder="mis. Full-Stack Developer"
                  onChange={(e) => set({ headline: e.target.value })}
                />
              </label>
            </div>
            <div className="form-grid three">
              <label className="field">
                <span className="field-label">Lokasi</span>
                <input
                  className="input"
                  value={profile.location}
                  placeholder="mis. Yogyakarta, Indonesia"
                  onChange={(e) => set({ location: e.target.value })}
                />
              </label>
              <label className="field">
                <span className="field-label">Email</span>
                <input
                  className="input"
                  type="email"
                  value={profile.email}
                  placeholder="nama@email.com"
                  onChange={(e) => set({ email: e.target.value })}
                />
              </label>
              <label className="field">
                <span className="field-label">Telepon</span>
                <input
                  className="input"
                  type="tel"
                  value={profile.phone}
                  placeholder="+62 8xx-xxxx-xxxx"
                  onChange={(e) => set({ phone: e.target.value })}
                />
              </label>
            </div>
            <label className="field">
              <span className="field-label">Ringkasan profesional</span>
              <textarea
                className="input textarea"
                rows={3}
                value={profile.summary}
                placeholder="Dua atau tiga kalimat: apa yang Anda kerjakan, bidang terkuat Anda, dan apa yang Anda cari."
                onChange={(e) => set({ summary: e.target.value })}
              />
            </label>
            <TagsInput
              label="Keahlian"
              values={profile.skills}
              onChange={(skills) => set({ skills })}
              placeholder="Go, Python, PostgreSQL, Desain sistem…"
              hint="Pisahkan dengan koma atau baris baru."
            />
            <div className="field">
              <div className="link-editor-head">
                <div>
                  <span className="field-label">Tautan</span>
                  <span className="field-hint">
                    Portofolio, GitHub, LinkedIn, blog, atau media sosial.
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={() => set({ links: [...profile.links, { label: '', url: '' }] })}
                >
                  <PlusIcon size={15} /> Tambah tautan
                </button>
              </div>
              {profile.links.length === 0 ? (
                <div className="empty-box">
                  Belum ada tautan — tambahkan portofolio atau profil profesional Anda.
                </div>
              ) : (
                <div className="link-list">
                  {profile.links.map((link, index) => (
                    <div key={index} className="link-edit-row">
                      <input
                        className="input link-label"
                        value={link.label}
                        placeholder="Label (mis. GitHub)"
                        aria-label={`Label tautan ${index + 1}`}
                        onChange={(e) => setLink(index, { label: e.target.value })}
                      />
                      <input
                        className="input mono-input link-url"
                        value={link.url}
                        placeholder="https://…"
                        aria-label={`URL tautan ${index + 1}`}
                        spellCheck={false}
                        onChange={(e) => setLink(index, { url: e.target.value })}
                      />
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm"
                        onClick={() =>
                          set({ links: profile.links.filter((_, i) => i !== index) })
                        }
                        aria-label={`Hapus tautan ${index + 1}`}
                        title="Hapus tautan"
                      >
                        <TrashIcon size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <h2 className="card-title">Pengalaman</h2>
                <p className="card-sub">
                  Posisi dengan pencapaian konkret — angka dan hasil membuat jawaban kredibel.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() =>
                  set({
                    experiences: [
                      { company: '', role: '', period: '', highlights: [] },
                      ...profile.experiences
                    ]
                  })
                }
              >
                <PlusIcon size={15} /> Tambah posisi
              </button>
            </div>
            {profile.experiences.length === 0 ? (
              <div className="empty-box">
                Belum ada posisi. Tambahkan posisi terbaru Anda lebih dulu — satu posisi kuat lebih
                baik daripada daftar tipis.
              </div>
            ) : null}
            <div className="item-list">
              {profile.experiences.map((exp, index) => (
                <div key={index} className="item-card">
                  <div className="item-card-head">
                    <span className="item-index">{String(index + 1).padStart(2, '0')}</span>
                    <span className="item-title">
                      {exp.role || exp.company || 'Posisi baru'}
                    </span>
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      onClick={() =>
                        set({ experiences: profile.experiences.filter((_, i) => i !== index) })
                      }
                      aria-label="Hapus posisi"
                      title="Hapus posisi"
                    >
                      <TrashIcon size={15} />
                    </button>
                  </div>
                  <div className="form-grid three">
                    <label className="field">
                      <span className="field-label">Posisi</span>
                      <input
                        className="input"
                        value={exp.role}
                        placeholder="Senior Backend Engineer"
                        onChange={(e) => setExp(index, { role: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">Perusahaan</span>
                      <input
                        className="input"
                        value={exp.company}
                        placeholder="Nama perusahaan"
                        onChange={(e) => setExp(index, { company: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">Periode</span>
                      <input
                        className="input"
                        value={exp.period}
                        placeholder="2022 — Sekarang"
                        onChange={(e) => setExp(index, { period: e.target.value })}
                      />
                    </label>
                  </div>
                  <LinesInput
                    label="Poin pencapaian"
                    values={exp.highlights}
                    onChange={(highlights) => setExp(index, { highlights })}
                    rows={3}
                    placeholder={'Memimpin migrasi checkout ke layanan event-driven, menurunkan latensi p95 sebesar 75%.\nMembimbing empat engineer…'}
                    hint="Satu pencapaian per baris. Mulai dengan kata kerja aksi dan sertakan hasil."
                  />
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <h2 className="card-title">Proyek</h2>
                <p className="card-sub">Proyek sampingan, open source, atau sistem internal yang menonjol.</p>
              </div>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() =>
                  set({
                    projects: [
                      { name: '', description: '', tech: [], highlights: [] },
                      ...profile.projects
                    ]
                  })
                }
              >
                <PlusIcon size={15} /> Tambah proyek
              </button>
            </div>
            {profile.projects.length === 0 ? (
              <div className="empty-box">
                Belum ada proyek — tambahkan satu yang ingin Anda bicarakan selama lima menit.
              </div>
            ) : null}
            <div className="item-list">
              {profile.projects.map((project, index) => (
                <div key={index} className="item-card">
                  <div className="item-card-head">
                    <span className="item-index">{String(index + 1).padStart(2, '0')}</span>
                    <span className="item-title">{project.name || 'Proyek baru'}</span>
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      onClick={() =>
                        set({ projects: profile.projects.filter((_, i) => i !== index) })
                      }
                      aria-label="Hapus proyek"
                      title="Hapus proyek"
                    >
                      <TrashIcon size={15} />
                    </button>
                  </div>
                  <div className="form-grid two">
                    <label className="field">
                      <span className="field-label">Nama</span>
                      <input
                        className="input"
                        value={project.name}
                        placeholder="Nama proyek"
                        onChange={(e) => setProject(index, { name: e.target.value })}
                      />
                    </label>
                    <TagsInput
                      label="Tech stack"
                      values={project.tech}
                      onChange={(tech) => setProject(index, { tech })}
                      placeholder="Go, Redis, Docker"
                    />
                  </div>
                  <label className="field">
                    <span className="field-label">Deskripsi</span>
                    <textarea
                      className="input textarea"
                      rows={2}
                      value={project.description}
                      placeholder="Fungsinya dan untuk siapa, dalam satu atau dua kalimat."
                      onChange={(e) => setProject(index, { description: e.target.value })}
                    />
                  </label>
                  <LinesInput
                    label="Poin pencapaian"
                    values={project.highlights}
                    onChange={(highlights) => setProject(index, { highlights })}
                    rows={2}
                    placeholder="Satu detail atau hasil per baris…"
                  />
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <h2 className="card-title">Pendidikan</h2>
                <p className="card-sub">
                  Studi formal, bootcamp, atau pelatihan yang relevan dengan posisi target.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() =>
                  set({
                    education: [
                      { institution: '', degree: '', period: '', details: [] },
                      ...profile.education
                    ]
                  })
                }
              >
                <PlusIcon size={15} /> Tambah pendidikan
              </button>
            </div>
            {profile.education.length === 0 ? (
              <div className="empty-box">
                Belum ada riwayat pendidikan — tambahkan institusi, gelar, dan periode studi Anda.
              </div>
            ) : null}
            <div className="item-list">
              {profile.education.map((edu, index) => (
                <div key={index} className="item-card">
                  <div className="item-card-head">
                    <span className="item-index">{String(index + 1).padStart(2, '0')}</span>
                    <span className="item-title">
                      {edu.degree || edu.institution || 'Pendidikan baru'}
                    </span>
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      onClick={() =>
                        set({ education: profile.education.filter((_, i) => i !== index) })
                      }
                      aria-label="Hapus pendidikan"
                      title="Hapus pendidikan"
                    >
                      <TrashIcon size={15} />
                    </button>
                  </div>
                  <div className="form-grid three">
                    <label className="field">
                      <span className="field-label">Institusi</span>
                      <input
                        className="input"
                        value={edu.institution}
                        placeholder="Universitas / sekolah"
                        onChange={(e) => setEducation(index, { institution: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">Gelar / jurusan</span>
                      <input
                        className="input"
                        value={edu.degree}
                        placeholder="S1 Informatika"
                        onChange={(e) => setEducation(index, { degree: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">Periode</span>
                      <input
                        className="input"
                        value={edu.period}
                        placeholder="Agu 2023 — Sep 2027"
                        onChange={(e) => setEducation(index, { period: e.target.value })}
                      />
                    </label>
                  </div>
                  <LinesInput
                    label="Detail"
                    values={edu.details}
                    onChange={(details) => setEducation(index, { details })}
                    rows={2}
                    placeholder="IPK, mata kuliah relevan, atau kegiatan kampus…"
                    hint="Satu detail per baris."
                  />
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <h2 className="card-title">Kepemimpinan &amp; organisasi</h2>
                <p className="card-sub">
                  Peran organisasi, komunitas, atau kepanitiaan — berguna untuk pertanyaan perilaku
                  dan kepemimpinan.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() =>
                  set({
                    leadership: [
                      { company: '', role: '', period: '', highlights: [] },
                      ...profile.leadership
                    ]
                  })
                }
              >
                <PlusIcon size={15} /> Tambah peran
              </button>
            </div>
            {profile.leadership.length === 0 ? (
              <div className="empty-box">
                Belum ada pengalaman kepemimpinan atau organisasi — tambahkan peran yang pernah
                Anda jalani.
              </div>
            ) : null}
            <div className="item-list">
              {profile.leadership.map((item, index) => (
                <div key={index} className="item-card">
                  <div className="item-card-head">
                    <span className="item-index">{String(index + 1).padStart(2, '0')}</span>
                    <span className="item-title">
                      {item.role || item.company || 'Peran baru'}
                    </span>
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      onClick={() =>
                        set({ leadership: profile.leadership.filter((_, i) => i !== index) })
                      }
                      aria-label="Hapus peran"
                      title="Hapus peran"
                    >
                      <TrashIcon size={15} />
                    </button>
                  </div>
                  <div className="form-grid three">
                    <label className="field">
                      <span className="field-label">Peran / jabatan</span>
                      <input
                        className="input"
                        value={item.role}
                        placeholder="Ketua divisi / anggota"
                        onChange={(e) => setLeadership(index, { role: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">Organisasi</span>
                      <input
                        className="input"
                        value={item.company}
                        placeholder="Nama organisasi atau komunitas"
                        onChange={(e) => setLeadership(index, { company: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">Periode</span>
                      <input
                        className="input"
                        value={item.period}
                        placeholder="2024 — Sekarang"
                        onChange={(e) => setLeadership(index, { period: e.target.value })}
                      />
                    </label>
                  </div>
                  <LinesInput
                    label="Poin kontribusi"
                    values={item.highlights}
                    onChange={(highlights) => setLeadership(index, { highlights })}
                    rows={2}
                    placeholder={'Mengoordinasikan program kerja…\nMemimpin tim lintas divisi…'}
                    hint="Satu kontribusi atau hasil per baris."
                  />
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <h2 className="card-title">Penghargaan &amp; kompetisi</h2>
                <p className="card-sub">
                  Prestasi, beasiswa, hackathon, atau sertifikasi yang memperkuat cerita Anda.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() =>
                  set({
                    awards: [{ title: '', issuer: '', year: '' }, ...profile.awards]
                  })
                }
              >
                <PlusIcon size={15} /> Tambah penghargaan
              </button>
            </div>
            {profile.awards.length === 0 ? (
              <div className="empty-box">
                Belum ada penghargaan — tambahkan prestasi atau sertifikasi yang relevan.
              </div>
            ) : null}
            <div className="item-list">
              {profile.awards.map((award, index) => (
                <div key={index} className="item-card">
                  <div className="item-card-head">
                    <span className="item-index">{String(index + 1).padStart(2, '0')}</span>
                    <span className="item-title">{award.title || 'Penghargaan baru'}</span>
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      onClick={() => set({ awards: profile.awards.filter((_, i) => i !== index) })}
                      aria-label="Hapus penghargaan"
                      title="Hapus penghargaan"
                    >
                      <TrashIcon size={15} />
                    </button>
                  </div>
                  <div className="form-grid three">
                    <label className="field">
                      <span className="field-label">Nama penghargaan</span>
                      <input
                        className="input"
                        value={award.title}
                        placeholder="Juara 1 Hackathon…"
                        onChange={(e) => setAward(index, { title: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">Penerbit / penyelenggara</span>
                      <input
                        className="input"
                        value={award.issuer}
                        placeholder="Penyelenggara"
                        onChange={(e) => setAward(index, { issuer: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">Tahun</span>
                      <input
                        className="input"
                        value={award.year}
                        placeholder="2025"
                        onChange={(e) => setAward(index, { year: e.target.value })}
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <h2 className="card-title">Cerita andalan</h2>
                <p className="card-sub">
                  Cerita STAR untuk pertanyaan perilaku — perbedaan pendapat, kegagalan, kepemimpinan,
                  tekanan.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() =>
                  set({
                    stories: [
                      { title: '', situation: '', task: '', action: '', result: '' },
                      ...profile.stories
                    ]
                  })
                }
              >
                <PlusIcon size={15} /> Tambah cerita
              </button>
            </div>
            {profile.stories.length === 0 ? (
              <div className="empty-box">
                Belum ada cerita. Siapkan dua atau tiga situasi nyata yang bisa Anda sesuaikan dengan
                sebagian besar pertanyaan perilaku.
              </div>
            ) : null}
            <div className="item-list">
              {profile.stories.map((story, index) => (
                <div key={index} className="item-card">
                  <div className="item-card-head">
                    <span className="item-index">{String(index + 1).padStart(2, '0')}</span>
                    <span className="item-title">{story.title || 'Cerita baru'}</span>
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      onClick={() =>
                        set({ stories: profile.stories.filter((_, i) => i !== index) })
                      }
                      aria-label="Hapus cerita"
                      title="Hapus cerita"
                    >
                      <TrashIcon size={15} />
                    </button>
                  </div>
                  <label className="field">
                    <span className="field-label">Judul</span>
                    <input
                      className="input"
                      value={story.title}
                      placeholder="mis. Perbedaan pendapat dengan rekan tim soal penulisan ulang checkout"
                      onChange={(e) => setStory(index, { title: e.target.value })}
                    />
                  </label>
                  <div className="form-grid two">
                    <label className="field">
                      <span className="field-label">Situasi</span>
                      <textarea
                        className="input textarea"
                        rows={3}
                        value={story.situation}
                        onChange={(e) => setStory(index, { situation: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">Tugas</span>
                      <textarea
                        className="input textarea"
                        rows={3}
                        value={story.task}
                        onChange={(e) => setStory(index, { task: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">Tindakan</span>
                      <textarea
                        className="input textarea"
                        rows={3}
                        value={story.action}
                        onChange={(e) => setStory(index, { action: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">Hasil</span>
                      <textarea
                        className="input textarea"
                        rows={3}
                        value={story.result}
                        onChange={(e) => setStory(index, { result: e.target.value })}
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside className="profile-aside">
          <section className="card strength-card">
            <div className="eyebrow">Kekuatan profil</div>
            <div className="strength-score">
              <span className="strength-num">{score}</span>
              <span className="strength-unit">%</span>
            </div>
            <div className="strength-bar">
              <span style={{ width: `${score}%` }} />
            </div>
            <ul className="strength-list">
              {checks.map((check) => (
                <li key={check.label} className={cx(check.ok && 'ok')}>
                  <span className="strength-mark">{check.ok ? <CheckIcon size={12} /> : null}</span>
                  {check.label}
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="btn btn-primary btn-sm strength-cta"
              onClick={() => onNavigate('live')}
            >
              Coba di Copilot langsung <ArrowRightIcon size={14} />
            </button>
            <p className="rail-note">
              Jawaban hanya mengklaim apa yang ada di profil ini. Jaga agar jujur dan spesifik.
            </p>
          </section>
        </aside>
      </div>
    </div>
  )
}
