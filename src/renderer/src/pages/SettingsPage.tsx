import { useEffect, useId, useRef, useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import {
  GEMINI_API_MODELS,
  GEMINI_CLI_MODELS,
  GPT_API_MODELS,
  GPT_CLI_MODELS,
  OPENCODE_MODELS,
  modelLabel
} from '../../../shared/models'
import type { ModelOption } from '../../../shared/models'
import type { AiProvider, LlmProviderStatusMap, Settings, SttLanguage } from '../../../shared/types'
import { DEFAULT_SETTINGS } from '../../../shared/types'
import { Segmented, SwitchRow } from '../components/ui'
import {
  AlertIcon,
  ArrowRightIcon,
  CheckIcon,
  EyeIcon,
  EyeOffIcon,
  KeyboardIcon,
  LogoMark,
  MonitorIcon,
  ShieldIcon,
  SparklesIcon,
  VolumeIcon
} from '../lib/icons'
import type { ShowToast } from '../lib/nav'
import {
  cx,
  errorText,
  formatHotkey,
  providerDisplayName,
  providerLabel,
  providerStatusLabel,
  uid
} from '../lib/utils'

interface SettingsPageProps {
  settings: Settings
  status: 'saved' | 'saving'
  providerStatus: LlmProviderStatusMap | null
  onChange: (patch: Partial<Settings>) => void
  onToast: ShowToast
  version: string
}

const STT_LANGUAGE_LABEL: Record<SttLanguage, string> = {
  en: 'Inggris',
  id: 'Indonesia',
  multi: 'Multi'
}

function ExternalLink({
  href,
  children
}: {
  href: string
  children: ReactNode
}): ReactElement {
  return (
    <a className="link-btn" href={href} target="_blank" rel="noreferrer noopener">
      {children} <ArrowRightIcon size={12} />
    </a>
  )
}

function SecretInput({
  id,
  value,
  onChange,
  placeholder
}: {
  id: string
  value: string
  onChange: (next: string) => void
  placeholder: string
}): ReactElement {
  const [show, setShow] = useState(false)
  return (
    <div className="secret-row">
      <input
        id={id}
        className="input mono-input"
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
      />
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? 'Sembunyikan kunci' : 'Tampilkan kunci'}
      >
        {show ? <EyeOffIcon size={14} /> : <EyeIcon size={14} />} {show ? 'Sembunyikan' : 'Tampilkan'}
      </button>
    </div>
  )
}

function ModelPicker({
  label,
  value,
  options,
  fallbackId,
  onChange,
  hint,
  tag
}: {
  label: string
  value: string
  options: ModelOption[]
  fallbackId: string
  onChange: (next: string) => void
  hint?: ReactNode
  tag?: string
}): ReactElement {
  const id = useId()
  const trimmed = value.trim()
  const known = options.some((option) => option.id === trimmed)
  const [custom, setCustom] = useState<boolean>(() => trimmed.length > 0 && !known)

  useEffect(() => {
    if (options.some((option) => option.id === value.trim())) setCustom(false)
  }, [value, options])

  const fallbackOption = options.find((option) => option.id === fallbackId) ?? options[0]
  const selectValue = custom ? '__custom__' : known ? trimmed : fallbackOption?.id ?? ''
  const fallbackLabel = fallbackOption ? modelLabel(options, fallbackOption.id) : fallbackId

  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
        {tag ? <span className="optional-tag">{tag}</span> : null}
      </label>
      <select
        id={id}
        className="input select"
        value={selectValue}
        onChange={(e) => {
          const next = e.target.value
          if (next === '__custom__') {
            setCustom(true)
            if (known) onChange('')
          } else {
            setCustom(false)
            onChange(next)
          }
        }}
      >
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
        <option value="__custom__">Kustom… (ketik ID model)</option>
      </select>
      {custom ? (
        <input
          className="input mono-input"
          value={value}
          placeholder={fallbackOption?.id ?? fallbackId}
          onChange={(e) => onChange(e.target.value)}
          spellCheck={false}
          aria-label={`ID model kustom untuk ${label}`}
        />
      ) : null}
      {hint ? (
        <span className="field-hint">
          {hint}
          {!custom && trimmed.length === 0 ? ` Bawaan: ${fallbackLabel}.` : ''}
        </span>
      ) : null}
    </div>
  )
}

export default function SettingsPage(props: SettingsPageProps): ReactElement {
  const { settings, status, providerStatus, onChange, onToast, version } = props
  const uidBase = useId()
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null)
  const testRequestRef = useRef<string | null>(null)

  const activeStatus = providerStatus?.[settings.provider] ?? null
  const llmConfigured = Boolean(activeStatus?.ready)
  const effectiveDemo = settings.demoMode || !llmConfigured
  const deepgramConfigured = settings.deepgramApiKey.trim().length > 0
  const platform = window.podium.platform

  // Clear any previous test result when the provider, keys, or models change.
  useEffect(() => {
    setTestResult(null)
  }, [
    settings.provider,
    settings.geminiApiKey,
    settings.openaiApiKey,
    settings.openaiBaseUrl,
    settings.geminiModel,
    settings.geminiVisionModel,
    settings.geminiCliModel,
    settings.openaiModel,
    settings.openaiVisionModel,
    settings.openaiCliModel,
    settings.opencodeModel
  ])

  useEffect(
    () => () => {
      if (testRequestRef.current) {
        try {
          window.podium.llm.abort(testRequestRef.current)
        } catch {
          /* ignore */
        }
      }
    },
    []
  )

  const testConnection = async (): Promise<void> => {
    if (testing) return
    if (!llmConfigured) {
      setTestResult({
        ok: false,
        message: activeStatus?.detail || 'Penyedia AI belum siap. Periksa pengaturan penyedia di bawah.'
      })
      return
    }
    setTesting(true)
    setTestResult(null)
    const requestId = `test-${uid()}`
    testRequestRef.current = requestId
    let testedVia: 'api' | 'cli' | 'none' = activeStatus?.via ?? 'none'
    try {
      // Persist first so the main process tests exactly what is in the form.
      await window.podium.settings.save({ ...settings })
      const latestStatus = await window.podium.llm.status({ ...settings }).catch(() => null)
      testedVia = latestStatus?.[settings.provider]?.via ?? testedVia
      await new Promise<void>((resolve, reject) => {
        let text = ''
        let settled = false
        let off: () => void = () => undefined
        const finish = (fn: () => void): void => {
          if (settled) return
          settled = true
          window.clearTimeout(timeout)
          off()
          testRequestRef.current = null
          fn()
        }
        off = window.podium.llm.onEvent((ev) => {
          if (ev.requestId !== requestId) return
          if (ev.type === 'delta' && ev.text) text += ev.text
          else if (ev.type === 'done') {
            finish(() => {
              if (text.trim()) resolve()
              else reject(new Error('Penyedia mengembalikan balasan kosong.'))
            })
          } else if (ev.type === 'error') {
            finish(() => reject(new Error(ev.message || 'Koneksi gagal.')))
          }
        })
        const timeout = window.setTimeout(() => {
          finish(() => {
            window.podium.llm.abort(requestId)
            reject(
              new Error(
                'Waktu habis setelah 60 detik. Periksa jaringan atau coba lagi — CLI kadang lebih lambat saat pertama dimuat.'
              )
            )
          })
        }, 60000)
        void window.podium.llm
          .stream({
            requestId,
            task: 'test',
            system: 'You are a connectivity check. Reply with the single word: OK',
            user: 'ping',
            temperature: 0,
            maxOutputTokens: 8
          })
          .then((res) => {
            if (!res.ok) {
              finish(() => reject(new Error(res.error || 'Tidak dapat memulai permintaan.')))
            }
          })
          .catch((err) => {
            finish(() => reject(err instanceof Error ? err : new Error(String(err))))
          })
      })
      const viaLabel =
        testedVia === 'api' ? 'kunci API' : testedVia === 'cli' ? 'CLI laptop' : 'penyedia'
      setTestResult({
        ok: true,
        message: `${providerLabel(settings)} membalas lewat ${viaLabel} — siap dipakai.`
      })
    } catch (err) {
      setTestResult({ ok: false, message: errorText(err) })
    } finally {
      setTesting(false)
    }
  }

  const resetHotkeys = (): void => {
    onChange({
      hotkeyToggleOverlay: DEFAULT_SETTINGS.hotkeyToggleOverlay,
      hotkeyAnswerNow: DEFAULT_SETTINGS.hotkeyAnswerNow,
      hotkeyScreenshot: DEFAULT_SETTINGS.hotkeyScreenshot
    })
    onToast('Pintasan keyboard direset ke bawaan.', 'info')
  }

  const hotkeyRows: Array<{
    label: string
    description: string
    value: string
    key: 'hotkeyToggleOverlay' | 'hotkeyAnswerNow' | 'hotkeyScreenshot'
  }> = [
    {
      label: 'Tampilkan / sembunyikan overlay',
      description: 'Berfungsi di mana saja, bahkan saat Podium ada di latar belakang.',
      value: settings.hotkeyToggleOverlay,
      key: 'hotkeyToggleOverlay'
    },
    {
      label: 'Jawab sekarang',
      description: 'Buat ulang jawaban untuk pertanyaan saat ini.',
      value: settings.hotkeyAnswerNow,
      key: 'hotkeyAnswerNow'
    },
    {
      label: 'Tangkap layar & selesaikan',
      description: 'Mengambil tangkapan layar dan mengirimkannya ke pemecah koding.',
      value: settings.hotkeyScreenshot,
      key: 'hotkeyScreenshot'
    }
  ]

  return (
    <div className="page settings-page">
      <div className="page-head">
        <div className="page-head-copy">
          <div className="eyebrow">Pengaturan</div>
          <h1 className="display">Sesuaikan dengan alur Anda.</h1>
          <p className="lede">
            Pilih cara jawaban dihasilkan, penyedia mana yang mentranskripsi ruangan, dan apa yang
            ditampilkan overlay. Perubahan tersimpan otomatis di perangkat ini.
          </p>
        </div>
        <div className="page-actions">
          <span className={cx('save-state', status === 'saving' && 'saving')}>
            {status === 'saving' ? (
              'Menyimpan…'
            ) : (
              <>
                <CheckIcon size={13} /> Tersimpan secara lokal
              </>
            )}
          </span>
        </div>
      </div>

      <div className="settings-layout">
        <div className="settings-main">
          {/* ---------------------------------------------------------- mode */}
          <section className="card">
            <div className="card-head">
              <div>
                <h2 className="card-title">Mode &amp; perilaku</h2>
                <p className="card-sub">
                  Mode demo memungkinkan Anda menjelajahi semua fitur tanpa akun, kunci, atau
                  panggilan jaringan.
                </p>
              </div>
              <span className={cx('mode-chip', effectiveDemo ? 'demo' : 'live')}>
                <span className="mode-chip-dot" />
                {effectiveDemo ? 'Mode demo aktif' : 'Mode langsung aktif'}
              </span>
            </div>

            <SwitchRow
              title="Mode demo"
              description="Putar pertanyaan skrip dengan jawaban streaming simulasi. Matikan setelah penyedia AI siap (kunci API atau CLI laptop) untuk menjawab dari audio nyata."
              checked={settings.demoMode}
              onChange={(demoMode) => onChange({ demoMode })}
            />

            {settings.demoMode && llmConfigured ? (
              <div className="mode-note">
                <SparklesIcon size={15} />
                <span>
                  {providerLabel(settings)} sudah siap. Mode demo masih aktif — matikan untuk memakai
                  jawaban nyata dari profil dan audio wawancara.
                </span>
              </div>
            ) : null}
            {!settings.demoMode && !llmConfigured ? (
              <div className="mode-note warn">
                <AlertIcon size={15} />
                <span>
                  {providerDisplayName(settings.provider)} belum siap, jadi sesi tetap berjalan dalam
                  Mode demo.{' '}
                  {activeStatus?.detail ?? 'Periksa pengaturan penyedia AI di bawah.'}
                </span>
              </div>
            ) : null}

            <SwitchRow
              title="Jawab otomatis pertanyaan yang terdeteksi"
              description="Saat transkripsi langsung mendengar sesuatu yang tampak seperti pertanyaan, jawab otomatis setelah jeda singkat. Matikan agar hanya menjawab lewat pintasan atau tombol overlay."
              checked={settings.autoAnswer}
              onChange={(autoAnswer) => onChange({ autoAnswer })}
            />

            <div className="form-grid two">
              <div className="field">
                <span className="field-label">Bahasa jawaban</span>
                <Segmented
                  options={[
                    { value: 'auto', label: 'Otomatis' },
                    { value: 'en', label: 'Inggris' },
                    { value: 'id', label: 'Indonesia' }
                  ]}
                  value={settings.answerLanguage}
                  onChange={(answerLanguage) => onChange({ answerLanguage })}
                  ariaLabel="Bahasa jawaban"
                />
                <span className="field-hint">
                  “Otomatis” mengikuti bahasa pertanyaan pewawancara.
                </span>
              </div>
              <div className="field">
                <label className="field-label" htmlFor={`${uidBase}-role`}>
                  Posisi target
                </label>
                <input
                  id={`${uidBase}-role`}
                  className="input"
                  value={settings.targetRole}
                  placeholder="mis. Senior Backend Engineer"
                  onChange={(e) => onChange({ targetRole: e.target.value })}
                />
                <span className="field-hint">
                  Menyesuaikan kosakata dan penekanan jawaban yang disarankan.
                </span>
              </div>
            </div>

            <div className="field">
              <label className="field-label" htmlFor={`${uidBase}-jd`}>
                Deskripsi pekerjaan <span className="optional-tag">opsional</span>
              </label>
              <textarea
                id={`${uidBase}-jd`}
                className="input textarea"
                rows={4}
                value={settings.jobDescription}
                placeholder="Tempel deskripsi pekerjaan atau persyaratan utama untuk mengarahkan jawaban sesuai yang diperhatikan pewawancara…"
                onChange={(e) => onChange({ jobDescription: e.target.value })}
              />
              <span className="field-hint">
                Disertakan sebagai konteks dalam prompt. Jaga tetap singkat — persyaratan yang
                relevan sudah cukup.
              </span>
            </div>
          </section>

          {/* ---------------------------------------------------- AI provider */}
          <section className="card">
            <div className="card-head">
              <div>
                <h2 className="card-title">Penyedia AI</h2>
                <p className="card-sub">
                  Menghasilkan jawaban lengkap, poin kilasan, solusi koding, dan ekstraksi resume.
                </p>
              </div>
              <span
                className={cx('status-dot-label', llmConfigured ? 'ok' : 'off')}
                title={activeStatus?.detail}
              >
                <span className={cx('src-dot', llmConfigured ? 'ok' : 'off')} />
                {providerStatusLabel(activeStatus)}
              </span>
            </div>

            <div className="field">
              <span className="field-label">Penyedia</span>
              <Segmented<AiProvider>
                options={[
                  { value: 'gemini', label: 'Google Gemini' },
                  { value: 'openai', label: 'GPT / OpenAI' },
                  { value: 'opencode', label: 'OpenCode' }
                ]}
                value={settings.provider}
                onChange={(provider) => onChange({ provider })}
                ariaLabel="Penyedia AI"
              />
            </div>

            <div className={cx('mode-note', !llmConfigured && 'warn')}>
              {llmConfigured ? <CheckIcon size={15} /> : <AlertIcon size={15} />}
              <span>{activeStatus?.detail ?? 'Memeriksa kesiapan penyedia AI di laptop ini…'}</span>
            </div>

            {settings.provider === 'gemini' ? (
              <>
                <div className="field">
                  <label className="field-label" htmlFor={`${uidBase}-gemini-key`}>
                    Kunci API Gemini <span className="optional-tag">opsional</span>
                  </label>
                  <SecretInput
                    id={`${uidBase}-gemini-key`}
                    value={settings.geminiApiKey}
                    onChange={(geminiApiKey) => onChange({ geminiApiKey })}
                    placeholder="AIza… (kosongkan untuk CLI laptop)"
                  />
                  <span className="field-hint">
                    Kosongkan untuk memakai langganan Google lewat CLI Antigravity (
                    <code className="inline-code">agy</code>) yang sudah login di laptop ini. Isi
                    hanya jika ingin memanggil API Gemini langsung.{' '}
                    <ExternalLink href="https://aistudio.google.com/apikey">
                      Buat kunci di AI Studio
                    </ExternalLink>
                  </span>
                </div>
                {settings.geminiApiKey.trim() ? (
                  <div className="form-grid two">
                    <ModelPicker
                      label="Model teks"
                      value={settings.geminiModel}
                      options={GEMINI_API_MODELS}
                      fallbackId={DEFAULT_SETTINGS.geminiModel}
                      onChange={(geminiModel) => onChange({ geminiModel })}
                      hint={
                        <>
                          Preset API Gemini. Pilih <strong>Kustom…</strong> untuk mengetik ID model
                          lain.
                        </>
                      }
                    />
                    <ModelPicker
                      label="Model visi"
                      tag="tangkapan layar"
                      value={settings.geminiVisionModel}
                      options={GEMINI_API_MODELS}
                      fallbackId={DEFAULT_SETTINGS.geminiVisionModel}
                      onChange={(geminiVisionModel) => onChange({ geminiVisionModel })}
                      hint="Dipakai saat Anda mengambil tangkapan layar koding."
                    />
                  </div>
                ) : (
                  <ModelPicker
                    label="Model Gemini via CLI laptop"
                    value={settings.geminiCliModel}
                    options={GEMINI_CLI_MODELS}
                    fallbackId={DEFAULT_SETTINGS.geminiCliModel}
                    onChange={(geminiCliModel) => onChange({ geminiCliModel })}
                    hint={
                      <>
                        Dipakai lewat CLI Antigravity (<code className="inline-code">agy</code>)
                        dengan login Google Anda — termasuk untuk tangkapan layar. Jika sesi login
                        habis, jalankan <code className="inline-code">agy</code> di terminal.
                      </>
                    }
                  />
                )}
              </>
            ) : settings.provider === 'openai' ? (
              <>
                <div className="field">
                  <label className="field-label" htmlFor={`${uidBase}-openai-key`}>
                    Kunci API GPT <span className="optional-tag">opsional</span>
                  </label>
                  <SecretInput
                    id={`${uidBase}-openai-key`}
                    value={settings.openaiApiKey}
                    onChange={(openaiApiKey) => onChange({ openaiApiKey })}
                    placeholder="sk-… (kosongkan untuk CLI laptop)"
                  />
                  <span className="field-hint">
                    Kosongkan untuk memakai langganan ChatGPT lewat CLI Codex (
                    <code className="inline-code">codex</code>) yang sudah login di laptop ini. Isi
                    hanya jika ingin memanggil API OpenAI atau endpoint kompatibel OpenAI
                    (OpenRouter, Groq, Together, Ollama, dan lainnya).
                  </span>
                </div>
                {settings.openaiApiKey.trim() ? (
                  <>
                    <div className="field">
                      <label className="field-label" htmlFor={`${uidBase}-openai-base`}>
                        Base URL
                      </label>
                      <input
                        id={`${uidBase}-openai-base`}
                        className="input mono-input"
                        value={settings.openaiBaseUrl}
                        placeholder="https://api.openai.com/v1"
                        onChange={(e) => onChange({ openaiBaseUrl: e.target.value })}
                        spellCheck={false}
                      />
                      <span className="field-hint">
                        Podium memanggil{' '}
                        <code className="inline-code">{'{base}'}/chat/completions</code> dengan
                        streaming aktif.
                      </span>
                    </div>
                    <div className="form-grid two">
                      <ModelPicker
                        label="Model teks"
                        value={settings.openaiModel}
                        options={GPT_API_MODELS}
                        fallbackId={DEFAULT_SETTINGS.openaiModel}
                        onChange={(openaiModel) => onChange({ openaiModel })}
                        hint={
                          <>
                            Preset API GPT. Pilih <strong>Kustom…</strong> untuk mengetik ID model
                            lain.
                          </>
                        }
                      />
                      <ModelPicker
                        label="Model visi"
                        tag="tangkapan layar"
                        value={settings.openaiVisionModel}
                        options={GPT_API_MODELS}
                        fallbackId={DEFAULT_SETTINGS.openaiVisionModel}
                        onChange={(openaiVisionModel) => onChange({ openaiVisionModel })}
                        hint="Dipakai saat Anda mengambil tangkapan layar koding."
                      />
                    </div>
                  </>
                ) : (
                  <ModelPicker
                    label="Model GPT via CLI laptop"
                    value={settings.openaiCliModel}
                    options={GPT_CLI_MODELS}
                    fallbackId={DEFAULT_SETTINGS.openaiCliModel}
                    onChange={(openaiCliModel) => onChange({ openaiCliModel })}
                    hint={
                      <>
                        Dipakai lewat CLI Codex (<code className="inline-code">codex</code>) dengan
                        login ChatGPT Anda — termasuk untuk tangkapan layar. Jika login kedaluwarsa,
                        jalankan <code className="inline-code">codex login</code> di terminal.
                      </>
                    }
                  />
                )}
              </>
            ) : (
              <ModelPicker
                label="Model OpenCode"
                value={settings.opencodeModel}
                options={OPENCODE_MODELS}
                fallbackId={DEFAULT_SETTINGS.opencodeModel}
                onChange={(opencodeModel) => onChange({ opencodeModel })}
                hint={
                  <>
                    Model gratis lewat CLI OpenCode (<code className="inline-code">opencode</code>)
                    di laptop ini — tanpa kunci API. <strong>DeepSeek V4.1 Flash</strong> cepat untuk
                    jawaban wawancara; <strong>Hy4 Flash</strong> cocok untuk tangkapan layar. Jika
                    satu model sedang sibuk, pilih model gratis lain.
                  </>
                }
              />
            )}

            <div className="test-row">
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() => void testConnection()}
                disabled={testing || !llmConfigured}
              >
                <SparklesIcon size={14} /> {testing ? 'Menguji…' : 'Uji koneksi'}
              </button>
              {testResult ? (
                <span className={cx('test-result', testResult.ok ? 'ok' : 'err')}>
                  {testResult.ok ? <CheckIcon size={13} /> : <AlertIcon size={13} />}
                  {testResult.message}
                </span>
              ) : (
                <span className="field-hint">
                  Mengirim prompt kecil untuk memverifikasi penyedia, model, dan koneksi (kunci API
                  atau CLI laptop).
                </span>
              )}
            </div>
          </section>

          {/* ---------------------------------------------------- speech to text */}
          <section className="card">
            <div className="card-head">
              <div>
                <h2 className="card-title">Speech-to-text</h2>
                <p className="card-sub">
                  Deepgram mengalirkan transkripsi langsung dari pewawancara dan, opsional,
                  mikrofon Anda sendiri.
                </p>
              </div>
              <span className={cx('status-dot-label', deepgramConfigured ? 'ok' : 'off')}>
                <span className={cx('src-dot', deepgramConfigured ? 'ok' : 'off')} />
                {deepgramConfigured ? 'Kunci tersimpan' : 'Belum ada kunci'}
              </span>
            </div>

            <div className="field">
              <label className="field-label" htmlFor={`${uidBase}-deepgram-key`}>
                Kunci API Deepgram
              </label>
              <SecretInput
                id={`${uidBase}-deepgram-key`}
                value={settings.deepgramApiKey}
                onChange={(deepgramApiKey) => onChange({ deepgramApiKey })}
                placeholder="Kunci API Deepgram"
              />
              <span className="field-hint">
                Buat kunci di konsol Deepgram (tersedia paket gratis dengan kredit awal).{' '}
                <ExternalLink href="https://console.deepgram.com/">Buka Deepgram</ExternalLink>
              </span>
            </div>

            <div className="form-grid two">
              <div className="field">
                <label className="field-label" htmlFor={`${uidBase}-stt-model`}>
                  Model
                </label>
                <input
                  id={`${uidBase}-stt-model`}
                  className="input mono-input"
                  value={settings.sttModel}
                  placeholder="nova-3"
                  onChange={(e) => onChange({ sttModel: e.target.value })}
                  spellCheck={false}
                />
                <span className="field-hint">
                  <code className="inline-code">nova-3</code> direkomendasikan untuk panggilan
                  bahasa Inggris dan multibahasa.
                </span>
              </div>
              <div className="field">
                <span className="field-label">Bahasa wawancara</span>
                <Segmented<SttLanguage>
                  options={[
                    { value: 'en', label: 'Inggris' },
                    { value: 'id', label: 'Indonesia' },
                    { value: 'multi', label: 'Multi' }
                  ]}
                  value={settings.sttLanguage}
                  onChange={(sttLanguage) => onChange({ sttLanguage })}
                  ariaLabel="Bahasa wawancara"
                />
                <span className="field-hint">
                  Saat ini: {STT_LANGUAGE_LABEL[settings.sttLanguage]}. Berlaku saat sesi
                  berikutnya dimulai.
                </span>
              </div>
            </div>
          </section>

          {/* ------------------------------------------------ overlay & privacy */}
          <section className="card">
            <div className="card-head">
              <div>
                <h2 className="card-title">Overlay &amp; privasi</h2>
                <p className="card-sub">
                  Overlay melayang di atas setiap aplikasi sehingga Anda bisa membaca poin saat
                  melihat jendela panggilan.
                </p>
              </div>
              <ShieldIcon size={18} className="muted-icon" />
            </div>

            <SwitchRow
              title="Sembunyikan Podium dari berbagi layar"
              description="Meminta sistem operasi mengecualikan overlay dan jendela utama dari berbagi layar dan rekaman. Berfungsi di platform yang didukung (Windows dan macOS); sebagian kompositor Linux mengabaikan permintaan ini."
              checked={settings.hideFromCapture}
              onChange={(hideFromCapture) => onChange({ hideFromCapture })}
            />

            <div className="opacity-row">
              <div className="opacity-copy">
                <div className="switch-title">Opasitas latar overlay</div>
                <div className="switch-desc">
                  Jaga overlay tetap terbaca di atas jendela yang ramai, atau lebih transparan agar
                  lebih banyak aplikasi panggilan Anda terlihat.
                </div>
              </div>
              <div className="opacity-control">
                <input
                  type="range"
                  min={60}
                  max={100}
                  step={1}
                  value={Math.round(settings.overlayOpacity * 100)}
                  onChange={(e) => onChange({ overlayOpacity: Number(e.target.value) / 100 })}
                  aria-label="Opasitas latar overlay"
                />
                <span className="opacity-value">{Math.round(settings.overlayOpacity * 100)}%</span>
              </div>
            </div>

            <div className="info-strip">
              <MonitorIcon size={16} />
              <span>
                Tangkapan layar mengirim satu tangkapan layar ke penyedia AI atau CLI laptop yang
                Anda pilih saat menekan “Tangkap” atau pintasannya. Tidak pernah disimpan sebagai
                berkas permanen.
              </span>
            </div>
          </section>

          {/* -------------------------------------------------------- shortcuts */}
          <section className="card">
            <div className="card-head">
              <div>
                <h2 className="card-title">Pintasan keyboard</h2>
                <p className="card-sub">
                  Pintasan global berfungsi bahkan saat aplikasi lain sedang fokus. Gunakan sintaks
                  accelerator Electron, mis.{' '}
                  <code className="inline-code">CommandOrControl+Shift+O</code>.
                </p>
              </div>
              <KeyboardIcon size={18} className="muted-icon" />
            </div>
            <div className="hotkey-list">
              {hotkeyRows.map((row) => (
                <div key={row.key} className="hotkey-row">
                  <div className="hotkey-copy">
                    <div className="switch-title">{row.label}</div>
                    <div className="switch-desc">{row.description}</div>
                  </div>
                  <div className="hotkey-control">
                    <kbd>{formatHotkey(row.value, platform)}</kbd>
                    <input
                      className="input mono-input hotkey-input"
                      value={row.value}
                      onChange={(e) => onChange({ [row.key]: e.target.value })}
                      placeholder="CommandOrControl+Shift+O"
                      spellCheck={false}
                      aria-label={`Pintasan ${row.label}`}
                    />
                  </div>
                </div>
              ))}
            </div>
            <button type="button" className="link-btn" onClick={resetHotkeys}>
              Reset pintasan ke bawaan
            </button>
          </section>

          {/* ------------------------------------------------------------ data */}
          <section className="card">
            <div className="card-head">
              <div>
                <h2 className="card-title">Data &amp; penyimpanan</h2>
                <p className="card-sub">Semuanya tetap di komputer ini.</p>
              </div>
            </div>
            <ul className="data-list">
              <li>
                <CheckIcon size={14} /> Pengaturan, profil karier, teks resume, dan riwayat sesi
                disimpan sebagai berkas JSON lokal dengan izin khusus pemilik.
              </li>
              <li>
                <CheckIcon size={14} /> Audio dialirkan ke Deepgram hanya selama sesi langsung
                berjalan; tidak ada yang direkam ke disk.
              </li>
              <li>
                <CheckIcon size={14} /> Pertanyaan, konteks profil, dan tangkapan layar hanya dikirim
                ke penyedia AI atau CLI laptop yang Anda pilih (Gemini API, OpenAI API, atau CLI
                lokal). Tidak ada akun Podium, telemetri, atau sinkronisasi cloud.
              </li>
            </ul>
          </section>
        </div>

        <aside className="settings-aside">
          <section className="card">
            <div className="eyebrow">Pengaturan saat ini</div>
            <div className="setup-list">
              <div className="setup-row">
                <SparklesIcon size={15} />
                <div>
                  <div className="setup-title">Jawaban</div>
                  <div className="setup-desc">
                    {effectiveDemo
                      ? settings.demoMode && llmConfigured
                        ? `Mode demo (${providerLabel(settings)} siap)`
                        : settings.demoMode
                          ? 'Mode demo — jawaban simulasi'
                          : `Mode demo — ${providerDisplayName(settings.provider)} belum siap`
                      : providerLabel(settings)}
                  </div>
                </div>
              </div>
              <div className="setup-row">
                <VolumeIcon size={15} />
                <div>
                  <div className="setup-title">Transkripsi</div>
                  <div className="setup-desc">
                    {deepgramConfigured
                      ? `Deepgram · ${settings.sttModel || 'nova-3'} · ${STT_LANGUAGE_LABEL[settings.sttLanguage]}`
                      : 'Tambahkan kunci Deepgram untuk mentranskripsi audio langsung'}
                  </div>
                </div>
              </div>
              <div className="setup-row">
                <MonitorIcon size={15} />
                <div>
                  <div className="setup-title">Overlay</div>
                  <div className="setup-desc">
                    {settings.hideFromCapture
                      ? 'Tersembunyi dari tangkapan layar'
                      : 'Terlihat di tangkapan layar'}{' '}
                    · opasitas {Math.round(settings.overlayOpacity * 100)}%
                  </div>
                </div>
              </div>
              <div className="setup-row">
                <ShieldIcon size={15} />
                <div>
                  <div className="setup-title">Privasi</div>
                  <div className="setup-desc">Lokal · tanpa akun</div>
                </div>
              </div>
            </div>
          </section>

          <section className="card">
            <div className="eyebrow">Menyiapkan penyedia AI</div>
            <ol className="key-steps">
              <li>
                <span className="key-step-num">1</span>
                <div>
                  <div className="setup-title">OpenCode (gratis, tanpa kunci)</div>
                  <div className="setup-desc">
                    Pilih OpenCode dan model gratis seperti DeepSeek V4.1 Flash atau Hy4 Flash.
                    Podium memakai CLI <code className="inline-code">opencode</code> di laptop ini.
                  </div>
                </div>
              </li>
              <li>
                <span className="key-step-num">2</span>
                <div>
                  <div className="setup-title">Gemini / GPT lewat langganan laptop</div>
                  <div className="setup-desc">
                    Pilih Google Gemini atau GPT / OpenAI lalu biarkan kunci API kosong agar Podium
                    memakai CLI <code className="inline-code">agy</code> atau{' '}
                    <code className="inline-code">codex</code> yang sudah login. Isi kunci API hanya
                    jika ingin memanggil API langsung.{' '}
                    <ExternalLink href="https://aistudio.google.com/apikey">AI Studio</ExternalLink>
                  </div>
                </div>
              </li>
              <li>
                <span className="key-step-num">3</span>
                <div>
                  <div className="setup-title">Deepgram &amp; uji koneksi</div>
                  <div className="setup-desc">
                    Tambahkan kunci Deepgram untuk transkripsi audio langsung (buat di{' '}
                    <ExternalLink href="https://console.deepgram.com/">Konsol Deepgram</ExternalLink>
                    ), tekan “Uji koneksi”, lalu matikan Mode demo di bagian atas halaman ini.
                  </div>
                </div>
              </li>
            </ol>
          </section>

          <section className="card about-card">
            <div className="about-brand">
              <span className="brand-mark">
                <LogoMark size={16} />
              </span>
              <div>
                <div className="setup-title">Podium</div>
                <div className="setup-desc">Versi {version}</div>
              </div>
            </div>
            <p className="rail-note">
              Copilot wawancara privat untuk latihan dan dukungan langsung. Gunakan dengan jujur dan
              patuhi aturan wawancara, pemberi kerja, atau panggilan yang Anda ikuti.
            </p>
          </section>
        </aside>
      </div>
    </div>
  )
}
