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
import type {
  AiProvider,
  LlmProviderStatusMap,
  Settings,
  SttLanguage,
  UiLanguage
} from '../../../shared/types'
import { DEFAULT_SETTINGS } from '../../../shared/types'
import {
  Button,
  CardHead,
  Chip,
  Eyebrow,
  OptionalTag,
  PageHeader,
  SaveState,
  Segmented,
  Stat,
  StatStrip,
  SwitchRow,
  cardClass,
  inputClass,
  linkButtonClass,
  monoInputClass
} from '../components/ui'
import { AlertIcon, ArrowRightIcon, CheckIcon, EyeIcon, EyeOffIcon, LogoMark } from '../lib/icons'
import { useI18n } from '../lib/i18n'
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

const labelClass = 'font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase'
const hintClass = 'text-[11.5px] leading-relaxed text-faint'
const sectionClass = cx(cardClass, 'flex flex-col gap-4 p-5 xl:p-6')
const fieldClass = 'flex min-w-0 flex-col gap-1.5'

function InlineCode({ children }: { children: ReactNode }): ReactElement {
  return (
    <code className="rounded-[4px] border border-line bg-white/[0.05] px-1.5 py-0.5 font-mono text-[0.86em] text-accent-strong">
      {children}
    </code>
  )
}

function ExternalLink({
  href,
  children
}: {
  href: string
  children: ReactNode
}): ReactElement {
  return (
    <a className={linkButtonClass} href={href} target="_blank" rel="noreferrer noopener">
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
  const t = useI18n().t
  const [show, setShow] = useState(false)
  return (
    <div className="flex items-center gap-2">
      <input
        id={id}
        className={cx(monoInputClass, 'min-w-0 flex-1')}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
      />
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? t('Sembunyikan kunci') : t('Tampilkan kunci')}
      >
        {show ? <EyeOffIcon size={14} /> : <EyeIcon size={14} />}{' '}
        {show ? t('Sembunyikan') : t('Tampilkan')}
      </Button>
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
  const t = useI18n().t
  const id = useId()
  const trimmed = value.trim()
  const known = options.some((option) => option.id === trimmed)
  const [custom, setCustom] = useState<boolean>(() => trimmed.length > 0 && !known)

  useEffect(() => {
    if (options.some((option) => option.id === value.trim())) setCustom(false)
  }, [value, options])

  const fallbackOption = options.find((option) => option.id === fallbackId) ?? options[0]
  const selectValue = custom ? '__custom__' : known ? trimmed : fallbackOption?.id ?? ''
  const fallbackLabel = t(
    fallbackOption ? modelLabel(options, fallbackOption.id) : fallbackId
  )

  return (
    <div className={fieldClass}>
      <label className={labelClass} htmlFor={id}>
        {label}
        {tag ? <OptionalTag>{tag}</OptionalTag> : null}
      </label>
      <select
        id={id}
        className={cx(inputClass, 'cursor-pointer [&>option]:bg-ink-850 [&>option]:text-paper')}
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
            {t(option.label)}
          </option>
        ))}
        <option value="__custom__">{t('Kustom… (ketik ID model)')}</option>
      </select>
      {custom ? (
        <input
          className={monoInputClass}
          value={value}
          placeholder={fallbackOption?.id ?? fallbackId}
          onChange={(e) => onChange(e.target.value)}
          spellCheck={false}
          aria-label={t('ID model kustom untuk {label}', { label })}
        />
      ) : null}
      {hint ? (
        <span className={hintClass}>
          {hint}
          {!custom && trimmed.length === 0 ? ` ${t('Bawaan: {model}.', { model: fallbackLabel })}` : ''}
        </span>
      ) : null}
    </div>
  )
}

export default function SettingsPage(props: SettingsPageProps): ReactElement {
  const { settings, status, providerStatus, onChange, onToast, version } = props
  const { lang, t } = useI18n()
  const uidBase = useId()
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null)
  const testRequestRef = useRef<string | null>(null)

  const activeStatus = providerStatus?.[settings.provider] ?? null
  const llmConfigured = Boolean(activeStatus?.ready)
  const effectiveDemo = settings.demoMode || !llmConfigured
  const deepgramConfigured = settings.deepgramApiKey.trim().length > 0
  const platform = window.podium.platform

  // Clear any previous test result when the provider, keys, models, or UI language change.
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
    settings.opencodeModel,
    settings.uiLanguage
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
        message: activeStatus?.detail
          ? t(activeStatus.detail)
          : t('Penyedia AI belum siap. Periksa pengaturan penyedia di bawah.')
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
              else reject(new Error(t('Penyedia mengembalikan balasan kosong.')))
            })
          } else if (ev.type === 'error') {
            finish(() => reject(new Error((ev.message && t(ev.message)) || t('Koneksi gagal.'))))
          }
        })
        const timeout = window.setTimeout(() => {
          finish(() => {
            window.podium.llm.abort(requestId)
            reject(
              new Error(
                t(
                  'Waktu habis setelah 60 detik. Periksa jaringan atau coba lagi — CLI kadang lebih lambat saat pertama dimuat.'
                )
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
              finish(() =>
                reject(new Error((res.error && t(res.error)) || t('Tidak dapat memulai permintaan.')))
              )
            }
          })
          .catch((err) => {
            finish(() => reject(err instanceof Error ? err : new Error(String(err))))
          })
      })
      const viaLabel =
        testedVia === 'api' ? t('kunci API') : testedVia === 'cli' ? t('CLI laptop') : t('penyedia')
      setTestResult({
        ok: true,
        message: t('{provider} membalas lewat {via} — siap dipakai.', {
          provider: providerLabel(settings, lang),
          via: viaLabel
        })
      })
    } catch (err) {
      setTestResult({ ok: false, message: t(errorText(err)) })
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
    onToast(t('Pintasan keyboard direset ke bawaan.'), 'info')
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

  const answerSummary = effectiveDemo
    ? settings.demoMode && llmConfigured
      ? t('Mode demo ({provider} siap)', { provider: providerLabel(settings, lang) })
      : settings.demoMode
        ? t('Mode demo — jawaban simulasi')
        : t('Mode demo — {provider} belum siap', {
            provider: providerDisplayName(settings.provider)
          })
    : providerLabel(settings, lang)

  const overlayVisibility = settings.hideFromCapture
    ? t('Tersembunyi dari tangkapan layar')
    : t('Terlihat di tangkapan layar')

  return (
    <div className="flex h-full animate-page-in flex-col gap-5 overflow-y-auto px-7 pt-6 pb-8 xl:px-8">
      <PageHeader
        eyebrow={t('Pengaturan')}
        title={
          <>
            {t('Sesuaikan dengan')} <em>{t('alur Anda')}</em>.
          </>
        }
        lede={t(
          'Pilih cara jawaban dihasilkan, penyedia mana yang mentranskripsi ruangan, dan apa yang ditampilkan overlay. Perubahan tersimpan otomatis di perangkat ini.'
        )}
        actions={<SaveState status={status} />}
      />

      <StatStrip>
        <Stat
          index="01"
          label={t('Penyedia AI')}
          value={llmConfigured ? t('Siap') : t('Belum siap')}
          meta={
            <>
              {providerLabel(settings, lang)} · {t(providerStatusLabel(activeStatus))}
            </>
          }
        />
        <Stat
          index="02"
          label={t('Transkripsi')}
          value={deepgramConfigured ? t('Siap') : t('Belum siap')}
          meta={
            deepgramConfigured
              ? `Deepgram · ${settings.sttModel || 'nova-3'} · ${t(
                  STT_LANGUAGE_LABEL[settings.sttLanguage]
                )}`
              : t('Tambahkan kunci Deepgram')
          }
        />
        <Stat
          index="03"
          label={t('Overlay')}
          value={`${Math.round(settings.overlayOpacity * 100)}%`}
          meta={overlayVisibility}
        />
      </StatStrip>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(280px,320px)]">
        <div className="flex min-w-0 flex-col gap-5">
          {/* ---------------------------------------------------------- mode */}
          <section className={sectionClass}>
            <CardHead
              title={t('Mode & perilaku')}
              sub={t(
                'Mode demo memungkinkan Anda menjelajahi semua fitur tanpa akun, kunci, atau panggilan jaringan.'
              )}
              action={
                <Chip tone={effectiveDemo ? 'steel' : 'accent'}>
                  <span
                    className={cx(
                      'h-1.5 w-1.5 rounded-[1px]',
                      effectiveDemo ? 'bg-steel' : 'animate-pulse-dot bg-accent'
                    )}
                  />
                  {effectiveDemo ? t('Mode demo aktif') : t('Mode langsung aktif')}
                </Chip>
              }
            />

            <SwitchRow
              title={t('Mode demo')}
              description={t(
                'Putar pertanyaan skrip dengan jawaban streaming simulasi. Matikan setelah penyedia AI siap (kunci API atau CLI laptop) untuk menjawab dari audio nyata.'
              )}
              checked={settings.demoMode}
              onChange={(demoMode) => onChange({ demoMode })}
            />

            {settings.demoMode && llmConfigured ? (
              <div className="rounded-[12px] border border-steel/25 bg-steel/10 px-3.5 py-3 text-xs leading-relaxed text-[#ccd4dd]">
                {t(
                  '{provider} sudah siap. Mode demo masih aktif — matikan untuk memakai jawaban nyata dari profil dan audio wawancara.',
                  { provider: providerLabel(settings, lang) }
                )}
              </div>
            ) : null}
            {!settings.demoMode && !llmConfigured ? (
              <div className="flex items-start gap-2.5 rounded-[12px] border border-warn/25 bg-warn/10 px-3.5 py-3 text-xs leading-relaxed text-[#f2d7a3]">
                <AlertIcon size={15} className="mt-0.5 flex-none" />
                <span>
                  {t(
                    '{provider} belum siap, jadi sesi tetap berjalan dalam Mode demo.',
                    { provider: providerDisplayName(settings.provider) }
                  )}{' '}
                  {activeStatus?.detail
                    ? t(activeStatus.detail)
                    : t('Periksa pengaturan penyedia AI di bawah.')}
                </span>
              </div>
            ) : null}

            <SwitchRow
              title={t('Jawab otomatis pertanyaan yang terdeteksi')}
              description={t(
                'Saat transkripsi langsung mendengar sesuatu yang tampak seperti pertanyaan, jawab otomatis setelah jeda singkat. Matikan agar hanya menjawab lewat pintasan atau tombol overlay.'
              )}
              checked={settings.autoAnswer}
              onChange={(autoAnswer) => onChange({ autoAnswer })}
            />

            <div className="grid gap-4 md:grid-cols-2">
              <div className={fieldClass}>
                <span className={labelClass}>{t('Bahasa antarmuka')}</span>
                <div>
                  <Segmented<UiLanguage>
                    options={[
                      { value: 'id', label: t('Indonesia') },
                      { value: 'en', label: t('English') }
                    ]}
                    value={settings.uiLanguage}
                    onChange={(uiLanguage) => onChange({ uiLanguage })}
                    ariaLabel={t('Bahasa antarmuka')}
                  />
                </div>
                <span className={hintClass}>
                  {t('Bahasa untuk menu, label, dan pesan Podium. Perubahan langsung berlaku.')}
                </span>
              </div>
              <div className={fieldClass}>
                <span className={labelClass}>{t('Bahasa jawaban')}</span>
                <div>
                  <Segmented
                    options={[
                      { value: 'auto', label: t('Otomatis') },
                      { value: 'en', label: t('Inggris') },
                      { value: 'id', label: t('Indonesia') }
                    ]}
                    value={settings.answerLanguage}
                    onChange={(answerLanguage) => onChange({ answerLanguage })}
                    ariaLabel={t('Bahasa jawaban')}
                  />
                </div>
                <span className={hintClass}>
                  {t('“Otomatis” mengikuti bahasa pertanyaan pewawancara.')}
                </span>
              </div>
            </div>

            <div className={fieldClass}>
              <label className={labelClass} htmlFor={`${uidBase}-role`}>
                {t('Posisi target')}
              </label>
              <input
                id={`${uidBase}-role`}
                className={inputClass}
                value={settings.targetRole}
                placeholder={t('mis. Senior Backend Engineer')}
                onChange={(e) => onChange({ targetRole: e.target.value })}
              />
              <span className={hintClass}>
                {t('Menyesuaikan kosakata dan penekanan jawaban yang disarankan.')}
              </span>
            </div>

            <div className={fieldClass}>
              <label className={labelClass} htmlFor={`${uidBase}-jd`}>
                {t('Deskripsi pekerjaan')} <OptionalTag />
              </label>
              <textarea
                id={`${uidBase}-jd`}
                className={cx(inputClass, 'resize-y leading-relaxed')}
                rows={4}
                value={settings.jobDescription}
                placeholder={t(
                  'Tempel deskripsi pekerjaan atau persyaratan utama untuk mengarahkan jawaban sesuai yang diperhatikan pewawancara…'
                )}
                onChange={(e) => onChange({ jobDescription: e.target.value })}
              />
              <span className={hintClass}>
                {t(
                  'Disertakan sebagai konteks dalam prompt. Jaga tetap singkat — persyaratan yang relevan sudah cukup.'
                )}
              </span>
            </div>
          </section>

          {/* ---------------------------------------------------- AI provider */}
          <section className={sectionClass}>
            <CardHead
              title={t('Penyedia AI')}
              sub={t(
                'Menghasilkan jawaban lengkap, poin kilasan, solusi koding, dan ekstraksi resume.'
              )}
              action={
                <span
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted"
                  title={activeStatus?.detail ? t(activeStatus.detail) : undefined}
                >
                  <span
                    className={cx(
                      'h-2 w-2 rounded-[1px]',
                      llmConfigured ? 'bg-ok' : 'bg-faint'
                    )}
                  />
                  {t(providerStatusLabel(activeStatus))}
                </span>
              }
            />

            <div className={fieldClass}>
              <span className={labelClass}>{t('Penyedia')}</span>
              <div>
                <Segmented<AiProvider>
                  options={[
                    { value: 'gemini', label: 'Google Gemini' },
                    { value: 'openai', label: 'GPT / OpenAI' },
                    { value: 'opencode', label: 'OpenCode' }
                  ]}
                  value={settings.provider}
                  onChange={(provider) => onChange({ provider })}
                  ariaLabel={t('Penyedia AI')}
                />
              </div>
            </div>

            <div
              className={cx(
                'flex items-start gap-2.5 rounded-[12px] border px-3.5 py-3 text-xs leading-relaxed',
                llmConfigured
                  ? 'border-ok/25 bg-ok/[0.07] text-[#cfe6c8]'
                  : 'border-warn/25 bg-warn/10 text-[#f2d7a3]'
              )}
            >
              {llmConfigured ? (
                <CheckIcon size={15} className="mt-0.5 flex-none" />
              ) : (
                <AlertIcon size={15} className="mt-0.5 flex-none" />
              )}
              <span>
                {activeStatus?.detail
                  ? t(activeStatus.detail)
                  : t('Memeriksa kesiapan penyedia AI di laptop ini…')}
              </span>
            </div>

            {settings.provider === 'gemini' ? (
              <>
                <div className={fieldClass}>
                  <label className={labelClass} htmlFor={`${uidBase}-gemini-key`}>
                    {t('Kunci API Gemini')} <OptionalTag />
                  </label>
                  <SecretInput
                    id={`${uidBase}-gemini-key`}
                    value={settings.geminiApiKey}
                    onChange={(geminiApiKey) => onChange({ geminiApiKey })}
                    placeholder={t('AIza… (kosongkan untuk CLI laptop)')}
                  />
                  <span className={hintClass}>
                    {t('Kosongkan untuk memakai langganan Google lewat CLI Antigravity')} (
                    <InlineCode>agy</InlineCode>){' '}
                    {t(
                      'yang sudah login di laptop ini. Isi hanya jika ingin memanggil API Gemini langsung.'
                    )}{' '}
                    <ExternalLink href="https://aistudio.google.com/apikey">
                      {t('Buat kunci di AI Studio')}
                    </ExternalLink>
                  </span>
                </div>
                {settings.geminiApiKey.trim() ? (
                  <div className="grid gap-4 md:grid-cols-2">
                    <ModelPicker
                      label={t('Model teks')}
                      value={settings.geminiModel}
                      options={GEMINI_API_MODELS}
                      fallbackId={DEFAULT_SETTINGS.geminiModel}
                      onChange={(geminiModel) => onChange({ geminiModel })}
                      hint={t(
                        'Preset API Gemini. Pilih Kustom… untuk mengetik ID model lain.'
                      )}
                    />
                    <ModelPicker
                      label={t('Model visi')}
                      tag={t('tangkapan layar')}
                      value={settings.geminiVisionModel}
                      options={GEMINI_API_MODELS}
                      fallbackId={DEFAULT_SETTINGS.geminiVisionModel}
                      onChange={(geminiVisionModel) => onChange({ geminiVisionModel })}
                      hint={t('Dipakai saat Anda mengambil tangkapan layar koding.')}
                    />
                  </div>
                ) : (
                  <ModelPicker
                    label={t('Model Gemini via CLI laptop')}
                    value={settings.geminiCliModel}
                    options={GEMINI_CLI_MODELS}
                    fallbackId={DEFAULT_SETTINGS.geminiCliModel}
                    onChange={(geminiCliModel) => onChange({ geminiCliModel })}
                    hint={
                      <>
                        {t('Dipakai lewat CLI Antigravity')} (<InlineCode>agy</InlineCode>){' '}
                        {t(
                          'dengan login Google Anda — termasuk untuk tangkapan layar. Jika sesi login habis, jalankan'
                        )}{' '}
                        <InlineCode>agy</InlineCode> {t('di terminal.')}
                      </>
                    }
                  />
                )}
              </>
            ) : settings.provider === 'openai' ? (
              <>
                <div className={fieldClass}>
                  <label className={labelClass} htmlFor={`${uidBase}-openai-key`}>
                    {t('Kunci API GPT')} <OptionalTag />
                  </label>
                  <SecretInput
                    id={`${uidBase}-openai-key`}
                    value={settings.openaiApiKey}
                    onChange={(openaiApiKey) => onChange({ openaiApiKey })}
                    placeholder={t('sk-… (kosongkan untuk CLI laptop)')}
                  />
                  <span className={hintClass}>
                    {t('Kosongkan untuk memakai langganan ChatGPT lewat CLI Codex')} (
                    <InlineCode>codex</InlineCode>){' '}
                    {t(
                      'yang sudah login di laptop ini. Isi hanya jika ingin memanggil API OpenAI atau endpoint kompatibel OpenAI (OpenRouter, Groq, Together, Ollama, dan lainnya).'
                    )}
                  </span>
                </div>
                {settings.openaiApiKey.trim() ? (
                  <>
                    <div className={fieldClass}>
                      <label className={labelClass} htmlFor={`${uidBase}-openai-base`}>
                        Base URL
                      </label>
                      <input
                        id={`${uidBase}-openai-base`}
                        className={monoInputClass}
                        value={settings.openaiBaseUrl}
                        placeholder="https://api.openai.com/v1"
                        onChange={(e) => onChange({ openaiBaseUrl: e.target.value })}
                        spellCheck={false}
                      />
                      <span className={hintClass}>
                        {t('Podium memanggil')}{' '}
                        <InlineCode>{'{base}'}/chat/completions</InlineCode>{' '}
                        {t('dengan streaming aktif.')}
                      </span>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <ModelPicker
                        label={t('Model teks')}
                        value={settings.openaiModel}
                        options={GPT_API_MODELS}
                        fallbackId={DEFAULT_SETTINGS.openaiModel}
                        onChange={(openaiModel) => onChange({ openaiModel })}
                        hint={t(
                          'Preset API GPT. Pilih Kustom… untuk mengetik ID model lain.'
                        )}
                      />
                      <ModelPicker
                        label={t('Model visi')}
                        tag={t('tangkapan layar')}
                        value={settings.openaiVisionModel}
                        options={GPT_API_MODELS}
                        fallbackId={DEFAULT_SETTINGS.openaiVisionModel}
                        onChange={(openaiVisionModel) => onChange({ openaiVisionModel })}
                        hint={t('Dipakai saat Anda mengambil tangkapan layar koding.')}
                      />
                    </div>
                  </>
                ) : (
                  <ModelPicker
                    label={t('Model GPT via CLI laptop')}
                    value={settings.openaiCliModel}
                    options={GPT_CLI_MODELS}
                    fallbackId={DEFAULT_SETTINGS.openaiCliModel}
                    onChange={(openaiCliModel) => onChange({ openaiCliModel })}
                    hint={
                      <>
                        {t('Dipakai lewat CLI Codex')} (<InlineCode>codex</InlineCode>){' '}
                        {t(
                          'dengan login ChatGPT Anda — termasuk untuk tangkapan layar. Jika login kedaluwarsa, jalankan'
                        )}{' '}
                        <InlineCode>codex login</InlineCode> {t('di terminal.')}
                      </>
                    }
                  />
                )}
              </>
            ) : (
              <ModelPicker
                label={t('Model OpenCode')}
                value={settings.opencodeModel}
                options={OPENCODE_MODELS}
                fallbackId={DEFAULT_SETTINGS.opencodeModel}
                onChange={(opencodeModel) => onChange({ opencodeModel })}
                hint={
                  <>
                    {t('Model gratis lewat CLI OpenCode')} (<InlineCode>opencode</InlineCode>){' '}
                    {t('di laptop ini — tanpa kunci API.')} <strong>DeepSeek V4.1 Flash</strong>{' '}
                    {t('cepat untuk jawaban wawancara;')} <strong>Hy4 Flash</strong>{' '}
                    {t(
                      'cocok untuk tangkapan layar. Jika satu model sedang sibuk, pilih model gratis lain.'
                    )}
                  </>
                }
              />
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="soft"
                size="sm"
                onClick={() => void testConnection()}
                disabled={testing || !llmConfigured}
              >
                {testing ? t('Menguji…') : t('Uji koneksi')}
              </Button>
              {testResult ? (
                <span
                  className={cx(
                    'inline-flex items-start gap-1.5 text-[11.5px] leading-relaxed',
                    testResult.ok ? 'text-[#cfe6c8]' : 'text-[#ffc9bf]'
                  )}
                >
                  {testResult.ok ? (
                    <CheckIcon size={13} className="mt-0.5 flex-none" />
                  ) : (
                    <AlertIcon size={13} className="mt-0.5 flex-none" />
                  )}
                  {testResult.message}
                </span>
              ) : (
                <span className={cx(hintClass, 'min-w-[220px] flex-1')}>
                  {t(
                    'Mengirim prompt kecil untuk memverifikasi penyedia, model, dan koneksi (kunci API atau CLI laptop).'
                  )}
                </span>
              )}
            </div>
          </section>

          {/* ---------------------------------------------------- speech to text */}
          <section className={sectionClass}>
            <CardHead
              title={t('Speech-to-text')}
              sub={t(
                'Deepgram mengalirkan transkripsi langsung dari pewawancara dan, opsional, mikrofon Anda sendiri.'
              )}
              action={
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted">
                  <span
                    className={cx(
                      'h-2 w-2 rounded-[1px]',
                      deepgramConfigured ? 'bg-ok' : 'bg-faint'
                    )}
                  />
                  {deepgramConfigured ? t('Kunci tersimpan') : t('Belum ada kunci')}
                </span>
              }
            />

            <div className={fieldClass}>
              <label className={labelClass} htmlFor={`${uidBase}-deepgram-key`}>
                {t('Kunci API Deepgram')}
              </label>
              <SecretInput
                id={`${uidBase}-deepgram-key`}
                value={settings.deepgramApiKey}
                onChange={(deepgramApiKey) => onChange({ deepgramApiKey })}
                placeholder={t('Kunci API Deepgram')}
              />
              <span className={hintClass}>
                {t('Buat kunci di konsol Deepgram (tersedia paket gratis dengan kredit awal).')}{' '}
                <ExternalLink href="https://console.deepgram.com/">{t('Buka Deepgram')}</ExternalLink>
              </span>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className={fieldClass}>
                <label className={labelClass} htmlFor={`${uidBase}-stt-model`}>
                  {t('Model')}
                </label>
                <input
                  id={`${uidBase}-stt-model`}
                  className={monoInputClass}
                  value={settings.sttModel}
                  placeholder="nova-3"
                  onChange={(e) => onChange({ sttModel: e.target.value })}
                  spellCheck={false}
                />
                <span className={hintClass}>
                  <InlineCode>nova-3</InlineCode>{' '}
                  {t('direkomendasikan untuk panggilan bahasa Inggris dan multibahasa.')}
                </span>
              </div>
              <div className={fieldClass}>
                <span className={labelClass}>{t('Bahasa wawancara')}</span>
                <div>
                  <Segmented<SttLanguage>
                    options={[
                      { value: 'en', label: t('Inggris') },
                      { value: 'id', label: t('Indonesia') },
                      { value: 'multi', label: t('Multi') }
                    ]}
                    value={settings.sttLanguage}
                    onChange={(sttLanguage) => onChange({ sttLanguage })}
                    ariaLabel={t('Bahasa wawancara')}
                  />
                </div>
                <span className={hintClass}>
                  {t('Saat ini: {language}. Berlaku saat sesi berikutnya dimulai.', {
                    language: t(STT_LANGUAGE_LABEL[settings.sttLanguage])
                  })}
                </span>
              </div>
            </div>
          </section>

          {/* ------------------------------------------------ overlay & privacy */}
          <section className={sectionClass}>
            <CardHead
              title={t('Overlay & privasi')}
              sub={t(
                'Overlay melayang di atas setiap aplikasi sehingga Anda bisa membaca poin saat melihat jendela panggilan.'
              )}
            />

            <SwitchRow
              title={t('Sembunyikan Podium dari berbagi layar')}
              description={t(
                'Meminta sistem operasi mengecualikan overlay dan jendela utama dari berbagi layar dan rekaman. Berfungsi di platform yang didukung (Windows dan macOS); sebagian kompositor Linux mengabaikan permintaan ini.'
              )}
              checked={settings.hideFromCapture}
              onChange={(hideFromCapture) => onChange({ hideFromCapture })}
            />

            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
              <div className="min-w-0 max-w-[520px]">
                <div className="text-[13px] font-semibold text-paper">
                  {t('Opasitas latar overlay')}
                </div>
                <div className="mt-1 text-xs leading-relaxed text-muted">
                  {t(
                    'Jaga overlay tetap terbaca di atas jendela yang ramai, atau lebih transparan agar lebih banyak aplikasi panggilan Anda terlihat.'
                  )}
                </div>
              </div>
              <div className="flex w-[200px] items-center gap-3">
                <input
                  type="range"
                  className="h-1.5 flex-1 cursor-pointer accent-accent"
                  min={60}
                  max={100}
                  step={1}
                  value={Math.round(settings.overlayOpacity * 100)}
                  onChange={(e) => onChange({ overlayOpacity: Number(e.target.value) / 100 })}
                  aria-label={t('Opasitas latar overlay')}
                />
                <span className="w-10 text-right font-mono text-xs tabular-nums text-paper-2">
                  {Math.round(settings.overlayOpacity * 100)}%
                </span>
              </div>
            </div>

            <div className="rounded-[12px] border border-line bg-white/[0.025] px-3.5 py-3 text-[11.5px] leading-relaxed text-muted">
              {t(
                'Tangkapan layar mengirim satu tangkapan layar ke penyedia AI atau CLI laptop yang Anda pilih saat menekan “Tangkap” atau pintasannya. Tidak pernah disimpan sebagai berkas permanen.'
              )}
            </div>
          </section>

          {/* -------------------------------------------------------- shortcuts */}
          <section className={sectionClass}>
            <CardHead
              title={t('Pintasan keyboard')}
              sub={
                <>
                  {t(
                    'Pintasan global berfungsi bahkan saat aplikasi lain sedang fokus. Gunakan sintaks accelerator Electron, mis.'
                  )}{' '}
                  <InlineCode>CommandOrControl+Shift+O</InlineCode>.
                </>
              }
            />
            <div className="flex flex-col gap-3">
              {hotkeyRows.map((row) => {
                const rowLabel = t(row.label)
                return (
                  <div
                    key={row.key}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-[13px] border border-line bg-ink-900/45 p-4"
                  >
                    <div className="min-w-0 max-w-[340px] flex-1">
                      <div className="text-[13px] font-semibold text-paper">{rowLabel}</div>
                      <div className="mt-1 text-xs leading-relaxed text-muted">
                        {t(row.description)}
                      </div>
                    </div>
                    <div className="flex w-full flex-col gap-2 sm:w-[220px]">
                      <kbd className="inline-flex h-7 w-fit items-center rounded-[6px] border border-line bg-ink-950/70 px-2.5 font-mono text-[10.5px] text-paper-2">
                        {formatHotkey(row.value, platform)}
                      </kbd>
                      <input
                        className={cx(monoInputClass, 'h-8 py-1 text-[11px]')}
                        value={row.value}
                        onChange={(e) => onChange({ [row.key]: e.target.value })}
                        placeholder="CommandOrControl+Shift+O"
                        spellCheck={false}
                        aria-label={t('Pintasan {label}', { label: rowLabel })}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
            <button type="button" className={cx(linkButtonClass, 'w-fit')} onClick={resetHotkeys}>
              {t('Reset pintasan ke bawaan')}
            </button>
          </section>

          {/* ------------------------------------------------------------ data */}
          <section className={sectionClass}>
            <CardHead
              title={t('Data & penyimpanan')}
              sub={t('Semuanya tetap di komputer ini.')}
            />
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              <li className="flex items-start gap-2.5 text-xs leading-relaxed text-muted">
                <CheckIcon size={14} className="mt-0.5 flex-none text-ok" />
                <span>
                  {t(
                    'Pengaturan, profil karier, teks resume, dan riwayat sesi disimpan sebagai berkas JSON lokal dengan izin khusus pemilik.'
                  )}
                </span>
              </li>
              <li className="flex items-start gap-2.5 text-xs leading-relaxed text-muted">
                <CheckIcon size={14} className="mt-0.5 flex-none text-ok" />
                <span>
                  {t(
                    'Audio dialirkan ke Deepgram hanya selama sesi langsung berjalan; tidak ada yang direkam ke disk.'
                  )}
                </span>
              </li>
              <li className="flex items-start gap-2.5 text-xs leading-relaxed text-muted">
                <CheckIcon size={14} className="mt-0.5 flex-none text-ok" />
                <span>
                  {t(
                    'Pertanyaan, konteks profil, dan tangkapan layar hanya dikirim ke penyedia AI atau CLI laptop yang Anda pilih (Gemini API, OpenAI API, atau CLI lokal). Tidak ada akun Podium, telemetri, atau sinkronisasi cloud.'
                  )}
                </span>
              </li>
            </ul>
          </section>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-1">
          <section className={cx(cardClass, 'p-5')}>
            <Eyebrow>{t('Pengaturan saat ini')}</Eyebrow>
            <div className="mt-4 flex flex-col gap-3.5">
              <div className="border-b border-line pb-3.5">
                <div className="font-mono text-[9.5px] tracking-[0.08em] text-faint uppercase">
                  {t('Jawaban')}
                </div>
                <div className="mt-1 text-[11.5px] leading-relaxed text-muted">
                  {answerSummary}
                </div>
              </div>
              <div className="border-b border-line pb-3.5">
                <div className="font-mono text-[9.5px] tracking-[0.08em] text-faint uppercase">
                  {t('Transkripsi')}
                </div>
                <div className="mt-1 text-[11.5px] leading-relaxed text-muted">
                  {deepgramConfigured
                    ? `Deepgram · ${settings.sttModel || 'nova-3'} · ${t(
                        STT_LANGUAGE_LABEL[settings.sttLanguage]
                      )}`
                    : t('Tambahkan kunci Deepgram untuk mentranskripsi audio langsung')}
                </div>
              </div>
              <div className="border-b border-line pb-3.5">
                <div className="font-mono text-[9.5px] tracking-[0.08em] text-faint uppercase">
                  {t('Overlay')}
                </div>
                <div className="mt-1 text-[11.5px] leading-relaxed text-muted">
                  {t('{visibility} · opasitas {opacity}%', {
                    visibility: overlayVisibility,
                    opacity: Math.round(settings.overlayOpacity * 100)
                  })}
                </div>
              </div>
              <div>
                <div className="font-mono text-[9.5px] tracking-[0.08em] text-faint uppercase">
                  {t('Privasi')}
                </div>
                <div className="mt-1 text-[11.5px] leading-relaxed text-muted">
                  {t('Lokal · tanpa akun')}
                </div>
              </div>
            </div>
          </section>

          <section className={cx(cardClass, 'p-5')}>
            <Eyebrow>{t('Menyiapkan penyedia AI')}</Eyebrow>
            <ol className="m-0 mt-4 flex list-none flex-col gap-4 p-0">
              <li className="flex items-start gap-3">
                <span className="grid h-6 w-6 flex-none place-items-center rounded-[6px] border border-accent/25 bg-accent/10 font-mono text-[10px] text-accent-strong">
                  1
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-paper">
                    {t('OpenCode (gratis, tanpa kunci)')}
                  </div>
                  <div className="mt-1 text-[11.5px] leading-relaxed text-muted">
                    {t(
                      'Pilih OpenCode dan model gratis seperti DeepSeek V4.1 Flash atau Hy4 Flash. Podium memakai CLI'
                    )}{' '}
                    <InlineCode>opencode</InlineCode> {t('di laptop ini.')}
                  </div>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="grid h-6 w-6 flex-none place-items-center rounded-[6px] border border-accent/25 bg-accent/10 font-mono text-[10px] text-accent-strong">
                  2
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-paper">
                    {t('Gemini / GPT lewat langganan laptop')}
                  </div>
                  <div className="mt-1 text-[11.5px] leading-relaxed text-muted">
                    {t(
                      'Pilih Google Gemini atau GPT / OpenAI lalu biarkan kunci API kosong agar Podium memakai CLI'
                    )}{' '}
                    <InlineCode>agy</InlineCode> {t('atau')} <InlineCode>codex</InlineCode>{' '}
                    {t(
                      'yang sudah login. Isi kunci API hanya jika ingin memanggil API langsung.'
                    )}{' '}
                    <ExternalLink href="https://aistudio.google.com/apikey">
                      {t('AI Studio')}
                    </ExternalLink>
                  </div>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="grid h-6 w-6 flex-none place-items-center rounded-[6px] border border-accent/25 bg-accent/10 font-mono text-[10px] text-accent-strong">
                  3
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-paper">
                    {t('Deepgram & uji koneksi')}
                  </div>
                  <div className="mt-1 text-[11.5px] leading-relaxed text-muted">
                    {t(
                      'Tambahkan kunci Deepgram untuk transkripsi audio langsung (buat di'
                    )}{' '}
                    <ExternalLink href="https://console.deepgram.com/">
                      {t('Konsol Deepgram')}
                    </ExternalLink>
                    ), {t('tekan “Uji koneksi”, lalu matikan Mode demo di bagian atas halaman ini.')}
                  </div>
                </div>
              </li>
            </ol>
          </section>

          <section className={cx(cardClass, 'p-5')}>
            <div className="flex items-center gap-2.5">
              <span className="grid h-8 w-8 flex-none place-items-center rounded-[8px] bg-accent text-accent-ink">
                <LogoMark size={16} />
              </span>
              <div>
                <div className="display-title text-[17px] text-paper">Podium</div>
                <div className="text-[11px] text-muted">{t('Versi {version}', { version })}</div>
              </div>
            </div>
            <p className="mt-3 text-[11.5px] leading-relaxed text-faint">
              {t(
                'Copilot wawancara privat untuk latihan dan dukungan langsung. Gunakan dengan jujur dan patuhi aturan wawancara, pemberi kerja, atau panggilan yang Anda ikuti.'
              )}
            </p>
          </section>
        </aside>
      </div>
    </div>
  )
}
