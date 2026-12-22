import { buildDefaultProfile } from '../../../shared/defaultProfile'
import type { CareerProfile, Settings } from '../../../shared/types'

export interface DemoScriptItem {
  question: string
  coding?: boolean
}

export type DemoLang = 'id' | 'en'

export const DEMO_SCRIPT: DemoScriptItem[] = [
  { question: 'Ceritakan tentang diri Anda.' },
  { question: 'Ceritakan proyek yang Anda banggakan.' },
  { question: 'Ceritakan saat Anda tidak setuju dengan rekan tim. Bagaimana Anda menanganinya?' },
  { question: 'Mengapa Anda tertarik dengan posisi ini?' },
  { question: 'Bagaimana Anda merancang rate limiter untuk sebuah API?', coding: true }
]

const ID_MARKERS =
  /\b(yang|dan|di|ke|dari|untuk|apa|apakah|bagaimana|gimana|kenapa|mengapa|ceritakan|jelaskan|sebutkan|saya|aku|anda|kamu|kalian|kami|kita|tidak|nggak|gak|bisa|dengan|atau|ini|itu|adalah|saat|ketika|pernah|proyek|posisi|peran|pekerjaan|perusahaan|kekuatan|kelemahan|kelebihan|kekurangan|tentang|sebagai|dalam|pada|akan|sudah|belum|mau|ingin|tolong|buat|buatkan|tulis|tuliskan|rancang|merancang|desain|menurut|kalau|jika|bagi|oleh|tersebut|diri|banggakan|bangga|tertarik|alasan|gaji|kompensasi|lima|tahun|masa|depan|rekan|tim|menangani|menyelesaikan|pengalaman|latar|belakang|contoh|bedanya|perbedaan|cara|kerja|kapan|siapa|mana|berapa|boleh|dapat)\b/gi

const EN_MARKERS =
  /\b(the|a|an|and|to|of|in|on|for|with|what|why|how|tell|describe|explain|walk|give|your|you|yourself|about|me|my|time|project|role|position|company|strength|weakness|would|could|should|can|do|does|did|is|are|was|were|have|has|had|we|they|this|that|it|design|implement|write|code|system|build|built|proud|disagree|teammate|handle|interested|reason|experience|when|where|which|who|if|biggest|greatest|worked|led|example|recent|recently|salary|future|years|five|least|most|hardest|challenge|introduce|background|skills|two|sum|lru|cache)\b/gi

const EN_SINGLE_START_RE =
  /^(tell|explain|describe|walk|what|why|how|design|implement|write|give|introduce|reverse|sort|find|return|calculate|merge|validate|search|traverse)\b/i

/**
 * Picks the language for Demo mode answers. An explicit answerLanguage
 * override always wins; under "auto" English is chosen only when the question
 * is clearly English, otherwise Indonesian is used (so any other language
 * falls back to Indonesian demo content).
 */
export function detectQuestionLang(
  question: string,
  settings: Pick<Settings, 'answerLanguage'>
): DemoLang {
  if (settings.answerLanguage === 'en') return 'en'
  if (settings.answerLanguage === 'id') return 'id'
  const q = (question || '').trim()
  const idScore = (q.match(ID_MARKERS) || []).length
  const enScore = (q.match(EN_MARKERS) || []).length
  if (enScore >= 2 && enScore > idScore) return 'en'
  if (enScore === 1 && idScore === 0 && EN_SINGLE_START_RE.test(q)) return 'en'
  return 'id'
}

function clean(text: string): string {
  return (text || '').trim().replace(/\s+/g, ' ')
}

function lowerFirst(text: string): string {
  const t = clean(text)
  return t ? t[0].toLowerCase() + t.slice(1) : t
}

function sentence(text: string): string {
  let t = clean(text)
  if (!t) return ''
  t = t[0].toUpperCase() + t.slice(1)
  if (!/[.!?]$/.test(t)) t += '.'
  return t
}

function stripEnd(text: string): string {
  return clean(text).replace(/[.!?]+$/, '')
}

function joinList(items: string[], max = 3, lang: DemoLang = 'en'): string {
  const arr = items.map(clean).filter(Boolean).slice(0, max)
  if (arr.length <= 1) return arr.join('')
  const last = lang === 'id' ? 'dan' : 'and'
  return `${arr.slice(0, -1).join(', ')} ${last} ${arr[arr.length - 1]}`
}

function topExp(profile: CareerProfile) {
  return profile.experiences.find((e) => clean(e.company) || clean(e.role))
}

function expHighlights(exp: ReturnType<typeof topExp>): string[] {
  return (exp?.highlights || []).map(clean).filter(Boolean)
}

function topProject(profile: CareerProfile) {
  return profile.projects.find((p) => clean(p.name) || clean(p.description))
}

function projHighlights(p: ReturnType<typeof topProject>): string[] {
  return (p?.highlights || []).map(clean).filter(Boolean)
}

function topStory(profile: CareerProfile) {
  return profile.stories.find((s) => clean(s.title) || clean(s.action))
}

/**
 * English demo copy for the seeded profile. The profile itself is written in
 * Indonesian (as shown in the Indonesian UI), so Demo mode in English uses
 * these hand-written equivalents instead of mixing Indonesian prose into an
 * English answer. User-edited English entries are detected and used as-is;
 * entries in another language fall back to language-neutral facts (role,
 * company, project name, tech stack).
 */
const seededProfile = buildDefaultProfile()
const seededExperience = seededProfile.experiences[0]
const seededProject = seededProfile.projects[0]
const seededStory = seededProfile.stories[0]

const SEEDED_EN_COPY = new Map<string, string>([
  [
    seededProfile.summary,
    'Full-stack and Web3 engineer designing interfaces in Figma and building internal ERP systems, realtime multiplayer apps, and AI agent payment prototypes. Ships across Next.js, Laravel, Rust, and Solidity with server-enforced rules and automated tests. Informatics undergraduate at Universitas Kristen Duta Wacana.'
  ],
  [
    seededExperience.highlights[0],
    'Built SIGMA Finance (Next.js, React, Prisma, MariaDB) with balanced double-entry journals (Debit = Credit), atomic CSV/XLSX batch import that blocks duplicate postings, 48 auto-categorization rules, P&L and Balance Sheet PDF exports, and 539 Vitest tests in CI.'
  ],
  [
    seededExperience.highlights[1],
    'Built SIGMA Document Archive (Next.js, node:sqlite, disk blobs) with unified attachments across 6 ERP tables, SHA-256 deduplication, 200 ms debounced full-text search over Tesseract OCR output, PDF/DOCX export, and append-only audit logs.'
  ],
  [
    seededExperience.highlights[2],
    'Built Annual Agenda (a 365-day MySQL planner) with keystroke latency cut from ~75 ms to 8–15 ms via grid windowing, and SIGMA Virtual Office (Phaser 3, Socket.IO, LiveKit SFU, PostgreSQL) with spatial audio privacy and 40 tests.'
  ],
  [
    seededProject.description,
    'An accounting ERP platform with balanced double-entry journals, batch CSV/XLSX import, and PDF financial report exports.'
  ],
  [
    seededProject.highlights[0],
    'Built double-entry journals that keep Debit = Credit, plus atomic CSV/XLSX batch import that blocks duplicate postings.'
  ],
  [
    seededProject.highlights[1],
    'Implemented 48 auto-categorization rules, P&L and Balance Sheet PDF exports, and 539 Vitest tests in CI.'
  ],
  [seededStory.title, 'Protecting ledger integrity during bulk imports in SIGMA Finance'],
  [
    seededStory.situation,
    'During my internship at PT. Gagas Anagata Semesta (ICHIBOT), I worked on SIGMA Finance, a finance ERP with double-entry journals, CSV/XLSX imports, and 539 Vitest tests in CI.'
  ],
  [
    seededStory.task,
    'Financial data imports had to be fast, but they could never produce duplicate postings or unbalanced journals.'
  ],
  [
    seededStory.action,
    'I built atomic validation that blocks duplicate postings and keeps Debit = Credit, added 48 auto-categorization rules, and closed the loop with Vitest tests in CI.'
  ],
  [
    seededStory.result,
    'The batch import and P&L/Balance Sheet PDF features are covered by 539 Vitest tests, so changes to accounting logic can be verified automatically.'
  ]
])

function looksEnglish(text: string): boolean {
  const t = clean(text)
  if (!t) return false
  const idScore = (t.match(ID_MARKERS) || []).length
  const enScore = (t.match(EN_MARKERS) || []).length
  return enScore >= 2 && enScore > idScore
}

function englishCopy(text: string): string {
  const t = clean(text)
  if (!t) return ''
  return SEEDED_EN_COPY.get(t) || (looksEnglish(t) ? t : '')
}

function truncateCue(text: string): string {
  const t = stripEnd(text)
  const words = t.split(' ')
  return words.length <= 8 ? t : words.slice(0, 8).join(' ')
}

const BEHAVIORAL_RE =
  /\b(disagree|conflict|difficult|failure|mistake|challenge|pressure|deadline|time you|example of|tell me about a time|had to|led a|lead a|tidak setuju|tidak sepakat|beda pendapat|perbedaan pendapat|konflik|sulit|kesulitan|kegagalan|gagal|kesalahan|tantangan|tekanan|tenggat|waktu ketika|saat ketika|pengalaman sulit|bekerja sama|rekan tim|rekan kerja|atasan|menangani masalah|pernah gagal|pernah salah)\b/i
const WHY_RE =
  /\b(why (do you want|this|our|are you interested)|why .*role|why .*company|why .*us|why should we|mengapa (anda|kamu) (tertarik|ingin|mau|memilih|melamar)|kenapa (anda|kamu) (tertarik|ingin|mau|memilih|melamar)|alasan (anda|kamu)|mengapa (posisi|peran|perusahaan) ini|kenapa (posisi|peran|perusahaan) ini|mengapa posisi ini|kenapa posisi ini|mengapa perusahaan ini|kenapa perusahaan ini|kenapa peran ini|mengapa peran ini|tertarik dengan posisi|tertarik pada posisi)\b/i
const INTRO_RE =
  /\b(tell me about yourself|introduce yourself|about you|walk me through your (resume|background)|your background|ceritakan (tentang )?(diri|diri anda|diri kamu|diri sendiri)|perkenalkan diri|tentang diri|profil (anda|kamu)|latar belakang (anda|kamu)|ceritakan latar belakang|kenalkan diri)\b/i
const PROJECT_RE =
  /\b(project|built|building|proud|technical challenge|hardest|most interesting|proyek|membangun|dibangun|bangga|banggakan|dibanggakan|tantangan teknis|paling sulit|paling menarik|pengalaman teknis)\b/i
const STRENGTH_RE =
  /\b(strength|good at|best at|kekuatan|kelebihan|keunggulan|paling (baik|bagus|kuat)|unggul|kompetensi)\b/i
const WEAKNESS_RE =
  /\b(weakness|improve|struggle|development area|kelemahan|kekurangan|perbaiki|tingkatkan|kesulitan|area pengembangan|masih belajar)\b/i
const FUTURE_RE =
  /\b(where do you see yourself|5 years|five years|career goals|future|5 tahun|lima tahun|rencana karier|tujuan karier|masa depan|ke depan|dalam beberapa tahun)\b/i
const SALARY_RE =
  /\b(salary|compensation|pay expectation|expected pay|gaji|kompensasi|upah|ekspektasi (gaji|bayaran)|harapan (gaji|bayaran)|besaran gaji)\b/i
const QUESTIONS_RE =
  /\b(questions for (us|me)|any questions|ada pertanyaan|ingin bertanya|mau bertanya|punya pertanyaan|ingin menanyakan)\b/i
const CODING_RE =
  /\b(rate limit|rate-limit|rate limiter|throttl|pembatas laju|design a|design an|system design|desain sistem|rancang|merancang|implementasi|implement|tulis (fungsi|kode|program)|buatkan (fungsi|kode|program)|algoritma|kompleksitas|struktur data|query sql|lru|two sum|debounce)\b/i

