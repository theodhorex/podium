import { useEffect, useMemo, useState } from 'react'
import type { ReactElement } from 'react'
import type { LiveAction, LiveSnapshot, UiLanguage } from '../../../shared/types'
import { EMPTY_SNAPSHOT } from '../../../shared/types'
import { GlanceCues } from '../components/GlanceCues'
import { RichText } from '../components/RichText'
import { Button, Chip, Eyebrow, IconButton } from '../components/ui'
import {
  ArrowRightIcon,
  CaptureIcon,
  LogoMark,
  PauseIcon,
  PlayIcon,
  RefreshIcon,
  StopIcon,
  XIcon
} from '../lib/icons'
import { I18nProvider, makeT } from '../lib/i18n'
import { cx, formatClock } from '../lib/utils'

function send(action: LiveAction): void {
  window.podium.live.sendAction(action)
}

const STATUS_TONES: Record<string, { pill: string; dot: string }> = {
  idle: { pill: 'border-line bg-white/[0.03] text-muted', dot: 'bg-faint' },
  live: {
    pill: 'border-accent/30 bg-accent/10 text-accent-strong',
    dot: 'animate-pulse-dot bg-accent'
  },
  demo: { pill: 'border-steel/30 bg-steel/10 text-[#ccd4dd]', dot: 'bg-steel' }
}

function OverlayView({
  snap,
  opacity,
  lang
}: {
  snap: LiveSnapshot
  opacity: number
  lang: UiLanguage
}): ReactElement {
  const t = useMemo(() => makeT(lang), [lang])
  const showGlance = snap.mode === 'glance'
  const streaming = snap.answerStatus === 'streaming'
  const glanceStreaming = snap.glanceStatus === 'streaming'
  const listening = snap.active && snap.listening
  const statusTone = !snap.active
    ? 'idle'
    : listening
      ? 'live'
      : snap.demo
        ? 'demo'
        : streaming
          ? 'live'
          : 'demo'
  const tone = STATUS_TONES[statusTone]

  return (
    <div className="fixed inset-0 p-2.5">
      <div
        className="flex h-full flex-col overflow-hidden rounded-[18px] border border-line-strong text-paper shadow-[0_30px_80px_-24px_rgba(0,0,0,0.9)] backdrop-blur-xl"
        style={{ backgroundColor: `rgba(16, 15, 12, ${opacity})` }}
      >
        <header className="flex flex-none items-center gap-2 border-b border-line px-4 py-3">
          <div className="flex flex-none items-center gap-2">
            <span className="grid h-6.5 w-6.5 place-items-center rounded-[6px] bg-accent text-accent-ink">
              <LogoMark size={15} />
            </span>
            <span className="display-title text-[17px] text-paper">Podium</span>
          </div>
          <div className="ml-auto flex min-w-0 items-center gap-2">
            <div
              className={cx(
                'inline-flex min-w-0 items-center gap-1.5 rounded-[5px] border px-2 py-1 font-mono text-[9px] tracking-[0.06em] uppercase',
                tone.pill
              )}
            >
              <span className={cx('h-1.5 w-1.5 flex-none rounded-[1px]', tone.dot)} />
              <span className="truncate">{t(snap.statusText)}</span>
            </div>
            <span className="flex-none font-mono text-[11px] tabular-nums text-paper-2">
              {formatClock(snap.elapsedSec)}
            </span>
            <button
              type="button"
              className="inline-flex h-7.5 w-7.5 flex-none items-center justify-center rounded-[9px] border border-line bg-white/[0.03] text-paper-2 transition hover:border-line-strong hover:bg-ink-700 hover:text-paper"
              onClick={() => void window.podium.overlay.close()}
              title={t('Sembunyikan overlay')}
              aria-label={t('Sembunyikan overlay')}
            >
              <XIcon size={15} />
            </button>
          </div>
        </header>

        {snap.active ? (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Eyebrow>{t('Pertanyaan')}</Eyebrow>
                {snap.questionCoding ? <Chip tone="accent">{t('Koding')}</Chip> : null}
              </div>
              <div
                className="inline-flex items-center gap-0.5 rounded-[10px] border border-line bg-ink-950/60 p-0.5"
                role="tablist"
                aria-label={t('Mode jawaban')}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={!showGlance}
                  className={cx(
                    'inline-flex h-6 items-center rounded-[7px] px-2.5 text-[10.5px] font-semibold transition',
                    !showGlance
                      ? 'bg-accent text-accent-ink'
                      : 'text-muted hover:bg-white/[0.05] hover:text-paper'
                  )}
                  onClick={() => send({ type: 'set-mode', mode: 'full' })}
                >
                  {t('Lengkap')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={showGlance}
                  className={cx(
                    'inline-flex h-6 items-center rounded-[7px] px-2.5 text-[10.5px] font-semibold transition',
                    showGlance
                      ? 'bg-accent text-accent-ink'
                      : 'text-muted hover:bg-white/[0.05] hover:text-paper'
                  )}
                  onClick={() => send({ type: 'set-mode', mode: 'glance' })}
                >
                  {t('Kilasan')}
                </button>
              </div>
            </div>

            {snap.question ? (
              <div className="display-title text-[18px] leading-snug text-paper">{snap.question}</div>
            ) : (
              <div className="text-xs leading-relaxed text-faint">
                {t('Menunggu pertanyaan pewawancara…')}
              </div>
            )}

            <div className="h-px flex-none bg-line" />

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5">
              {showGlance ? (
                <>
                  <GlanceCues
                    text={snap.glance}
                    streaming={glanceStreaming}
                    size="lg"
                    emptyLabel={t('Poin kilasan muncul di sini begitu pertanyaan terdeteksi.')}
                  />
                  {snap.glanceStatus === 'error' && !snap.glance ? (
                    <div className="mt-2.5 rounded-[11px] border border-warn/25 bg-warn/10 px-3 py-2 text-[11px] text-[#f2d7a3]">
                      {t('Poin kilasan tidak tersedia untuk jawaban ini.')}
                    </div>
                  ) : null}
                </>
              ) : (
                <>
                  {snap.answer ? <RichText text={snap.answer} /> : null}
                  {streaming && snap.answer ? (
                    <span className="mt-1.5 inline-block h-4 w-1.5 animate-caret-blink rounded-[1px] bg-accent align-middle" />
                  ) : null}
                  {streaming && !snap.answer ? (
                    <div className="flex items-center gap-2.5 text-xs text-muted">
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
                      {t('Menyusun jawaban Anda…')}
                    </div>
                  ) : null}
                  {snap.answerStatus === 'error' ? (
                    <div className="flex flex-col gap-1.5 rounded-[12px] border border-danger/30 bg-danger/10 p-3 text-xs">
                      <strong className="text-[#ffc9bf]">
                        {t('Tidak dapat menyelesaikan jawaban ini.')}
                      </strong>
                      <span className="leading-relaxed text-[#ffc9bf]/80">
                        {(snap.answerError && t(snap.answerError)) ||
                          t('Periksa penyedia AI dan koneksi Anda di Pengaturan.')}
                      </span>
                      <Button
                        variant="danger"
                        size="sm"
                        className="mt-1 w-fit"
                        onClick={() => send({ type: 'answer-now' })}
                      >
                        {t('Coba lagi')}
                      </Button>
                    </div>
                  ) : null}
                  {!streaming && !snap.answer && snap.answerStatus !== 'error' ? (
                    <div className="text-xs leading-relaxed text-faint">
                      {snap.demo
                        ? t('Jawaban akan dialirkan di sini begitu pertanyaan muncul.')
                        : t('Mendengarkan pertanyaan — atau minta jawaban kapan saja.')}
                    </div>
                  ) : null}
                </>
              )}
            </div>

            {snap.recentLines.length > 0 ? (
              <div className="flex flex-none flex-col gap-1.5 rounded-[12px] border border-line bg-white/[0.025] px-3 py-2.5">
                {snap.recentLines.slice(-2).map((line) => (
                  <div
                    key={line.id}
                    className={cx(
                      'flex items-start gap-2 text-[11px]',
                      !line.final && 'opacity-55'
                    )}
                  >
                    <span
                      className={cx(
                        'w-16 flex-none pt-px font-mono text-[8.5px] tracking-wide uppercase',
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
                    <span className="min-w-0 flex-1 leading-snug text-paper-2">{line.text}</span>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-1 items-center px-7 py-6">
            <div className="flex max-w-[420px] flex-col items-start gap-3 border-l-2 border-accent pl-5">
              <span className="font-mono text-[10px] font-medium tracking-[0.16em] text-muted uppercase">
                {t('Podium · overlay')}
              </span>
              <h2 className="display-title text-[30px] leading-[1.0] text-paper">
                {snap.savedAt ? t('Sesi tersimpan.') : t('Copilot privat Anda.')}
              </h2>
              <p className="text-xs leading-relaxed text-muted">
                {snap.savedAt
                  ? t('Transkrip dan jawaban ada di Riwayat. Mulai sesi lain kapan pun Anda siap.')
                  : t(
                      'Pertanyaan langsung dan poin jawaban instan muncul di sini, di atas aplikasi apa pun — dan tidak terlihat saat berbagi layar.'
                    )}
              </p>
              <Button
                variant="primary"
                size="lg"
                className="mt-1"
                onClick={() => send({ type: 'start-session' })}
              >
                <PlayIcon size={15} /> {t('Mulai sesi')}
              </Button>
              <span className="text-[10.5px] leading-relaxed text-faint">
                {t('Mode demo langsung berfungsi — tanpa kunci API maupun login CLI.')}
              </span>
            </div>
          </div>
        )}

        {snap.active ? (
          <footer className="flex flex-none flex-wrap items-center gap-2 border-t border-line px-4 py-3">
            <Button
              variant="primary"
              size="sm"
              onClick={() => send({ type: 'answer-now' })}
              title={t('Jawab sekarang')}
            >
              <RefreshIcon size={14} /> {t('Jawab sekarang')}
            </Button>
            <Button
              variant="soft"
              size="sm"
              onClick={() => send({ type: 'capture-screen' })}
              title={t('Tangkap layar dan selesaikan')}
            >
              <CaptureIcon size={14} /> {t('Tangkap')}
            </Button>
            <span className="flex-1" />
            {snap.demo ? (
              <>
                <IconButton
                  size="sm"
                  onClick={() =>
                    send({ type: snap.demoPlaying ? 'pause-demo' : 'play-demo' })
                  }
                  title={snap.demoPlaying ? t('Jeda demo') : t('Putar demo')}
                  aria-label={snap.demoPlaying ? t('Jeda demo') : t('Putar demo')}
                >
                  {snap.demoPlaying ? <PauseIcon size={13} /> : <PlayIcon size={13} />}
                </IconButton>
                <IconButton
                  size="sm"
                  onClick={() => send({ type: 'next-demo' })}
                  title={t('Pertanyaan demo berikutnya')}
                  aria-label={t('Pertanyaan demo berikutnya')}
                >
                  <ArrowRightIcon size={14} />
                </IconButton>
              </>
            ) : null}
            <Button
              variant="danger"
              size="sm"
              onClick={() => send({ type: 'stop-session' })}
              title={t('Akhiri sesi')}
            >
              <StopIcon size={12} /> {t('Akhiri')}
            </Button>
          </footer>
        ) : null}
      </div>
    </div>
  )
}

export default function Overlay(): ReactElement {
  const [snap, setSnap] = useState<LiveSnapshot>(EMPTY_SNAPSHOT)
  const [opacity, setOpacity] = useState(0.96)
  const [lang, setLang] = useState<UiLanguage>('id')

  useEffect(() => {
    let alive = true
    const off = window.podium.live.onSnapshot((next) => {
      if (alive) setSnap(next)
    })
    void window.podium.live
      .getSnapshot()
      .then((next) => {
        if (alive && next) setSnap(next)
      })
      .catch(() => undefined)

    const loadSettings = (): void => {
      void window.podium.settings
        .get()
        .then((s) => {
          if (!alive) return
          setOpacity(s.overlayOpacity)
          setLang(s.uiLanguage)
        })
        .catch(() => undefined)
    }
    loadSettings()
    const iv = window.setInterval(loadSettings, 1500)
    return () => {
      alive = false
      off()
      window.clearInterval(iv)
    }
  }, [])

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  return (
    <I18nProvider lang={lang}>
      <OverlayView snap={snap} opacity={opacity} lang={lang} />
    </I18nProvider>
  )
}
