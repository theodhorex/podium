import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent, ReactElement } from 'react'
import type { CareerProfile, Settings, SttSource } from '../../../shared/types'
import { GlanceCues } from '../components/GlanceCues'
import { RichText } from '../components/RichText'
import {
  Button,
  Chip,
  Eyebrow,
  IconButton,
  PageHeader,
  Segmented,
  Stat,
  StatStrip,
  Toggle,
  inputClass,
  linkButtonClass
} from '../components/ui'
import { getDemoScript } from '../lib/demo'
import {
  AlertIcon,
  ArrowRightIcon,
  CaptureIcon,
  CheckIcon,
  CopyIcon,
  EyeIcon,
  EyeOffIcon,
  PauseIcon,
  PlayIcon,
  RefreshIcon,
  StopIcon,
  XIcon
} from '../lib/icons'
import { localeCode, useI18n } from '../lib/i18n'
import type { Page, ShowToast } from '../lib/nav'
import { getProfileChecks, profileScore } from '../lib/profileScore'
import type { EngineState, LiveSessionApi } from '../lib/useLiveSession'
import {
  copyText,
  cx,
  formatClock,
  formatHotkey,
  providerLabel,
  truncate
} from '../lib/utils'

interface LivePageProps {
  session: LiveSessionApi
  settings: Settings
  profile: CareerProfile
  llmReady: boolean
  overlayOpen: boolean
  onStart: () => void
  onToggleOverlay: () => void
  onNavigate: (page: Page) => void
  onToast: ShowToast
}

const SOURCE_LABEL: Record<string, string> = {
  auto: 'Otomatis',
  manual: 'Jawab sekarang',
  screen: 'Tangkapan layar',
  typed: 'Diketik'
}

function platformHint(platform: string, kind: 'system' | 'device'): string {
  if (kind === 'device') {
    return 'Pilih input loopback atau virtual: “Monitor of …” di Linux, BlackHole di macOS, atau “Stereo Mix” di Windows.'
  }
  if (platform === 'win32') {
    return 'Izinkan audio sistem saat diminta. Gunakan headset agar pewawancara hanya mendengar suaranya sendiri.'
  }
  if (platform === 'darwin') {
    return 'macOS memerlukan perangkat audio virtual seperti BlackHole — pasang lalu beralih ke “Perangkat input” di atas.'
  }
  return 'Menggunakan audio monitor PipeWire/PulseAudio. Jika tidak ada yang tertangkap, beralih ke “Perangkat input” dan pilih “Monitor of …”.'
}

function sourceDescription(state: EngineState, source: SttSource): string {
  const st = state.sttStatus[source]
  const capturing = state.capturing[source]
  if (!state.active) return 'Mulai saat sesi dimulai.'
  if (!capturing) {
    if (st.state === 'error') return st.message || 'Transkripsi gagal.'
    return source === 'candidate' && !state.micEnabled
      ? 'Mati — hanya pewawancara yang ditranskripsi.'
      : 'Tidak menangkap.'
  }
  if (st.state === 'error') return st.message || 'Kesalahan transkripsi.'
  if (st.state === 'reconnecting') return st.message || 'Koneksi terputus — menyambung ulang…'
  if (st.state === 'connecting' || st.state === 'idle') return 'Menyambung ke Deepgram…'
  return 'Mentranskripsi langsung dengan Deepgram.'
}

function greetingFor(hour: number): string {
  if (hour >= 4 && hour < 11) return 'Selamat pagi'
  if (hour >= 11 && hour < 15) return 'Selamat siang'
  if (hour >= 15 && hour < 18) return 'Selamat sore'
  return 'Selamat malam'
}

function todayLabel(now: Date, lang: 'id' | 'en'): string {
  try {
    return new Intl.DateTimeFormat(localeCode(lang), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(now)
  } catch {
    return ''
  }
}

function firstName(name: string): string {
  const trimmed = name.trim()
  return trimmed ? trimmed.split(/\s+/)[0] : ''
}

export default function LivePage(props: LivePageProps): ReactElement {
  const {
    session,
    settings,
    profile,
    llmReady,
    overlayOpen,
    onStart,
    onToggleOverlay,
    onNavigate,
    onToast
  } = props
  const { state, snapshot } = session
  const { lang, t } = useI18n()
  const demoScript = getDemoScript(lang)
  const [typed, setTyped] = useState('')
  const [copied, setCopied] = useState(false)
  const transcriptEndRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)

  const demoEffective = settings.demoMode || !llmReady
  const active = state.active
  const answer = state.answer
  const showGlance = state.mode === 'glance'
  const streaming = answer.status === 'streaming'
  const glanceStreaming = answer.glanceStatus === 'streaming'
  const showDemoCard = active ? state.demo : demoEffective
  const profileChecks = getProfileChecks(profile)
  const completedChecks = profileChecks.filter((check) => check.ok).length
  const score = profileScore(profile)
  const profileFilled = Boolean(
    profile.name.trim() ||
      profile.summary.trim() ||
      profile.experiences.length > 0 ||
      profile.resumeText.trim()
  )
  const displayAnswer = (showGlance ? answer.glanceText : answer.text).trim()
  const now = new Date()
  const name = firstName(profile.name)
  const greetingWord = t(greetingFor(now.getHours()))
  const dateLabel = todayLabel(now, lang)

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ block: 'nearest' })
  }, [state.lines])

  useEffect(() => {
    if (!copied) return
    const t = window.setTimeout(() => setCopied(false), 1600)
    return () => window.clearTimeout(t)
  }, [copied])

  const sendTyped = (): void => {
    const text = typed.trim()
    if (!text) return
    session.submitTyped(text)
    setTyped('')
    inputRef.current?.focus()
  }

  const onSubmit = (event: FormEvent): void => {
    event.preventDefault()
    sendTyped()
  }

  const onComposerKey = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      sendTyped()
    }
  }

  const copyAnswer = async (): Promise<void> => {
    if (!displayAnswer) return
    const ok = await copyText(showGlance ? answer.glanceText : answer.text)
    if (ok) {
      setCopied(true)
      onToast(t('Tersalin ke papan klip'), 'success')
    } else {
      onToast(t('Gagal menyalin ke papan klip'), 'error')
    }
  }

  const streamingChip = (
    <Chip tone="accent">
      <span className="h-1.5 w-1.5 animate-pulse rounded-[1px] bg-current" /> {t('Menulis…')}
    </Chip>
  )
  const readyChip = (
    <Chip tone="ok">
      <CheckIcon size={11} /> {t('Siap')}
    </Chip>
  )

  return (
    <div className="flex h-full animate-page-in flex-col gap-5 overflow-y-auto px-7 pt-6 pb-8 xl:px-8">
      <PageHeader
        eyebrow={dateLabel ? t('{date} · Copilot langsung', { date: dateLabel }) : t('Copilot langsung')}
        title={
          name ? (
            <>
              {greetingWord}, <em>{name}</em>.
            </>
          ) : (
            `${greetingWord}.`
          )
        }
        lede={
          demoEffective
            ? t('Mode demo: pertanyaan wawancara skrip mengalirkan jawaban realistis yang dibangun dari profil karier Anda — tanpa kunci API atau login CLI.')
            : t('Mode langsung: {provider} menyusun jawaban sementara Deepgram mentranskripsi ruangan.', { provider: providerLabel(settings, lang) })
        }
        actions={
          <>
            <Button variant="ghost" onClick={onToggleOverlay}>
              {overlayOpen ? <EyeOffIcon size={16} /> : <EyeIcon size={16} />}
              {overlayOpen ? t('Sembunyikan overlay') : t('Buka overlay')}
            </Button>
            {active ? (
              <Button variant="danger" size="lg" onClick={() => session.stop()}>
                <StopIcon size={13} /> {t('Akhiri sesi')}
              </Button>
            ) : (
              <Button variant="primary" size="lg" onClick={onStart}>
                <PlayIcon size={15} /> {demoEffective ? t('Mulai sesi demo') : t('Mulai sesi')}
              </Button>
            )}
          </>
        }
      />

      <StatStrip>
        <Stat
          index="01"
          label={t('Durasi sesi')}
          value={<span className="tabular-nums">{formatClock(state.elapsedSec)}</span>}
          meta={active ? (state.demo ? t('Sesi demo berjalan') : t('Sesi langsung berjalan')) : t('Target latihan 15 menit')}
        />
        <Stat
          index="02"
          label={t('Pertanyaan dijawab')}
          value={state.qa.length}
          meta={
            active && state.demo
              ? t('Skrip demo {current}/{total}', {
                  current: Math.max(0, state.demoIndex + 1),
                  total: demoScript.length
                })
              : state.qa.length > 0
                ? t('Tersimpan di sesi ini')
                : t('Belum ada pertanyaan')
          }
        />
        <Stat
          index="03"
          label={t('Kesiapan profil')}
          value={`${score}%`}
          meta={t('{done} dari {total} bagian lengkap', {
            done: completedChecks,
            total: profileChecks.length
          })}
        />
      </StatStrip>

      {state.error ? (
        <div
          className="flex flex-wrap items-center gap-3 rounded-[14px] border border-danger/30 bg-danger/10 px-4 py-3 text-xs text-[#ffc9bf]"
          role="alert"
        >
          <AlertIcon size={17} className="text-danger" />
          <div className="min-w-0 flex-1 font-medium">{t(state.error)}</div>
          <Button variant="soft" size="sm" onClick={() => onNavigate('settings')}>
            {t('Buka pengaturan')}
          </Button>
          <IconButton size="sm" onClick={() => session.clearError()} aria-label={t('Tutup pesan')}>
            <XIcon size={14} />
          </IconButton>
        </div>
      ) : null}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(290px,330px)]">
        <section
          className="min-w-0 overflow-hidden rounded-[18px] border border-line bg-ink-800/60 shadow-card"
          aria-label={t('Panggung jawaban langsung')}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-3.5">
            <div className="flex min-w-0 items-center gap-2.5 text-xs font-medium text-paper-2">
              <span
                className={cx(
                  'h-2 w-2 flex-none rounded-[2px]',
                  active
                    ? state.demo
                      ? 'bg-steel'
                      : 'animate-pulse-dot bg-accent'
                    : 'bg-faint',
                  snapshot.listening && 'ring-4 ring-accent/15'
                )}
              />
              <span className="truncate">{t(snapshot.statusText)}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <span
                className="rounded-[6px] border border-line bg-ink-950/60 px-2.5 py-1 font-mono text-[11px] tabular-nums text-paper-2"
                title={t('Durasi sesi')}
              >
                {formatClock(state.elapsedSec)}
              </span>
              <Segmented
                options={[
                  { value: 'full', label: t('Lengkap') },
                  { value: 'glance', label: t('Kilasan') }
                ]}
                value={state.mode}
                onChange={(mode) => session.setMode(mode)}
                ariaLabel={t('Mode jawaban')}
                size="sm"
              />
            </div>
          </div>

          <div className="px-6 pt-5">
            <div className="flex flex-wrap items-center gap-2">
              <Eyebrow>{t('Pertanyaan')}</Eyebrow>
              {state.questionCoding ? <Chip tone="accent">{t('Koding')}</Chip> : null}
              {active && state.demo && state.demoIndex >= 0 ? (
                <Chip>
                  {t('Demo {current} / {total}', {
                    current: state.demoIndex + 1,
                    total: demoScript.length
                  })}
                </Chip>
              ) : null}
            </div>
            {state.question ? (
              <div className="display-title mt-2.5 max-w-[780px] text-[28px] leading-[1.12] text-paper">
                {state.question}
              </div>
            ) : (
              <div className="mt-2.5 text-[13.5px] leading-relaxed text-faint">
                {active
                  ? state.demo
                    ? t('Pertanyaan demo berikutnya akan segera muncul — atau ketik pertanyaan Anda sendiri di bawah.')
                    : t('Mendengarkan pertanyaan pewawancara…')
                  : t('Mulai sesi untuk melihat setiap pertanyaan di sini begitu ditanyakan.')}
              </div>
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 px-6">
            <div className="flex flex-wrap items-center gap-2.5">
              <Eyebrow>
                {showGlance
                  ? t('Poin kilasan')
                  : state.questionCoding
                    ? t('Solusi')
                    : t('Jawaban yang disarankan')}
              </Eyebrow>
              {showGlance
                ? glanceStreaming
                  ? streamingChip
                  : answer.glanceStatus === 'done' && answer.glanceText
                    ? readyChip
                    : null
                : streaming
                  ? streamingChip
                  : answer.status === 'done' && answer.text
                    ? readyChip
                    : null}
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="soft"
                size="sm"
                onClick={() => session.answerNow()}
                disabled={!active}
                title={t('Buat ulang jawaban ({hotkey})', {
                  hotkey: formatHotkey(settings.hotkeyAnswerNow, window.podium.platform)
                })}
              >
                <RefreshIcon size={14} /> {t('Jawab sekarang')}
              </Button>
              <Button
                variant="soft"
                size="sm"
                onClick={() => void copyAnswer()}
                disabled={!displayAnswer}
              >
                {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}{' '}
                {copied ? t('Tersalin') : t('Salin')}
              </Button>
            </div>
          </div>

          <div className="min-h-[300px] px-6 py-5">
            {!active && !answer.text && !answer.glanceText ? (
              <div className="flex min-h-[260px] items-center">
                <div className="max-w-[560px] border-l-2 border-accent pl-5">
                  <div className="display-title text-[29px] leading-[1.06] text-paper">
                    {t('Jawaban muncul di sini, dialirkan langsung.')}
                  </div>
                  <p className="mt-2.5 text-[12.5px] leading-relaxed text-muted">
                    {demoEffective
                      ? t('Tekan “Mulai sesi demo” untuk melihat lima pertanyaan wawancara skrip diputar dengan jawaban lengkap dan poin kilasan. Anda juga bisa mengetik pertanyaan apa pun di bawah.')
                      : t('Pertanyaan dideteksi dari ucapan pewawancara dan dijawab dalam hitungan detik. Anda juga bisa mengetik pertanyaan atau menangkap layar.')}
                  </p>
                </div>
              </div>
            ) : showGlance ? (
              <>
                <GlanceCues
                  text={answer.glanceText}
                  streaming={glanceStreaming}
                  emptyLabel={
                    active && !glanceStreaming
                      ? t('Poin kilasan tidak tersedia untuk jawaban ini — beralih ke Lengkap.')
                      : t('Poin kilasan akan muncul di sini.')
                  }
                />
                {answer.glanceStatus === 'error' && !answer.glanceText ? (
                  <div className="mt-3 rounded-[12px] border border-warn/25 bg-warn/10 px-3.5 py-2.5 text-xs leading-relaxed text-[#f2d7a3]">
                    {t('Poin kilasan tidak dapat dibuat untuk jawaban ini. Beralih ke Lengkap atau coba “Jawab sekarang”.')}
                  </div>
                ) : null}
              </>
            ) : (
              <>
                {answer.text ? <RichText text={answer.text} /> : null}
                {streaming && answer.text ? (
                  <span className="mt-2 inline-block h-4 w-1.5 animate-caret-blink bg-accent align-middle" />
                ) : null}
                {streaming && !answer.text ? (
                  <div className="flex items-center gap-3 text-[12.5px] text-muted">
                    <span className="flex items-end gap-1">
                      <i className="h-1.5 w-1.5 animate-bounce-dot rounded-[1px] bg-accent" />
                      <i
                        className="h-1.5 w-1.5 animate-bounce-dot rounded-[1px] bg-accent"
                        style={{ animationDelay: '120ms' }}
                      />
                      <i
                        className="h-1.5 w-1.5 animate-bounce-dot rounded-[1px] bg-accent"
                        style={{ animationDelay: '240ms' }}
                      />
                    </span>
                    {t('Membaca pertanyaan dan menyusun jawaban Anda…')}
                  </div>
                ) : null}
                {answer.status === 'error' ? (
                  <div className="rounded-[14px] border border-danger/30 bg-danger/10 p-4">
                    <div className="flex items-center gap-2 text-[13px] font-semibold text-[#ffc9bf]">
                      <AlertIcon size={16} /> {t('Tidak dapat menyelesaikan jawaban ini')}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#ffc9bf]/80">
                      {t(answer.error ?? 'Permintaan AI gagal.')}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button variant="primary" size="sm" onClick={() => session.answerNow()}>
                        <RefreshIcon size={14} /> {t('Coba lagi')}
                      </Button>
                      <Button variant="soft" size="sm" onClick={() => onNavigate('settings')}>
                        {t('Periksa pengaturan')}
                      </Button>
                    </div>
                  </div>
                ) : null}
                {!streaming && !answer.text && answer.status !== 'error' && active ? (
                  <div className="text-xs text-faint">{t('Belum ada jawaban untuk pertanyaan ini.')}</div>
                ) : null}
              </>
            )}
          </div>

          <form
            className="mx-6 flex items-end gap-2 rounded-[14px] border border-line bg-ink-950/70 p-2 pl-4 transition focus-within:border-accent/45 focus-within:ring-2 focus-within:ring-accent/10"
            onSubmit={onSubmit}
          >
            <textarea
              ref={inputRef}
              rows={1}
              className="max-h-32 min-h-9 flex-1 resize-none bg-transparent py-1.5 text-[13px] leading-relaxed text-paper placeholder:text-faint focus:outline-none"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={onComposerKey}
              placeholder={t('Ketik pertanyaan atau tempel perintah koding…')}
              aria-label={t('Ketik pertanyaan')}
            />
            <div className="flex items-center gap-1.5">
              <IconButton
                size="sm"
                title={t('Tangkap layar dan selesaikan ({hotkey})', {
                  hotkey: formatHotkey(settings.hotkeyScreenshot, window.podium.platform)
                })}
                aria-label={t('Tangkap layar dan selesaikan')}
                onClick={() => void session.captureScreen()}
              >
                <CaptureIcon size={16} />
              </IconButton>
              <Button type="submit" variant="primary" size="sm" disabled={!typed.trim()}>
                {t('Jawab')} <ArrowRightIcon size={14} />
              </Button>
            </div>
          </form>
          <div className="flex flex-wrap items-center justify-between gap-2 px-6 pt-2.5 pb-5 text-[11px] text-faint">
            <span>{t('Enter untuk kirim · Shift+Enter untuk baris baru')}</span>
            <span>{t('Berfungsi di mode demo dan langsung.')}</span>
          </div>
        </section>

        <aside className="flex min-w-0 flex-col gap-4" aria-label={t('Detail sesi')}>
          <section className="flex flex-col gap-3 rounded-[18px] border border-line bg-ink-800/60 p-5">
            <div className="flex items-center justify-between gap-2">
              <Eyebrow>{t('Transkrip')}</Eyebrow>
              {state.lines.length > 0 ? (
                <Chip>{state.lines.filter((l) => l.final).length}</Chip>
              ) : null}
            </div>
            <div className="flex max-h-[248px] flex-col gap-2.5 overflow-y-auto pr-1">
              {state.lines.length === 0 ? (
                <div className="text-xs leading-relaxed text-faint">
                  {active
                    ? state.demo
                      ? t('Pertanyaan demo ditranskripsi di sini saat ditanyakan.')
                      : t('Mentranskripsi… ucapan pewawancara dan kandidat akan muncul di sini.')
                    : t('Transkrip langsung muncul di sini selama sesi.')}
                </div>
              ) : (
                state.lines.map((line) => (
                  <div
                    key={line.id}
                    className={cx(
                      'flex flex-col gap-0.5 border-l-2 py-0.5 pl-3',
                      line.speaker === 'interviewer'
                        ? 'border-accent/50'
                        : line.speaker === 'candidate'
                          ? 'border-ok/50'
                          : 'border-line-strong',
                      !line.final && 'opacity-55'
                    )}
                  >
                    <span
                      className={cx(
                        'font-mono text-[9px] font-medium tracking-[0.1em] uppercase',
                        line.speaker === 'interviewer'
                          ? 'text-accent-strong'
                          : line.speaker === 'candidate'
                            ? 'text-ok'
                            : 'text-muted'
                      )}
                    >
                      {line.speaker === 'interviewer'
                        ? t('Pewawancara')
                        : line.speaker === 'candidate'
                          ? t('Anda')
                          : t('Catatan')}
                    </span>
                    <span className="text-[12.5px] leading-relaxed text-paper-2">{line.text}</span>
                  </div>
                ))
              )}
              <div ref={transcriptEndRef} />
            </div>
          </section>

          {showDemoCard ? (
            <section className="flex flex-col gap-3 rounded-[18px] border border-line bg-ink-800/60 p-5">
              <div className="flex items-center justify-between gap-2">
                <Eyebrow>{t('Skrip demo')}</Eyebrow>
                <Chip>
                  {Math.max(0, state.demoIndex + 1)}/{demoScript.length}
                </Chip>
              </div>
              <div className="flex flex-col gap-1">
                {demoScript.map((item, index) => (
                  <div
                    key={item.question}
                    className={cx(
                      'flex items-start gap-2.5 rounded-[10px] border px-2.5 py-2 text-xs transition',
                      active && index === state.demoIndex
                        ? 'border-accent/30 bg-accent/[0.07]'
                        : active && index < state.demoIndex
                          ? 'border-transparent opacity-55'
                          : 'border-transparent'
                    )}
                  >
                    <span className="mt-px inline-grid h-5 min-w-5 flex-none place-items-center font-mono text-[9.5px] text-muted">
                      {active && index < state.demoIndex ? (
                        <CheckIcon size={12} className="text-ok" />
                      ) : (
                        String(index + 1).padStart(2, '0')
                      )}
                    </span>
                    <span className="flex-1 leading-snug text-paper-2">{item.question}</span>
                    {item.coding ? <Chip tone="accent">{t('Kode')}</Chip> : null}
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="soft"
                  size="sm"
                  onClick={() => (active && state.demoPlaying ? session.stopDemo() : session.playDemo())}
                >
                  {active && state.demoPlaying ? (
                    <>
                      <PauseIcon size={13} /> {t('Jeda')}
                    </>
                  ) : (
                    <>
                      <PlayIcon size={13} /> {active && state.demo ? t('Putar demo') : t('Mulai demo')}
                    </>
                  )}
                </Button>
                <Button variant="soft" size="sm" onClick={() => session.nextDemoQuestion()}>
                  <ArrowRightIcon size={14} /> {t('Pertanyaan berikutnya')}
                </Button>
              </div>
              <div className="flex items-center gap-2 rounded-[10px] border border-line bg-ink-950/40 px-3 py-2.5">
                <span
                  className={cx(
                    'h-1.5 w-1.5 flex-none rounded-[1px]',
                    profileFilled ? 'bg-ok' : 'bg-faint'
                  )}
                />
                <span className="min-w-0 flex-1 text-[11px] leading-snug text-muted">
                  {profileFilled
                    ? t('Disesuaikan dengan {name}{headline}', {
                        name: profile.name || t('profil Anda'),
                        headline: profile.headline ? ` · ${profile.headline}` : ''
                      })
                    : t('Belum ada profil — jawaban memakai contoh umum.')}
                </span>
                <button type="button" className={linkButtonClass} onClick={() => onNavigate('profile')}>
                  {profileFilled ? t('Ubah') : t('Tambah profil')}
                </button>
              </div>
              <p className="text-[11.5px] leading-relaxed text-faint">
                {demoEffective
                  ? llmReady
                    ? t('Mode demo aktif di Pengaturan, tetapi {provider} sudah siap. Matikan Mode demo untuk menjawab dengan penyedia AI Anda.', { provider: providerLabel(settings, lang) })
                    : t('Jawaban disimulasikan dari profil karier Anda. Siapkan penyedia AI (OpenCode gratis, atau Gemini/GPT lewat CLI laptop/kunci API) di Pengaturan dan matikan Mode demo untuk audio wawancara nyata.')
                  : t('Kontrol demo tersedia selama Mode demo aktif.')}
              </p>
              {demoEffective ? (
                <button type="button" className={linkButtonClass} onClick={() => onNavigate('settings')}>
                  {t('Pengaturan AI & transkripsi')} <ArrowRightIcon size={13} />
                </button>
              ) : null}
            </section>
          ) : (
            <section className="flex flex-col gap-3 rounded-[18px] border border-line bg-ink-800/60 p-5">
              <div className="flex items-center justify-between gap-2">
                <Eyebrow>{t('Sumber audio')}</Eyebrow>
                <IconButton
                  size="sm"
                  onClick={() => void session.refreshDevices(true)}
                  title={t('Muat ulang perangkat audio')}
                  aria-label={t('Muat ulang perangkat audio')}
                >
                  <RefreshIcon size={14} />
                </IconButton>
              </div>
              <div
                className="grid grid-cols-2 gap-1 rounded-[10px] border border-line bg-ink-950/60 p-1"
                role="tablist"
                aria-label={t('Jenis input')}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={state.inputKind === 'system'}
                  className={cx(
                    'h-7 rounded-[7px] text-[11px] font-semibold transition',
                    state.inputKind === 'system'
                      ? 'bg-accent text-accent-ink'
                      : 'text-muted hover:bg-white/[0.05] hover:text-paper'
                  )}
                  onClick={() => session.setInputKind('system')}
                >
                  {t('Audio sistem')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={state.inputKind === 'device'}
                  className={cx(
                    'h-7 rounded-[7px] text-[11px] font-semibold transition',
                    state.inputKind === 'device'
                      ? 'bg-accent text-accent-ink'
                      : 'text-muted hover:bg-white/[0.05] hover:text-paper'
                  )}
                  onClick={() => session.setInputKind('device')}
                >
                  {t('Perangkat input')}
                </button>
              </div>
              {state.inputKind === 'device' ? (
                <select
                  className={inputClass}
                  value={state.deviceId}
                  onChange={(e) => session.setDeviceId(e.target.value)}
                  aria-label={t('Perangkat input')}
                >
                  <option value="">{t('Input bawaan sistem')}</option>
                  {state.devices.map((device) => (
                    <option key={device.deviceId} value={device.deviceId}>
                      {truncate(device.label, 48)}
                    </option>
                  ))}
                </select>
              ) : null}
              <div className="flex flex-col gap-3">
                <div className="flex items-start gap-2.5">
                  <span
                    className={cx(
                      'mt-1.5 h-2 w-2 flex-none rounded-[2px]',
                      state.capturing.interviewer
                        ? state.sttStatus.interviewer.state === 'error'
                          ? 'bg-danger'
                          : 'bg-ok'
                        : 'bg-faint'
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-paper">{t('Audio pewawancara')}</div>
                    <div className="mt-0.5 text-[11px] leading-snug text-faint">
                      {t(sourceDescription(state, 'interviewer'))}
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <span
                    className={cx(
                      'mt-1.5 h-2 w-2 flex-none rounded-[2px]',
                      state.capturing.candidate
                        ? state.sttStatus.candidate.state === 'error'
                          ? 'bg-danger'
                          : 'bg-ok'
                        : 'bg-faint'
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-paper">{t('Mikrofon Anda')}</div>
                    <div className="mt-0.5 text-[11px] leading-snug text-faint">
                      {t(sourceDescription(state, 'candidate'))}
                    </div>
                  </div>
                  <Toggle
                    checked={state.micEnabled}
                    onChange={(next) => session.setMicEnabled(next)}
                    label={t('Tangkap mikrofon saya')}
                  />
                </div>
              </div>
              <p className="text-[11.5px] leading-relaxed text-faint">
                {t(platformHint(window.podium.platform, state.inputKind))}
              </p>
            </section>
          )}

          {state.qa.length > 0 ? (
            <section className="flex flex-col gap-3 rounded-[18px] border border-line bg-ink-800/60 p-5">
              <div className="flex items-center justify-between gap-2">
                <Eyebrow>{t('Sesi ini')}</Eyebrow>
                <Chip>{state.qa.length}</Chip>
              </div>
              <div className="flex flex-col gap-1.5">
                {state.qa.map((qa) => (
                  <button
                    key={qa.id}
                    type="button"
                    className={cx(
                      'w-full rounded-[10px] border px-3 py-2.5 text-left transition',
                      state.current?.id === qa.id
                        ? 'border-accent/30 bg-accent/[0.07]'
                        : 'border-line bg-white/[0.02] hover:bg-white/[0.04]'
                    )}
                    onClick={() => session.selectAnswer(qa.id)}
                  >
                    <span className="line-clamp-2 text-xs leading-snug font-medium text-paper-2">
                      {truncate(qa.question, 72)}
                    </span>
                    <span className="mt-1 block font-mono text-[9.5px] tracking-wide text-faint uppercase">
                      {qa.coding ? t('Koding') : t('Jawaban')} · {t(SOURCE_LABEL[qa.source] || qa.source)}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          <section className="flex flex-col gap-3 rounded-[18px] border border-line bg-ink-800/60 p-5">
            <Eyebrow>{t('Pintasan')}</Eyebrow>
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-3 text-xs text-muted">
                <span>{t('Tampilkan/sembunyikan overlay')}</span>
                <kbd className="rounded-[6px] border border-line bg-ink-950/70 px-2 py-1 font-mono text-[10px] text-paper-2">
                  {formatHotkey(settings.hotkeyToggleOverlay, window.podium.platform)}
                </kbd>
              </div>
              <div className="flex items-center justify-between gap-3 text-xs text-muted">
                <span>{t('Jawab sekarang')}</span>
                <kbd className="rounded-[6px] border border-line bg-ink-950/70 px-2 py-1 font-mono text-[10px] text-paper-2">
                  {formatHotkey(settings.hotkeyAnswerNow, window.podium.platform)}
                </kbd>
              </div>
              <div className="flex items-center justify-between gap-3 text-xs text-muted">
                <span>{t('Tangkap layar')}</span>
                <kbd className="rounded-[6px] border border-line bg-ink-950/70 px-2 py-1 font-mono text-[10px] text-paper-2">
                  {formatHotkey(settings.hotkeyScreenshot, window.podium.platform)}
                </kbd>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}
