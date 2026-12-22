import type {
  AnswerLanguage,
  CareerProfile,
  Settings,
  TranscriptEntry
} from './types'

export function languageInstruction(lang: AnswerLanguage): string {
  if (lang === 'en') return 'Write the answer in English.'
  if (lang === 'id') return 'Tulis jawabannya dalam Bahasa Indonesia yang natural.'
  return "Detect the language of the interviewer's question — it can be in ANY language (Indonesian, English, Spanish, Japanese, Arabic, code-switching, etc.). Reply in the same language as the question; if it is mixed, use the dominant language. Never default to English just because these instructions are written in English."
}

export function profileDigest(profile: CareerProfile, resumeChars = 3500): string {
  const lines: string[] = []
  if (profile.name) lines.push(`Name: ${profile.name}`)
  if (profile.headline) lines.push(`Headline: ${profile.headline}`)
  if (profile.summary) lines.push(`Summary: ${profile.summary}`)
  const contact = [
    profile.location?.trim() ? `Location: ${profile.location.trim()}` : '',
    profile.email?.trim() ? `Email: ${profile.email.trim()}` : '',
    profile.phone?.trim() ? `Phone: ${profile.phone.trim()}` : ''
  ].filter(Boolean)
  if (contact.length) lines.push(contact.join(' | '))
  if (profile.links?.length) {
    const links = profile.links
      .filter((link) => link.label.trim() || link.url.trim())
      .map((link) => `${link.label.trim() || 'Link'}: ${link.url.trim()}`)
    if (links.length) lines.push(`Links: ${links.join(' | ')}`)
  }
  if (profile.skills.length) lines.push(`Skills: ${profile.skills.join(', ')}`)

  if (profile.experiences.length) {
    lines.push('', 'Experience:')
    for (const exp of profile.experiences) {
      const head = [exp.role, exp.company].filter(Boolean).join(' at ')
      lines.push(`- ${head}${exp.period ? ` (${exp.period})` : ''}`)
      for (const h of exp.highlights) {
        if (h.trim()) lines.push(`  - ${h.trim()}`)
      }
    }
  }

  if (profile.projects.length) {
    lines.push('', 'Projects:')
    for (const p of profile.projects) {
      const tech = p.tech.length ? ` [${p.tech.join(', ')}]` : ''
      lines.push(`- ${p.name}${tech}: ${p.description}`)
      for (const h of p.highlights) {
        if (h.trim()) lines.push(`  - ${h.trim()}`)
      }
    }
  }

  if (profile.stories.length) {
    lines.push('', 'Signature stories:')
    for (const s of profile.stories) {
      lines.push(`- ${s.title}`)
      if (s.situation) lines.push(`  Situation: ${s.situation}`)
      if (s.task) lines.push(`  Task: ${s.task}`)
      if (s.action) lines.push(`  Action: ${s.action}`)
      if (s.result) lines.push(`  Result: ${s.result}`)
    }
  }

  if (profile.education?.length) {
    lines.push('', 'Education:')
    for (const edu of profile.education) {
      const head = [edu.degree, edu.institution].filter(Boolean).join(' at ')
      lines.push(`- ${head}${edu.period ? ` (${edu.period})` : ''}`)
      for (const d of edu.details ?? []) {
        if (d.trim()) lines.push(`  - ${d.trim()}`)
      }
    }
  }

  if (profile.leadership?.length) {
    lines.push('', 'Leadership & organizations:')
    for (const item of profile.leadership) {
      const head = [item.role, item.company].filter(Boolean).join(' at ')
      lines.push(`- ${head}${item.period ? ` (${item.period})` : ''}`)
      for (const h of item.highlights ?? []) {
        if (h.trim()) lines.push(`  - ${h.trim()}`)
      }
    }
  }

  if (profile.awards?.length) {
    lines.push('', 'Awards & competitions:')
    for (const award of profile.awards) {
      const title = award.title.trim()
      if (!title) continue
      const issuer = award.issuer.trim() ? ` — ${award.issuer.trim()}` : ''
      const year = award.year.trim() ? `${award.year.trim()} · ` : ''
      lines.push(`- ${year}${title}${issuer}`)
    }
  }

  const resume = (profile.resumeText || '').trim()
  if (resume) {
    lines.push('', 'Resume (verbatim, may be truncated):', resume.slice(0, resumeChars))
  }

  if (lines.length === 0) {
    return 'No candidate profile has been filled in yet. Do not invent specific employers, dates, metrics, or technologies; give a strong general answer framework with obvious placeholders the candidate can personalise out loud.'
  }
  return lines.join('\n')
}

function jobDigest(settings: Pick<Settings, 'targetRole' | 'jobDescription'>, jdChars = 2500): string {
  const parts: string[] = []
  if (settings.targetRole.trim()) parts.push(`Target role: ${settings.targetRole.trim()}`)
  if (settings.jobDescription.trim()) parts.push(`Job description:\n${settings.jobDescription.trim().slice(0, jdChars)}`)
  return parts.length ? parts.join('\n\n') : 'No specific role or job description provided.'
}

function conversationDigest(history: TranscriptEntry[], maxChars = 3200): string {
  const finals = history.filter((e) => e.final && (e.speaker === 'interviewer' || e.speaker === 'candidate'))
  const tail = finals.slice(-14)
  if (!tail.length) return '(no conversation yet)'
  let text = tail
    .map((e) => `${e.speaker === 'interviewer' ? 'Interviewer' : 'Candidate'}: ${e.text}`)
    .join('\n')
  if (text.length > maxChars) text = text.slice(text.length - maxChars)
  return text
}

