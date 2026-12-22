export type Speaker = 'interviewer' | 'candidate' | 'system'

export interface TranscriptEntry {
  id: string
  speaker: Speaker
  text: string
  ts: number
  final: boolean
}

export interface ExperienceItem {
  company: string
  role: string
  period: string
  highlights: string[]
}

export interface ProjectItem {
  name: string
  description: string
  tech: string[]
  highlights: string[]
}

export interface StoryItem {
  title: string
  situation: string
  task: string
  action: string
  result: string
}

export interface ProfileLink {
  label: string
  url: string
}

export interface EducationItem {
  institution: string
  degree: string
  period: string
  details: string[]
}

export interface AwardItem {
  title: string
  issuer: string
  year: string
}

export interface CareerProfile {
  name: string
  headline: string
  summary: string
  location: string
  email: string
  phone: string
  links: ProfileLink[]
  skills: string[]
  experiences: ExperienceItem[]
  projects: ProjectItem[]
  stories: StoryItem[]
  education: EducationItem[]
  leadership: ExperienceItem[]
  awards: AwardItem[]
  resumeText: string
  updatedAt: number
}

export type AiProvider = 'gemini' | 'openai' | 'opencode'
export type SttLanguage = 'en' | 'id' | 'multi'
export type AnswerLanguage = 'auto' | 'en' | 'id'
export type AnswerMode = 'full' | 'glance'

