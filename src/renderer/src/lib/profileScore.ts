import type { CareerProfile } from '../../../shared/types'

export interface ProfileCheck {
  label: string
  ok: boolean
}

export function getProfileChecks(profile: CareerProfile): ProfileCheck[] {
  return [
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
}

export function profileScore(profile: CareerProfile): number {
  const checks = getProfileChecks(profile)
  return Math.round((checks.filter((check) => check.ok).length / checks.length) * 100)
}
