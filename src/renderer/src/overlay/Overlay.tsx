import { useEffect, useState } from 'react'
import type { CSSProperties, ReactElement } from 'react'
import type { LiveAction, LiveSnapshot } from '../../../shared/types'
import { EMPTY_SNAPSHOT } from '../../../shared/types'
import { GlanceCues } from '../components/GlanceCues'
import { RichText } from '../components/RichText'
import {
  ArrowRightIcon,
  LogoMark,
  MonitorIcon,
  PauseIcon,
  PlayIcon,
  StopIcon,
  XIcon,
  ZapIcon
} from '../lib/icons'
import { cx, formatClock } from '../lib/utils'

function send(action: LiveAction): void {
  window.podium.live.sendAction(action)
}

export default function Overlay(): ReactElement {
  const [snap, setSnap] = useState<LiveSnapshot>(EMPTY_SNAPSHOT)
  const [opacity, setOpacity] = useState(0.96)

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
          if (alive) setOpacity(s.overlayOpacity)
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

  const style = { '--ov-opacity': String(opacity) } as CSSProperties

  return (
    <div className="ov-root" style={style}>
      <div className="ov-card">
        <header className="ov-top">
          <div className="ov-brand">
            <span className="ov-mark">
              <LogoMark size={15} />
            </span>
            <span className="ov-name">Podium</span>
          </div>
          <div className={cx('ov-status', `tone-${statusTone}`)}>
            <span className="ov-dot" />
            <span className="ov-status-text">{snap.statusText}</span>
          </div>
          <span className="ov-time">{formatClock(snap.elapsedSec)}</span>
          <button
            type="button"
            className="ov-icon-btn"
            onClick={() => void window.podium.overlay.close()}
            title="Sembunyikan overlay"
            aria-label="Sembunyikan overlay"
          >
            <XIcon size={15} />
          </button>
        </header>

        {snap.active ? (
          <div className="ov-body">
            <div className="ov-qhead">
              <span className="eyebrow">
                Pertanyaan
                {snap.questionCoding ? <span className="chip chip-coral">Koding</span> : null}
              </span>
              <div className="ov-mode" role="tablist" aria-label="Mode jawaban">
                <button
                  type="button"
                  role="tab"
                  aria-selected={!showGlance}
                  className={cx('ov-mode-btn', !showGlance && 'active')}
                  onClick={() => send({ type: 'set-mode', mode: 'full' })}
                >
                  Lengkap
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={showGlance}
                  className={cx('ov-mode-btn', showGlance && 'active')}
                  onClick={() => send({ type: 'set-mode', mode: 'glance' })}
                >
                  Kilasan
                </button>
              </div>
            </div>

            <div className="ov-question">
              {snap.question || (
                <span className="ov-placeholder">Menunggu pertanyaan pewawancara…</span>
              )}
            </div>

            <div className="ov-rule" />

            <div className="ov-answer">
              {showGlance ? (
                <>
                  <GlanceCues
                    text={snap.glance}
                    streaming={glanceStreaming}
                    size="lg"
                    emptyLabel="Poin kilasan muncul di sini begitu pertanyaan terdeteksi."
                  />
                  {snap.glanceStatus === 'error' && !snap.glance ? (
                    <div className="ov-note">Poin kilasan tidak tersedia untuk jawaban ini.</div>
                  ) : null}
                </>
              ) : (
                <>
                  {snap.answer ? <RichText text={snap.answer} /> : null}
                  {streaming && snap.answer ? <span className="stream-caret" /> : null}
                  {streaming && !snap.answer ? (
                    <div className="ov-thinking">
                      <span className="thinking-dots">
                        <i />
                        <i />
                        <i />
                      </span>
                      Menyusun jawaban Anda…
                    </div>
                  ) : null}
                  {snap.answerStatus === 'error' ? (
                    <div className="ov-error">
                      <strong>Tidak dapat menyelesaikan jawaban ini.</strong>
                      <span>
                        {snap.answerError ||
                          'Periksa penyedia AI dan koneksi Anda di Pengaturan.'}
                      </span>
                      <button
                        type="button"
                        className="ov-btn"
                        onClick={() => send({ type: 'answer-now' })}
                      >
                        Coba lagi
                      </button>
                    </div>
                  ) : null}
                  {!streaming && !snap.answer && snap.answerStatus !== 'error' ? (
                    <div className="ov-placeholder">
                      {snap.demo
                        ? 'Jawaban akan dialirkan di sini begitu pertanyaan muncul.'
                        : 'Mendengarkan pertanyaan — atau minta jawaban kapan saja.'}
                    </div>
                  ) : null}
                </>
              )}
            </div>

            {snap.recentLines.length > 0 ? (
              <div className="ov-recent">
                {snap.recentLines.slice(-2).map((line) => (
                  <div key={line.id} className={cx('ov-recent-line', !line.final && 'interim')}>
                    <span className={cx('ov-recent-tag', line.speaker)}>
                      {line.speaker === 'interviewer'
                        ? 'Pewawancara'
                        : line.speaker === 'candidate'
                          ? 'Anda'
                          : 'Catatan'}
                    </span>
                    <span className="ov-recent-text">{line.text}</span>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="ov-idle">
            <div className="ov-idle-mark">
              <LogoMark size={36} />
            </div>
            <h2>{snap.savedAt ? 'Sesi tersimpan.' : 'Copilot privat Anda.'}</h2>
            <p>
              {snap.savedAt
                ? 'Transkrip dan jawaban ada di Riwayat. Mulai sesi lain kapan pun Anda siap.'
                : 'Pertanyaan langsung dan poin jawaban instan muncul di sini, di atas aplikasi apa pun — dan tidak terlihat saat berbagi layar.'}
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => send({ type: 'start-session' })}
            >
              <PlayIcon size={15} /> Mulai sesi
            </button>
            <span className="ov-idle-note">
              Mode demo langsung berfungsi — tanpa kunci API maupun login CLI.
            </span>
          </div>
        )}

        {snap.active ? (
          <footer className="ov-foot">
            <button
              type="button"
              className="ov-btn ov-btn-primary"
              onClick={() => send({ type: 'answer-now' })}
              title="Jawab sekarang"
            >
              <ZapIcon size={14} /> Jawab sekarang
            </button>
            <button
              type="button"
              className="ov-btn"
              onClick={() => send({ type: 'capture-screen' })}
              title="Tangkap layar dan selesaikan"
            >
              <MonitorIcon size={14} /> Tangkap
            </button>
            <span className="ov-spacer" />
            {snap.demo ? (
              <>
                <button
                  type="button"
                  className="ov-icon-btn ov-icon-btn-bordered"
                  onClick={() =>
                    send({ type: snap.demoPlaying ? 'pause-demo' : 'play-demo' })
                  }
                  title={snap.demoPlaying ? 'Jeda demo' : 'Putar demo'}
                  aria-label={snap.demoPlaying ? 'Jeda demo' : 'Putar demo'}
                >
                  {snap.demoPlaying ? <PauseIcon size={13} /> : <PlayIcon size={13} />}
                </button>
                <button
                  type="button"
                  className="ov-icon-btn ov-icon-btn-bordered"
                  onClick={() => send({ type: 'next-demo' })}
                  title="Pertanyaan demo berikutnya"
                  aria-label="Pertanyaan demo berikutnya"
                >
                  <ArrowRightIcon size={14} />
                </button>
              </>
            ) : null}
            <button
              type="button"
              className="ov-btn ov-btn-quiet-danger"
              onClick={() => send({ type: 'stop-session' })}
              title="Akhiri sesi"
            >
              <StopIcon size={12} /> Akhiri
            </button>
          </footer>
        ) : null}
      </div>
    </div>
  )
}
