import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent, ReactElement } from 'react'
import type { CareerProfile, Settings, SttSource } from '../../../shared/types'
import { GlanceCues } from '../components/GlanceCues'
import { RichText } from '../components/RichText'
import { Segmented, Toggle } from '../components/ui'
import { DEMO_SCRIPT } from '../lib/demo'
import {
  AlertIcon,
  ArrowRightIcon,
  CheckIcon,
  CopyIcon,
  EyeIcon,
  EyeOffIcon,
  LogoMark,
  MonitorIcon,
  PauseIcon,
  PlayIcon,
  RefreshIcon,
  SparklesIcon,
  StopIcon,
  XIcon
} from '../lib/icons'
import type { Page, ShowToast } from '../lib/nav'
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
  const profileFilled = Boolean(
    profile.name.trim() ||
      profile.summary.trim() ||
      profile.experiences.length > 0 ||
      profile.resumeText.trim()
  )
  const displayAnswer = (showGlance ? answer.glanceText : answer.text).trim()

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
      onToast('Tersalin ke papan klip', 'success')
    } else {
      onToast('Gagal menyalin ke papan klip', 'error')
    }
  }

  return (
    <div className="page live-page">
      <div className="page-head">
        <div className="page-head-copy">
          <div className="eyebrow">Copilot langsung</div>
          <h1 className="display">Kendalikan percakapan.</h1>
          <p className="lede">
            {demoEffective
              ? 'Mode demo: pertanyaan wawancara skrip mengalirkan jawaban realistis yang dibangun dari profil karier Anda — tanpa kunci API atau login CLI.'
              : `Mode langsung: ${providerLabel(settings)} menyusun jawaban sementara Deepgram mentranskripsi ruangan.`}
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-ghost" onClick={onToggleOverlay}>
            {overlayOpen ? <EyeOffIcon size={16} /> : <EyeIcon size={16} />}
            {overlayOpen ? 'Sembunyikan overlay' : 'Buka overlay'}
          </button>
          {active ? (
            <button type="button" className="btn btn-danger" onClick={() => session.stop()}>
              <StopIcon size={13} /> Akhiri sesi
            </button>
          ) : (
            <button type="button" className="btn btn-primary btn-lg" onClick={onStart}>
              <PlayIcon size={15} /> {demoEffective ? 'Mulai sesi demo' : 'Mulai sesi'}
            </button>
          )}
        </div>
      </div>

      {state.error ? (
        <div className="banner banner-error" role="alert">
          <AlertIcon size={17} />
          <div className="banner-text">{state.error}</div>
          <button
            type="button"
            className="btn btn-soft btn-sm"
            onClick={() => onNavigate('settings')}
          >
            Buka pengaturan
          </button>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            onClick={() => session.clearError()}
            aria-label="Tutup pesan"
          >
            <XIcon size={14} />
          </button>
        </div>
      ) : null}

      <div className="live-grid">
        <section className="card stage" aria-label="Panggung jawaban langsung">
          <div className="stage-bar">
            <div className="stage-status">
              <span
                className={cx(
                  'live-dot',
                  active ? (state.demo ? 'demo' : 'live') : 'idle',
                  snapshot.listening && 'pulse'
                )}
              />
              <span className="stage-status-text">{snapshot.statusText}</span>
            </div>
            <div className="stage-controls">
              <span className="timer" title="Durasi sesi">
                {formatClock(state.elapsedSec)}
              </span>
              <Segmented
                options={[
                  { value: 'full', label: 'Lengkap' },
                  { value: 'glance', label: 'Kilasan' }
                ]}
                value={state.mode}
                onChange={(mode) => session.setMode(mode)}
                ariaLabel="Mode jawaban"
                size="sm"
              />
            </div>
          </div>

          <div className="question-block">
            <div className="question-label">
              <span className="eyebrow">Pertanyaan</span>
              {state.questionCoding ? <span className="chip chip-coral">Koding</span> : null}
              {active && state.demo && state.demoIndex >= 0 ? (
                <span className="chip">
                  Demo {state.demoIndex + 1} / {DEMO_SCRIPT.length}
                </span>
              ) : null}
            </div>
            {state.question ? (
              <div className="question-text">{state.question}</div>
            ) : (
              <div className="question-text placeholder">
                {active
                  ? state.demo
                    ? 'Pertanyaan demo berikutnya akan segera muncul — atau ketik pertanyaan Anda sendiri di bawah.'
                    : 'Mendengarkan pertanyaan pewawancara…'
                  : 'Mulai sesi untuk melihat setiap pertanyaan di sini begitu ditanyakan.'}
              </div>
            )}
          </div>

          <div className="answer-head">
            <div className="answer-head-left">
              <span className="eyebrow">
                {showGlance
                  ? 'Poin kilasan'
                  : state.questionCoding
                    ? 'Solusi'
                    : 'Jawaban yang disarankan'}
              </span>
              {showGlance ? (
                glanceStreaming ? (
                  <span className="status-pill streaming">
                    <i /> Menulis…
                  </span>
                ) : answer.glanceStatus === 'done' && answer.glanceText ? (
                  <span className="status-pill done">
                    <CheckIcon size={12} /> Siap
                  </span>
                ) : null
              ) : streaming ? (
                <span className="status-pill streaming">
                  <i /> Menulis…
                </span>
              ) : answer.status === 'done' && answer.text ? (
                <span className="status-pill done">
                  <CheckIcon size={12} /> Siap
                </span>
              ) : null}
            </div>
            <div className="answer-head-actions">
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() => session.answerNow()}
                disabled={!active}
                title={`Buat ulang jawaban (${formatHotkey(settings.hotkeyAnswerNow, window.podium.platform)})`}
              >
                <RefreshIcon size={14} /> Jawab sekarang
              </button>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() => void copyAnswer()}
                disabled={!displayAnswer}
              >
                {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />} {copied ? 'Tersalin' : 'Salin'}
              </button>
            </div>
          </div>

          <div className={cx('answer-body', showGlance && 'glance-mode')}>
            {!active && !answer.text && !answer.glanceText ? (
              <div className="answer-empty">
                <div className="answer-empty-icon">
                  <SparklesIcon size={22} />
                </div>
                <div>
                  <div className="answer-empty-title">Jawaban muncul di sini, dialirkan langsung.</div>
                  <p>
                    {demoEffective
                      ? 'Tekan “Mulai sesi demo” untuk melihat lima pertanyaan wawancara skrip diputar dengan jawaban lengkap dan poin kilasan. Anda juga bisa mengetik pertanyaan apa pun di bawah.'
                      : 'Pertanyaan dideteksi dari ucapan pewawancara dan dijawab dalam hitungan detik. Anda juga bisa mengetik pertanyaan atau menangkap layar.'}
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
                      ? 'Poin kilasan tidak tersedia untuk jawaban ini — beralih ke Lengkap.'
                      : 'Poin kilasan akan muncul di sini.'
                  }
                />
                {answer.glanceStatus === 'error' && !answer.glanceText ? (
                  <div className="inline-note">
                    Poin kilasan tidak dapat dibuat untuk jawaban ini. Beralih ke Lengkap atau coba
                    “Jawab sekarang”.
                  </div>
                ) : null}
              </>
            ) : (
              <>
                {answer.text ? <RichText text={answer.text} /> : null}
                {streaming && answer.text ? <span className="stream-caret" /> : null}
                {streaming && !answer.text ? (
                  <div className="thinking-row">
                    <span className="thinking-dots">
                      <i />
                      <i />
                      <i />
                    </span>
                    Membaca pertanyaan dan menyusun jawaban Anda…
                  </div>
                ) : null}
                {answer.status === 'error' ? (
                  <div className="answer-error">
                    <div className="answer-error-title">
                      <AlertIcon size={16} /> Tidak dapat menyelesaikan jawaban ini
                    </div>
                    <p>{answer.error}</p>
                    <div className="answer-error-actions">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => session.answerNow()}
                      >
                        <RefreshIcon size={14} /> Coba lagi
                      </button>
                      <button
                        type="button"
                        className="btn btn-soft btn-sm"
                        onClick={() => onNavigate('settings')}
                      >
                        Periksa pengaturan
                      </button>
                    </div>
                  </div>
                ) : null}
                {!streaming && !answer.text && answer.status !== 'error' && active ? (
                  <div className="empty-inline">Belum ada jawaban untuk pertanyaan ini.</div>
                ) : null}
              </>
            )}
          </div>

          <form className="composer" onSubmit={onSubmit}>
            <textarea
              ref={inputRef}
              className="composer-input"
              rows={1}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={onComposerKey}
              placeholder="Ketik pertanyaan atau tempel perintah koding…"
              aria-label="Ketik pertanyaan"
            />
            <div className="composer-actions">
              <button
                type="button"
                className="icon-btn"
                title={`Tangkap layar dan selesaikan (${formatHotkey(settings.hotkeyScreenshot, window.podium.platform)})`}
                aria-label="Tangkap layar dan selesaikan"
                onClick={() => void session.captureScreen()}
              >
                <MonitorIcon size={17} />
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={!typed.trim()}>
                <SparklesIcon size={14} /> Jawab
              </button>
            </div>
          </form>
          <div className="composer-hint">
            <span>Enter untuk kirim · Shift+Enter untuk baris baru</span>
            <span>Berfungsi di mode demo dan langsung.</span>
          </div>
        </section>

        <aside className="rail" aria-label="Detail sesi">
          <section className="card rail-card transcript-card">
            <div className="rail-head">
              <span className="eyebrow">Transkrip</span>
              {state.lines.length > 0 ? (
                <span className="count-chip">{state.lines.filter((l) => l.final).length}</span>
              ) : null}
            </div>
            <div className="transcript-list">
              {state.lines.length === 0 ? (
                <div className="rail-empty">
                  {active
                    ? state.demo
                      ? 'Pertanyaan demo ditranskripsi di sini saat ditanyakan.'
                      : 'Mentranskripsi… ucapan pewawancara dan kandidat akan muncul di sini.'
                    : 'Transkrip langsung muncul di sini selama sesi.'}
                </div>
              ) : (
                state.lines.map((line) => (
                  <div
                    key={line.id}
                    className={cx('tline', `speaker-${line.speaker}`, !line.final && 'interim')}
                  >
                    <span className="tline-tag">
                      {line.speaker === 'interviewer'
                        ? 'Pewawancara'
                        : line.speaker === 'candidate'
                          ? 'Anda'
                          : 'Catatan'}
                    </span>
                    <span className="tline-text">{line.text}</span>
                  </div>
                ))
              )}
              <div ref={transcriptEndRef} />
            </div>
          </section>

          {showDemoCard ? (
            <section className="card rail-card">
              <div className="rail-head">
                <span className="eyebrow">Skrip demo</span>
                <span className="count-chip">
                  {Math.max(0, state.demoIndex + 1)}/{DEMO_SCRIPT.length}
                </span>
              </div>
              <div className="demo-list">
                {DEMO_SCRIPT.map((item, index) => (
                  <div
                    key={item.question}
                    className={cx(
                      'demo-item',
                      active && index === state.demoIndex && 'current',
                      active && index < state.demoIndex && 'done'
                    )}
                  >
                    <span className="demo-num">
                      {active && index < state.demoIndex ? (
                        <CheckIcon size={12} />
                      ) : (
                        String(index + 1).padStart(2, '0')
                      )}
                    </span>
                    <span className="demo-q">{item.question}</span>
                    {item.coding ? <span className="chip chip-coral">Kode</span> : null}
                  </div>
                ))}
              </div>
              <div className="rail-actions">
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={() => (active && state.demoPlaying ? session.stopDemo() : session.playDemo())}
                >
                  {active && state.demoPlaying ? (
                    <>
                      <PauseIcon size={13} /> Jeda
                    </>
                  ) : (
                    <>
                      <PlayIcon size={13} /> {active && state.demo ? 'Putar demo' : 'Mulai demo'}
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={() => session.nextDemoQuestion()}
                >
                  <ArrowRightIcon size={14} /> Pertanyaan berikutnya
                </button>
              </div>
              <div className="profile-snippet">
                <span className={cx('src-dot', profileFilled ? 'ok' : 'off')} />
                <span className="profile-snippet-text">
                  {profileFilled
                    ? `Disesuaikan dengan ${profile.name || 'profil Anda'}${profile.headline ? ` · ${profile.headline}` : ''}`
                    : 'Belum ada profil — jawaban memakai contoh umum.'}
                </span>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => onNavigate('profile')}
                >
                  {profileFilled ? 'Ubah' : 'Tambah profil'}
                </button>
              </div>
              <p className="rail-note">
                {demoEffective
                  ? llmReady
                    ? `Mode demo aktif di Pengaturan, tetapi ${providerLabel(settings)} sudah siap. Matikan Mode demo untuk menjawab dengan penyedia AI Anda.`
                    : 'Jawaban disimulasikan dari profil karier Anda. Siapkan penyedia AI (OpenCode gratis, atau Gemini/GPT lewat CLI laptop/kunci API) di Pengaturan dan matikan Mode demo untuk audio wawancara nyata.'
                  : 'Kontrol demo tersedia selama Mode demo aktif.'}
              </p>
              {demoEffective ? (
                <button type="button" className="link-btn" onClick={() => onNavigate('settings')}>
                  Pengaturan AI & transkripsi <ArrowRightIcon size={13} />
                </button>
              ) : null}
            </section>
          ) : (
            <section className="card rail-card">
              <div className="rail-head">
                <span className="eyebrow">Sumber audio</span>
                <button
                  type="button"
                  className="icon-btn icon-btn-sm"
                  onClick={() => void session.refreshDevices(true)}
                  title="Muat ulang perangkat audio"
                  aria-label="Muat ulang perangkat audio"
                >
                  <RefreshIcon size={14} />
                </button>
              </div>
              <div className="segmented segmented-sm audio-kind" role="tablist" aria-label="Jenis input">
                <button
                  type="button"
                  role="tab"
                  aria-selected={state.inputKind === 'system'}
                  className={cx('segment', state.inputKind === 'system' && 'active')}
                  onClick={() => session.setInputKind('system')}
                >
                  Audio sistem
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={state.inputKind === 'device'}
                  className={cx('segment', state.inputKind === 'device' && 'active')}
                  onClick={() => session.setInputKind('device')}
                >
                  Perangkat input
                </button>
              </div>
              {state.inputKind === 'device' ? (
                <select
                  className="input select"
                  value={state.deviceId}
                  onChange={(e) => session.setDeviceId(e.target.value)}
                  aria-label="Perangkat input"
                >
                  <option value="">Input bawaan sistem</option>
                  {state.devices.map((device) => (
                    <option key={device.deviceId} value={device.deviceId}>
                      {truncate(device.label, 48)}
                    </option>
                  ))}
                </select>
              ) : null}
              <div className="source-list">
                <div className="source-row">
                  <span
                    className={cx(
                      'src-dot',
                      state.capturing.interviewer
                        ? state.sttStatus.interviewer.state === 'error'
                          ? 'err'
                          : 'ok'
                        : 'off'
                    )}
                  />
                  <div className="source-copy">
                    <div className="source-name">Audio pewawancara</div>
                    <div className="source-desc">{sourceDescription(state, 'interviewer')}</div>
                  </div>
                </div>
                <div className="source-row">
                  <span
                    className={cx(
                      'src-dot',
                      state.capturing.candidate
                        ? state.sttStatus.candidate.state === 'error'
                          ? 'err'
                          : 'ok'
                        : 'off'
                    )}
                  />
                  <div className="source-copy">
                    <div className="source-name">Mikrofon Anda</div>
                    <div className="source-desc">{sourceDescription(state, 'candidate')}</div>
                  </div>
                  <Toggle
                    checked={state.micEnabled}
                    onChange={(next) => session.setMicEnabled(next)}
                    label="Tangkap mikrofon saya"
                  />
                </div>
              </div>
              <p className="rail-note">{platformHint(window.podium.platform, state.inputKind)}</p>
            </section>
          )}

          {state.qa.length > 0 ? (
            <section className="card rail-card">
              <div className="rail-head">
                <span className="eyebrow">Sesi ini</span>
                <span className="count-chip">{state.qa.length}</span>
              </div>
              <div className="qa-list">
                {state.qa.map((qa) => (
                  <button
                    key={qa.id}
                    type="button"
                    className={cx('qa-item', state.current?.id === qa.id && 'active')}
                    onClick={() => session.selectAnswer(qa.id)}
                  >
                    <span className="qa-q">{truncate(qa.question, 72)}</span>
                    <span className="qa-meta">
                      {qa.coding ? 'Koding' : 'Jawaban'} · {SOURCE_LABEL[qa.source] || qa.source}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          <section className="card rail-card shortcuts">
            <div className="rail-head">
              <span className="eyebrow">Pintasan</span>
              <LogoMark size={14} className="muted-icon" />
            </div>
            <div className="shortcut-row">
              <span>Tampilkan/sembunyikan overlay</span>
              <kbd>{formatHotkey(settings.hotkeyToggleOverlay, window.podium.platform)}</kbd>
            </div>
            <div className="shortcut-row">
              <span>Jawab sekarang</span>
              <kbd>{formatHotkey(settings.hotkeyAnswerNow, window.podium.platform)}</kbd>
            </div>
            <div className="shortcut-row">
              <span>Tangkap layar</span>
              <kbd>{formatHotkey(settings.hotkeyScreenshot, window.podium.platform)}</kbd>
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}
