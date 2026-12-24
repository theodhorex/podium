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

export const EN_DEMO_SCRIPT: DemoScriptItem[] = [
  { question: 'Tell me about yourself.' },
  { question: 'Tell me about a project you are proud of.' },
  { question: 'Tell me about a time you disagreed with a teammate. How did you handle it?' },
  { question: 'Why are you interested in this position?' },
  { question: 'How would you design a rate limiter for an API?', coding: true }
]

export function getDemoScript(lang: 'id' | 'en'): DemoScriptItem[] {
  return lang === 'en' ? EN_DEMO_SCRIPT : DEMO_SCRIPT
}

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

export function demoAnswer(question: string, profile: CareerProfile, settings: Settings): string {
  const q = question.toLowerCase()
  const lang = detectQuestionLang(question, settings)
  const id = lang === 'id'
  const exp = topExp(profile)
  const expHl = expHighlights(exp)
  const project = topProject(profile)
  const projHl = projHighlights(project)
  const story = topStory(profile)
  const expEn = expHl.map(englishCopy).filter(Boolean)
  const projEn = projHl.map(englishCopy).filter(Boolean)
  const summaryEn = englishCopy(profile.summary)
  const projectDescEn = project ? englishCopy(project.description) : ''
  const storyEn = story
    ? {
        title: englishCopy(story.title),
        situation: englishCopy(story.situation),
        task: englishCopy(story.task),
        action: englishCopy(story.action),
        result: englishCopy(story.result)
      }
    : null
  const skills = profile.skills.map(clean).filter(Boolean)
  const headline = clean(profile.headline)
  const target = clean(settings.targetRole) || (id ? 'posisi ini' : 'this role')

  if (BEHAVIORAL_RE.test(q)) {
    if (story) {
      const localized = id
        ? {
            title: clean(story.title),
            situation: clean(story.situation),
            task: clean(story.task),
            action: clean(story.action),
            result: clean(story.result)
          }
        : storyEn
      const parts = [
        localized?.title ? sentence(localized.title) : '',
        localized?.situation ? sentence(localized.situation) : '',
        localized?.task ? sentence(localized.task) : '',
        localized?.action ? sentence(localized.action) : '',
        localized?.result ? sentence(localized.result) : ''
      ].filter(Boolean)
      if (parts.length >= 2) {
        const takeaway = id
          ? 'Pelajaran yang saya ambil dari situ adalah tetap tenang, menyampaikan trade-off sejak awal, dan menjaga semua orang fokus pada hasil, bukan pada perbedaannya.'
          : 'What I took away from it was to stay calm, surface the trade-off early, and keep everyone focused on the outcome rather than the disagreement itself.'
        return `${parts.join(' ')} ${takeaway}`
      }
    }
    const ctx = id
      ? expHl[0] ||
        clean(profile.summary) ||
        'sebuah proyek yang prioritasnya berubah di akhir siklus'
      : expEn[0] ||
        summaryEn ||
        'a project where priorities shifted late in the cycle'
    if (id) {
      return `Contoh yang bagus adalah ${lowerFirst(stripEnd(ctx))}. Situasinya, kami harus menyelesaikan sesuatu dengan batasan nyata, dan tugas saya menjaga tim tetap selaras serta membuat trade-off menjadi jelas. Saya memecah masalahnya, menyepakati apa yang paling penting bersama orang-orang terkait, dan terus memberi kabar saat keadaan berubah. Pada akhirnya kami menyelesaikan bagian-bagian penting, dan saya belajar menyampaikan kekhawatiran lebih awal serta fokus pada tujuan bersama, bukan pada siapa yang benar.`
    }
    return `A good example is ${lowerFirst(stripEnd(ctx))}. The situation was that we had to deliver under real constraints, and my job was to keep the team aligned and make the trade-offs explicit. I broke the problem down, agreed on what mattered most with the people involved, and kept everyone updated as things changed. In the end we delivered on the important parts, and I learned to raise concerns early and focus on the shared goal rather than being right.`
  }

  if (INTRO_RE.test(q)) {
    if (id) {
      let out = `Saya ${headline || 'seorang engineer'}`
      if (exp && (clean(exp.role) || clean(exp.company))) {
        out += `, saat ini ${clean(exp.role) ? clean(exp.role) : 'bekerja'}${
          clean(exp.company) ? ` di ${clean(exp.company)}` : ''
        }`
      }
      out += '.'
      if (clean(profile.summary)) out += ` ${sentence(profile.summary)}`
      else if (expHl[0]) out += ` ${sentence(expHl[0])}`
      if (expHl[1]) out += ` Baru-baru ini, saya ${lowerFirst(stripEnd(expHl[1]))}.`
      if (skills.length) {
        out += ` Saya paling menikmati pekerjaan yang memadukan ${joinList(skills, 3, 'id')}.`
      }
      out += ` Saya tertarik pada ${target} karena ini kesempatan membawa pengalaman tersebut ke tim yang peduli pada hasil yang sama.`
      return out
    }
    let out = `I'm ${
      headline ? `${/^[aeiou]/i.test(headline) ? 'an' : 'a'} ${headline}` : 'an engineer'
    }`
    if (exp && (clean(exp.role) || clean(exp.company))) {
      out += `, currently ${clean(exp.role) ? clean(exp.role) : 'working'}${
        clean(exp.company) ? ` at ${clean(exp.company)}` : ''
      }`
    }
    out += '.'
    if (summaryEn) out += ` ${sentence(summaryEn)}`
    else if (expEn[0]) out += ` ${sentence(expEn[0])}`
    if (expEn[1]) out += ` More recently, I ${lowerFirst(stripEnd(expEn[1]))}.`
    if (skills.length) {
      out += ` The work I enjoy most sits at the intersection of ${joinList(skills, 3, 'en')}.`
    }
    out += ` I'm keen on ${target} because it's a chance to bring that experience to a team that cares about the same outcomes.`
    return out
  }

  if (WHY_RE.test(q)) {
    if (id) {
      const anchor = expHl[0]
        ? ` Contohnya, saya ${lowerFirst(stripEnd(expHl[0]))}, dan itu persis jenis pekerjaan yang ingin terus saya lakukan.`
        : ''
      return `Saya tertarik pada ${target} karena dua alasan. Pertama, cakupan pekerjaannya sejalan dengan yang selama ini saya kerjakan${
        skills.length ? ` — ${joinList(skills, 3, 'id')}` : ''
      } — dan saya ingin lebih mendalami itu.${anchor} Kedua, saya mencari tim yang menghargai kepemilikan dan dampak yang jelas, dan posisi ini tampaknya menawarkan keduanya. Saya rasa saya bisa berkontribusi cepat dengan mengambil tanggung jawab dari ujung ke ujung, bertanya dengan baik sejak awal, dan menyelesaikan pekerjaan secara andal.`
    }
    const anchor = expEn[0]
      ? ` For example, I ${lowerFirst(stripEnd(expEn[0]))}, and that's exactly the kind of work I want to keep doing.`
      : ''
    return `I'm interested in ${target} for two reasons. First, the scope lines up with what I've been doing${
      skills.length ? ` — ${joinList(skills, 3, 'en')}` : ''
    } — and I want to go deeper on it.${anchor} Second, I'm looking for a team where ownership and clear impact matter, and this role seems to offer both. I think I can contribute quickly by taking ownership end to end, asking good questions early, and shipping reliably.`
  }

  if (PROJECT_RE.test(q)) {
    if (project) {
      const parts: string[] = []
      if (id) {
        parts.push(`Salah satu proyek yang saya banggakan adalah ${clean(project.name) || 'proyek platform terbaru'}.`)
        if (clean(project.description)) parts.push(sentence(project.description))
        if (projHl[0]) parts.push(`Saya ${lowerFirst(stripEnd(projHl[0]))}.`)
        if (projHl[1]) parts.push(`Saya juga ${lowerFirst(stripEnd(projHl[1]))}.`)
        if (project.tech.map(clean).filter(Boolean).length) {
          parts.push(`Stack yang digunakan adalah ${joinList(project.tech, 4, 'id')}.`)
        }
        parts.push(
          'Yang membuatnya memuaskan adalah kepemilikan penuh dari ujung ke ujung — dari memahami masalah hingga merilis sesuatu yang terbukti membantu pengguna.'
        )
        return parts.join(' ')
      }
      parts.push(`One project I'm proud of is ${clean(project.name) || 'a recent platform project'}.`)
      if (projectDescEn) parts.push(sentence(projectDescEn))
      if (projEn[0]) parts.push(`I ${lowerFirst(stripEnd(projEn[0]))}.`)
      if (projEn[1]) parts.push(`I also ${lowerFirst(stripEnd(projEn[1]))}.`)
      if (project.tech.map(clean).filter(Boolean).length) {
        parts.push(`The stack was ${joinList(project.tech, 4, 'en')}.`)
      }
      parts.push(
        'What made it rewarding was owning it end to end — from understanding the problem to shipping something that measurably helped users.'
      )
      return parts.join(' ')
    }
    const ctx = id
      ? expHl[0] ||
        clean(profile.summary) ||
        'membangun produk yang andal dari ide hingga peluncuran'
      : expEn[0] ||
        summaryEn ||
        'building a reliable product from idea to launch'
    if (id) {
      return `Salah satu proyek yang saya banggakan adalah proyek di mana saya ${lowerFirst(stripEnd(ctx))}. Saya menangani pekerjaan itu dari memahami masalah hingga merilis dan mengukur hasilnya. Bagian tersulitnya adalah menjaga cakupan tetap ketat sambil memastikan kasus-kasus penting tertangani, jadi saya memecah pekerjaan menjadi bagian kecil, menyelaraskan diri dengan rekan-rekan sejak awal, dan memeriksa hasil di sepanjang jalan. Dari situ saya belajar bahwa prioritas yang jelas dan komunikasi yang konsisten sama pentingnya dengan kodenya.`
    }
    return `One project I'm proud of is one where I ${lowerFirst(stripEnd(ctx))}. I owned the work from understanding the problem through to shipping and measuring the result. The hard part was keeping the scope tight while making sure the important edge cases were handled, so I broke the work into small pieces, aligned with the people around me early, and checked results as I went. It taught me that clear priorities and steady communication matter as much as the code itself.`
  }

  if (STRENGTH_RE.test(q)) {
    const s = skills.length
      ? joinList(skills, 2, lang)
      : id
        ? 'memecah masalah yang ambigu menjadi langkah yang bisa dieksekusi'
        : 'breaking ambiguous problems into shippable steps'
    if (id) {
      return `Kekuatan terbesar saya adalah ${s}. Saya paling produktif saat masalahnya agak ambigu: saya suka memahami tujuannya, memecahnya menjadi bagian kecil, dan menjaga semua orang sepaham soal trade-off.${
        expHl[0] ? ` Misalnya, saya ${lowerFirst(stripEnd(expHl[0]))}.` : ''
      } Kombinasi eksekusi langsung dan komunikasi yang jelas itulah yang akan saya bawa ke tim ini.`
    }
    return `My biggest strength is ${s}. I'm at my best when the problem is a bit ambiguous: I like to understand the goal, break it into small pieces, and keep everyone on the same page about trade-offs.${
      expEn[0] ? ` For instance, I ${lowerFirst(stripEnd(expEn[0]))}.` : ''
    } That combination of hands-on execution and clear communication is what I'd bring to this team.`
  }

  if (WEAKNESS_RE.test(q)) {
    if (id) {
      return `Salah satu hal yang saya perbaiki adalah memastikan saya tidak terlalu dalam menyelami masalah sebelum memeriksa asumsi. Di awal karier, saya sering menghabiskan terlalu banyak waktu menyempurnakan sesuatu sebelum membagikannya. Sekarang saya sengaja berbagi draf awal, meminta masukan cepat, dan membatasi waktu eksplorasi. Itu membuat saya lebih cepat dan hasilnya lebih baik, dan saya masih sesekali merasa tidak sabar — karena itu saya menjadikannya kebiasaan yang eksplisit.`
    }
    return `One thing I've worked on is making sure I don't go too deep on a problem before checking my assumptions. Earlier in my career I'd spend too long perfecting something before sharing it. Now I deliberately share early drafts, ask for quick feedback, and timebox my exploration. It's made me faster and the work better, and I still catch myself being impatient — which is why I keep it as an explicit habit.`
  }

  if (FUTURE_RE.test(q)) {
    if (id) {
      return `Dalam lima tahun, saya ingin menjadi orang yang dipercaya tim untuk menangani masalah tersulit — tetap dekat dengan keahlian teknis, tetapi juga membantu orang lain berkembang. Saya ingin lebih mendalami ${
        skills.length ? joinList(skills, 2, 'id') : 'sisi teknis produk'
      } sambil mengambil lebih banyak tanggung jawab atas hasil, bukan sekadar tugas. ${sentence(
        target.charAt(0).toUpperCase() + target.slice(1)
      )} tampak seperti tempat di mana pertumbuhan seperti itu mungkin terjadi.`
    }
    return `In five years I'd like to be someone the team trusts with the hardest problems — still close to the craft, but also helping others grow. I want to go deeper on ${
      skills.length ? joinList(skills, 2, 'en') : 'the technical side of the product'
    } while taking on more ownership of outcomes, not just tasks. ${sentence(
      target.charAt(0).toUpperCase() + target.slice(1)
    )} looks like a place where that kind of growth is possible.`
  }

  if (SALARY_RE.test(q)) {
    if (id) {
      return `Saya lebih suka memahami cakupan lengkap posisi ini terlebih dahulu, tetapi saya yakin kita bisa menemukan angka yang cocok untuk kedua pihak. Berdasarkan kondisi pasar dan yang saya bawa — ${
        skills.length ? joinList(skills, 2, 'id') : 'pengalaman eksekusi langsung'
      } — saya yakin kita bisa menyelaraskannya saat sampai di tahap itu.`
    }
    return `I'd rather learn more about the full scope of the role first, but I'm confident we can find a number that works for both sides. Based on the market and what I bring — ${
      skills.length ? joinList(skills, 2, 'en') : 'hands-on delivery experience'
    } — I'm sure we can align once we get to that stage.`
  }

  if (QUESTIONS_RE.test(q)) {
    if (id) {
      return `Ya, ada dua hal yang ingin saya ketahui. Pertama, bagaimana Anda mengukur keberhasilan di posisi ini dalam enam bulan pertama? Kedua, apa hambatan terbesar yang dihadapi tim saat ini, dan bagaimana posisi ini membantu mengatasinya?`
    }
    return `Yes, two things I'm curious about. First, how would you measure success in this role in the first six months? Second, what's the biggest bottleneck the team is facing right now, and how does this role help unblock it?`
  }

  if (CODING_RE.test(q)) {
    return demoCoding(question, lang)
  }

  const anchor = id
    ? expHl[0] ||
      projHl[0] ||
      'mengerjakan masalah yang membutuhkan analisis cermat sekaligus komunikasi yang jelas'
    : expEn[0] ||
      projEn[0] ||
      'worked on a problem that needed both careful analysis and clear communication'
  if (id) {
    const expLabel =
      exp && (clean(exp.role) || clean(exp.company))
        ? ` Di posisi saya${clean(exp.role) ? ` sebagai ${clean(exp.role)}` : ''}${
            clean(exp.company) ? ` di ${clean(exp.company)}` : ''
          }, saya`
        : ' Saya'
    let out = `Saya beri contoh konkret.${expLabel} ${lowerFirst(stripEnd(anchor))}.`
    out += expHl[1]
      ? ` Saya ${lowerFirst(stripEnd(expHl[1]))}.`
      : ' Saya fokus memahami tujuan terlebih dahulu, lalu pada beberapa hal yang paling berdampak.'
    out += ` Hasilnya adalah kemajuan nyata yang bisa dilihat tim, dan itu pendekatan yang sama yang akan saya bawa ke sini: memperjelas tujuan, membuat trade-off eksplisit, dan menghasilkan sesuatu yang terukur.`
    return out
  }
  const expLabel =
    exp && (clean(exp.role) || clean(exp.company))
      ? ` In my role${clean(exp.role) ? ` as ${clean(exp.role)}` : ''}${
          clean(exp.company) ? ` at ${clean(exp.company)}` : ''
        }, I`
      : ' I'
  let out = `Let me give you a concrete example.${expLabel} ${lowerFirst(stripEnd(anchor))}.`
  out += expEn[1]
    ? ` I ${lowerFirst(stripEnd(expEn[1]))}.`
    : ' I focused on understanding the goal first, then on the few things that would move the needle most.'
  out += ` The result was real progress the team could see, and it's the same approach I'd bring here: clarify the goal, make the trade-offs explicit, and deliver something measurable.`
  return out
}

export function demoGlance(question: string, profile: CareerProfile, settings: Settings): string {
  const q = question.toLowerCase()
  const lang = detectQuestionLang(question, settings)
  const id = lang === 'id'
  const exp = topExp(profile)
  const expHl = expHighlights(exp)
  const project = topProject(profile)
  const projHl = projHighlights(project)
  const story = topStory(profile)
  const expEn = expHl.map(englishCopy).filter(Boolean)
  const projEn = projHl.map(englishCopy).filter(Boolean)
  const projectDescEn = project ? englishCopy(project.description) : ''
  const storyEn = story
    ? {
        title: englishCopy(story.title),
        situation: englishCopy(story.situation),
        task: englishCopy(story.task),
        action: englishCopy(story.action),
        result: englishCopy(story.result)
      }
    : null
  const skills = profile.skills.map(clean).filter(Boolean)
  const role = clean(settings.targetRole) || (id ? 'posisi ini' : 'this role')
  let cues: string[]

  if (CODING_RE.test(q)) {
    if (/\b(rate limit|rate-limit|rate limiter|throttl|pembatas laju)\b/.test(q)) {
      cues = id
        ? [
            'Token bucket per kunci API',
            'Isi ulang dengan laju tetap, batasi burst',
            'Tolak dengan 429 dan Retry-After',
            'Simpan bucket di Redis agar atomik',
            'Waktu O(1) per permintaan, ruang O(keys)'
          ]
        : [
            'Token bucket per API key',
            'Refill at a fixed rate, cap the burst',
            'Reject with 429 and Retry-After',
            'Keep buckets in Redis for atomic limits',
            'O(1) time per request, O(keys) space'
          ]
    } else if (/\b(lru|cache)\b/.test(q)) {
      cues = id
        ? [
            'Hash map + doubly linked list',
            'Lookup O(1), perbarui recency O(1)',
            'Pindahkan entri ke depan saat dibaca',
            'Buang entri paling lama saat penuh',
            'Waktu O(1) untuk get dan put'
          ]
        : [
            'Hash map + doubly linked list',
            'O(1) lookup, O(1) recency update',
            'Move entries to front on read',
            'Evict the least recently used on write',
            'O(1) time for both get and put'
          ]
    } else if (/\b(two sum|pair.*target|complement)\b|dua angka|dua bilangan|pasangan.*target|komplemen/.test(q)) {
      cues = id
        ? [
            'Satu kali pindai dengan hash map',
            'Simpan indeks setiap angka yang terlihat',
            'Cari komplemen target - angka',
            'Kembalikan kedua indeks saat cocok',
            'Waktu O(n), ruang O(n)'
          ]
        : [
            'Single pass with a hash map',
            'Store the index of each seen number',
            'Look up the complement target - number',
            'Return both indices when it matches',
            'O(n) time, O(n) space'
          ]
    } else if (/\b(debounce|throttle|javascript|\bjs\b)\b/.test(q)) {
      cues = id
        ? [
            'Simpan id timer di dalam closure',
            'Hapus timer sebelumnya di setiap panggilan',
            'Jadwalkan ulang dengan argumen terbaru',
            'Pertahankan konteks this saat dipanggil',
            'Waktu O(1) per panggilan, satu timer'
          ]
        : [
            'Keep the timer id inside a closure',
            'Clear the previous timer on every call',
            'Reschedule with the latest arguments',
            'Preserve this context when invoking',
            'O(1) time per call, one pending timer'
          ]
    } else {
      cues = id
        ? [
            'Klarifikasi input, output, dan batasan',
            'Pilih struktur data yang tepat',
            'Jelaskan inti algoritma langkah demi langkah',
            'Sebutkan kompleksitas waktu dan ruang',
            'Tangani kasus tepi dan input kosong'
          ]
        : [
            'Clarify inputs, outputs, and constraints',
            'Choose the right data structure',
            'Walk through the core algorithm step by step',
            'State time and space complexity',
            'Cover edge cases and empty inputs'
          ]
    }
  } else if (INTRO_RE.test(q)) {
    if (id) {
      cues = [
        clean(profile.headline) || 'Engineer dengan pengalaman eksekusi langsung',
        exp && (clean(exp.role) || clean(exp.company))
          ? `${clean(exp.role) || 'Posisi terakhir'}${clean(exp.company) ? ` di ${clean(exp.company)}` : ''}`
          : 'Posisi dan cakupan terakhir',
        expHl[0] ? truncateCue(expHl[0]) : 'Satu pencapaian konkret',
        skills.length ? joinList(skills, 3, 'id') : 'Kekuatan utama',
        `Alasan tertarik pada ${role}`
      ]
    } else {
      cues = [
        clean(profile.headline) || 'Engineer with hands-on delivery experience',
        exp && (clean(exp.role) || clean(exp.company))
          ? `${clean(exp.role) || 'Most recent role'}${clean(exp.company) ? ` at ${clean(exp.company)}` : ''}`
          : 'Most recent role and scope',
        expEn[0] ? truncateCue(expEn[0]) : 'One concrete achievement',
        skills.length ? joinList(skills, 3, 'en') : 'Core strengths',
        `Why ${role}`
      ]
    }
  } else if (WHY_RE.test(q)) {
    if (id) {
      cues = [
        'Kesesuaian dengan pengalaman saya',
        skills.length ? joinList(skills, 2, 'id') : 'Kekuatan utama',
        expHl[0] ? truncateCue(expHl[0]) : 'Bukti konkret',
        'Kepemilikan dan dampak',
        `Alasan ${role} sekarang`
      ]
    } else {
      cues = [
        'Fit with my experience',
        skills.length ? joinList(skills, 2, 'en') : 'Core strengths',
        expEn[0] ? truncateCue(expEn[0]) : 'Concrete proof point',
        'Ownership and impact',
        `Why ${role} now`
      ]
    }
  } else if (BEHAVIORAL_RE.test(q)) {
    if (story) {
      const localized = id
        ? {
            title: clean(story.title),
            situation: clean(story.situation),
            task: clean(story.task),
            action: clean(story.action),
            result: clean(story.result)
          }
        : storyEn
      cues = [
        localized?.title || (id ? 'Situasinya' : 'The situation'),
        truncateCue(localized?.situation || '') || (id ? 'Konteks dan risikonya' : 'Context and stakes'),
        truncateCue(localized?.task || '') || (id ? 'Yang saya tangani' : 'What I owned'),
        truncateCue(localized?.action || '') || (id ? 'Yang saya lakukan' : 'What I did'),
        truncateCue(localized?.result || '') || (id ? 'Hasilnya' : 'The result')
      ]
    } else {
      cues = id
        ? [
            'Gambarkan situasinya singkat',
            'Apa yang dipertaruhkan',
            'Cara saya menyelaraskan tim',
            'Tindakan yang saya ambil',
            'Hasil dan pelajaran'
          ]
        : [
            'Set the scene briefly',
            'What was at stake',
            'How I aligned the team',
            'Action I took',
            'Result and lesson'
          ]
    }
  } else if (PROJECT_RE.test(q)) {
    if (project) {
      const localizedDesc = id ? project.description : projectDescEn
      const localizedHl = id ? projHl : projEn
      cues = [
        clean(project.name) || (id ? 'Nama proyek' : 'Project name'),
        truncateCue(localizedDesc) || (id ? 'Fungsinya' : 'What it does'),
        truncateCue(localizedHl[0] || '') || (id ? 'Kontribusi utama saya' : 'My key contribution'),
        project.tech.map(clean).filter(Boolean).length
          ? joinList(project.tech, 3, lang)
          : id
            ? 'Stack yang dipakai'
            : 'Stack used',
        truncateCue(localizedHl[1] || '') || (id ? 'Hasil dan dampak' : 'Result and impact')
      ]
    } else {
      cues = id
        ? [
            'Proyek dan tujuannya',
            'Peran saya di dalamnya',
            'Keputusan teknis tersulit',
            'Stack / pendekatan',
            'Hasil dan pelajaran'
          ]
        : [
            'Project and goal',
            'My role on it',
            'Hardest technical call',
            'Stack / approach',
            'Result and what I learned'
          ]
    }
  } else if (STRENGTH_RE.test(q)) {
    cues = id
      ? [
          skills.length
            ? `Kekuatan: ${joinList(skills, 2, 'id')}`
            : 'Kekuatan: memperjelas hal yang ambigu',
          'Bagaimana terlihat sehari-hari',
          expHl[0] ? truncateCue(expHl[0]) : 'Satu bukti',
          'Kenapa itu penting di sini'
        ]
      : [
          skills.length ? `Strength: ${joinList(skills, 2, 'en')}` : 'Strength: clarifying ambiguity',
          'How it shows up day to day',
          expEn[0] ? truncateCue(expEn[0]) : 'One proof point',
          'Why it matters here'
        ]
  } else if (WEAKNESS_RE.test(q)) {
    cues = id
      ? [
          'Sebutkan kebiasaan nyata yang bisa diperbaiki',
          'Contoh singkat dampaknya',
          'Sistem yang saya pakai sekarang',
          'Bukti bahwa itu berhasil'
        ]
      : [
          'Name a real, fixable habit',
          'Brief example of the cost',
          'The system I use now',
          'Evidence it is working'
        ]
  } else if (FUTURE_RE.test(q)) {
    cues = id
      ? [
          'Mendalami keahlian',
          'Bertanggung jawab atas hasil, bukan sekadar tugas',
          'Membantu rekan berkembang',
          `Pertumbuhan di ${role}`
        ]
      : ['Deeper craft mastery', 'Own outcomes, not just tasks', 'Help teammates grow', `Growth at ${role}`]
  } else if (SALARY_RE.test(q)) {
    cues = id
      ? ['Tetap fleksibel dulu', 'Tanyakan cakupan lebih dulu', 'Berpegang pada pasar + nilai', 'Yakin bisa selaras']
      : ['Stay flexible for now', 'Ask about scope first', 'Anchor on market + value', 'Confident we can align']
  } else if (QUESTIONS_RE.test(q)) {
    cues = id
      ? [
          'Bagaimana keberhasilan diukur dalam 6 bulan?',
          'Hambatan terbesar saat ini?',
          'Bagaimana posisi ini membantu mengatasinya?',
          'Bagaimana tim memberi umpan balik?'
        ]
      : [
          'How is success measured in 6 months?',
          'Biggest bottleneck right now?',
          'How does this role unblock it?',
          'How does the team give feedback?'
        ]
  } else {
    cues = id
      ? [
          'Sampaikan inti jawaban dulu',
          expHl[0] ? truncateCue(expHl[0]) : 'Satu contoh konkret',
          expHl[1] ? truncateCue(expHl[1]) : 'Apa yang saya lakukan dan kenapa',
          'Hasil dan pelajaran',
          'Kaitkan kembali dengan posisi'
        ]
      : [
          'Give the headline first',
          expEn[0] ? truncateCue(expEn[0]) : 'One concrete example',
          expEn[1] ? truncateCue(expEn[1]) : 'What I did and why',
          'Result and takeaway',
          'Link back to the role'
        ]
  }

  return cues
    .filter(Boolean)
    .map((cue) => `- ${cue}`)
    .join('\n')
}

const FENCE = '```'

export function demoCoding(question: string, lang: DemoLang = 'id'): string {
  const q = question.toLowerCase()
  const id = lang === 'id'
  const T = id
    ? { approach: 'PENDEKATAN', code: 'KODE', complexity: 'KOMPLEKSITAS' }
    : { approach: 'APPROACH', code: 'CODE', complexity: 'COMPLEXITY' }
  const timeLabel = id ? 'Waktu' : 'Time'
  const spaceLabel = id ? 'Ruang' : 'Space'

  if (/\b(rate limit|rate-limit|rate limiter|throttl|pembatas laju)\b/.test(q)) {
    if (id) {
      return [
        T.approach,
        '- Token bucket per API key (atau per pengguna/IP): setiap bucket diisi ulang dengan laju tetap dan memiliki kapasitas burst.',
        '- Permintaan hanya diizinkan jika bucket masih memiliki minimal satu token; jika tidak, kembalikan 429 dengan Retry-After.',
        '- Simpan bucket di penyimpanan bersama seperti Redis agar setiap instance API menegakkan batas yang sama secara atomik.',
        '',
        `${FENCE}python`,
        'import time',
        '',
        'class TokenBucket:',
        '    def __init__(self, rate: float, capacity: int):',
        '        self.rate = rate            # token yang ditambahkan per detik',
        '        self.capacity = capacity    # burst maksimum',
        '        self.tokens = float(capacity)',
        '        self.updated_at = time.monotonic()',
        '',
        '    def allow(self, cost: float = 1.0) -> bool:',
        '        now = time.monotonic()',
        '        elapsed = now - self.updated_at',
        '        self.updated_at = now',
        '        self.tokens = min(self.capacity, self.tokens + elapsed * self.rate)',
        '        if self.tokens >= cost:',
        '            self.tokens -= cost',
        '            return True',
        '        return False',
        FENCE,
        '',
        T.complexity,
        `${timeLabel}: O(1) per permintaan — satu perhitungan isi ulang dan pemeriksaan. ${spaceLabel}: O(1) per bucket (total O(keys)).`
      ].join('\n')
    }
    return [
      T.approach,
      '- Token bucket per API key (or per user/IP): each bucket refills at a fixed rate and holds a burst capacity.',
      '- A request is allowed only if the bucket has at least one token; otherwise return 429 with Retry-After.',
      '- Keep buckets in a shared store such as Redis so every API instance enforces the same limit atomically.',
      '',
      `${FENCE}python`,
      'import time',
      '',
      'class TokenBucket:',
      '    def __init__(self, rate: float, capacity: int):',
      '        self.rate = rate            # tokens added per second',
      '        self.capacity = capacity    # maximum burst',
      '        self.tokens = float(capacity)',
      '        self.updated_at = time.monotonic()',
      '',
      '    def allow(self, cost: float = 1.0) -> bool:',
      '        now = time.monotonic()',
      '        elapsed = now - self.updated_at',
      '        self.updated_at = now',
      '        self.tokens = min(self.capacity, self.tokens + elapsed * self.rate)',
      '        if self.tokens >= cost:',
      '            self.tokens -= cost',
      '            return True',
      '        return False',
      FENCE,
      '',
      T.complexity,
      'Time: O(1) per request — one refill calculation and check. Space: O(1) per bucket (O(keys) total).'
    ].join('\n')
  }

  if (/\b(lru|cache)\b/.test(q)) {
    return [
      T.approach,
      id
        ? '- Hash map untuk lookup O(1) ditambah doubly linked list (atau OrderedDict) untuk melacak recency.'
        : '- Hash map for O(1) lookups plus a doubly linked list (or OrderedDict) to track recency.',
      id
        ? '- Saat baca, pindahkan entri ke depan; saat menulis melebihi kapasitas, keluarkan entri yang paling lama tidak digunakan.'
        : '- On read, move the entry to the front; on write past capacity, evict the least recently used entry.',
      '',
      `${FENCE}python`,
      'from collections import OrderedDict',
      '',
      'class LRUCache:',
      '    def __init__(self, capacity: int):',
      '        self.capacity = capacity',
      '        self.data = OrderedDict()',
      '',
      '    def get(self, key: int) -> int:',
      '        if key not in self.data:',
      '            return -1',
      '        self.data.move_to_end(key)',
      '        return self.data[key]',
      '',
      '    def put(self, key: int, value: int) -> None:',
      '        if key in self.data:',
      '            self.data.move_to_end(key)',
      '        self.data[key] = value',
      '        if len(self.data) > self.capacity:',
      '            self.data.popitem(last=False)',
      FENCE,
      '',
      T.complexity,
      id
        ? `${timeLabel}: O(1) untuk get dan put — operasi ordered dict berjalan dalam waktu konstan. ${spaceLabel}: O(capacity).`
        : 'Time: O(1) for get and put — ordered dict operations are constant time. Space: O(capacity).'
    ].join('\n')
  }

  if (/\b(two sum|pair.*target|complement)\b|dua angka|dua bilangan|pasangan.*target|komplemen/.test(q)) {
    return [
      T.approach,
      id
        ? "- Pindai sekali, simpan indeks setiap nilai di hash map."
        : "- Scan once, storing each value's index in a hash map.",
      id
        ? '- Untuk setiap angka, periksa apakah komplemennya (target - angka) sudah pernah muncul.'
        : '- For each number, check whether its complement (target - number) was already seen.',
      '',
      `${FENCE}python`,
      'def two_sum(nums, target):',
      '    seen = {}',
      '    for i, n in enumerate(nums):',
      '        if target - n in seen:',
      '            return [seen[target - n], i]',
      '        seen[n] = i',
      '    return []',
      FENCE,
      '',
      T.complexity,
      id
        ? `${timeLabel}: O(n) — satu kali lintasan dengan lookup map O(1). ${spaceLabel}: O(n) — kasus terburuk semua nilai disimpan.`
        : 'Time: O(n) — single pass with O(1) map lookups. Space: O(n) — worst case all values stored.'
    ].join('\n')
  }

  if (/\b(debounce|throttle|javascript|\bjs\b)\b/.test(q)) {
    return [
      T.approach,
      id
        ? '- Simpan id timer di closure; setiap pemanggilan menghapus timer sebelumnya dan menjadwalkan timer baru.'
        : '- Keep a timer id in the closure; every call clears the previous timer and schedules a new one.',
      id
        ? '- Teruskan argumen terbaru dan pertahankan `this` saat timer berjalan.'
        : '- Forward the latest arguments and preserve `this` when the timer fires.',
      '',
      `${FENCE}javascript`,
      'function debounce(fn, wait = 300) {',
      '  let timer = null;',
      '  return function debounced(...args) {',
      '    clearTimeout(timer);',
      '    timer = setTimeout(() => {',
      '      timer = null;',
      '      fn.apply(this, args);',
      '    }, wait);',
      '  };',
      '}',
      FENCE,
      '',
      T.complexity,
      id
        ? `${timeLabel}: O(1) per pemanggilan — satu clearTimeout dan setTimeout. ${spaceLabel}: O(1) — satu timer tertunda.`
        : 'Time: O(1) per call — one clearTimeout and setTimeout. Space: O(1) — a single pending timer.'
    ].join('\n')
  }

  return [
    T.approach,
    id
      ? '- Gunakan sliding window dengan hash map: perluas batas kanan, dan kecilkan dari kiri begitu batasan dilanggar.'
      : '- Use a sliding window with a hash map: expand the right edge, and shrink from the left as soon as the constraint is violated.',
    id
      ? '- Lacak jendela valid terbaik yang pernah terlihat; setiap indeks masuk dan keluar jendela paling banyak satu kali.'
      : '- Track the best valid window seen so far; each index enters and leaves the window at most once.',
    '',
    `${FENCE}python`,
    'def longest_unique_substring(s: str) -> int:',
    '    last_seen = {}',
    '    left = 0',
    '    best = 0',
    '    for right, ch in enumerate(s):',
    '        if ch in last_seen and last_seen[ch] >= left:',
    '            left = last_seen[ch] + 1',
    '        last_seen[ch] = right',
    '        best = max(best, right - left + 1)',
    '    return best',
    FENCE,
    '',
    T.complexity,
    id
      ? `${timeLabel}: O(n) — setiap karakter dikunjungi sekali. ${spaceLabel}: O(min(n, alphabet)) untuk peta indeks terakhir terlihat.`
      : 'Time: O(n) — every character is visited once. Space: O(min(n, alphabet)) for the last-seen index map.'
  ].join('\n')
}
