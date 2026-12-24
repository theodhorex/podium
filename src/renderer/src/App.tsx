import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import type { CareerProfile, LlmProviderStatusMap, Settings, UiLanguage } from '../../shared/types'
import { DEFAULT_SETTINGS } from '../../shared/types'
import { buildDefaultProfile } from '../../shared/defaultProfile'
import { AlertIcon, CheckIcon, LogoMark, OverlayIcon } from './lib/icons'
import { I18nProvider, makeT } from './lib/i18n'
import type { Page, ShowToast, ToastMessage } from './lib/nav'
import { useLiveSession } from './lib/useLiveSession'
import { cx, errorText, providerLabel } from './lib/utils'
import HistoryPage from './pages/HistoryPage'
import LivePage from './pages/LivePage'
import ProfilePage from './pages/ProfilePage'
import SettingsPage from './pages/SettingsPage'

interface NavItem {
  id: Page
  index: string
  label: string
  short: string
  desc: string
}

const NAV_ITEMS: NavItem[] = [
  { id: 'live', index: '01', label: 'Copilot langsung', short: 'Copilot', desc: 'Jawaban real-time' },
  { id: 'profile', index: '02', label: 'Profil karier', short: 'Profil', desc: 'Resume & cerita' },
  { id: 'history', index: '03', label: 'Riwayat', short: 'Riwayat', desc: 'Sesi tersimpan' },
  { id: 'settings', index: '04', label: 'Pengaturan', short: 'Atur', desc: 'AI, audio, overlay' }
]

const PAGE_TITLES: Record<Page, string> = {
  live: 'Copilot langsung',
  profile: 'Profil karier',
  history: 'Riwayat',
  settings: 'Pengaturan'
}

function bootLanguage(): UiLanguage {
  try {
    return window.localStorage.getItem('podium.uiLanguage') === 'en' ? 'en' : 'id'
  } catch {
    return 'id'
  }
}

export default function App(): ReactElement {
  const [bootLang] = useState<UiLanguage>(bootLanguage)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [profile, setProfile] = useState<CareerProfile | null>(null)
  const [llmStatus, setLlmStatus] = useState<LlmProviderStatusMap | null>(null)
  const [page, setPage] = useState<Page>('live')
  const [overlayOpen, setOverlayOpen] = useState(false)
  const [version, setVersion] = useState('0.1.0')
  const [historyVersion, setHistoryVersion] = useState(0)
  const [settingsStatus, setSettingsStatus] = useState<'saved' | 'saving'>('saved')
  const [profileStatus, setProfileStatus] = useState<'saved' | 'saving'>('saved')
  const [toast, setToast] = useState<ToastMessage | null>(null)

  const toastTimerRef = useRef<number | null>(null)
  const savedSettingsJsonRef = useRef<string>('')
  const savedProfileJsonRef = useRef<string>('')

  const showToast = useCallback<ShowToast>((text, tone = 'info') => {
    setToast({ id: Date.now(), text, tone })
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(
      () => setToast(null),
      tone === 'error' ? 6000 : 3200
    )
  }, [])

  const lang: UiLanguage = settings?.uiLanguage ?? bootLang
  const langRef = useRef<UiLanguage>(lang)
  langRef.current = lang
  const t = useMemo(() => makeT(lang), [lang])

  useEffect(() => {
    document.documentElement.lang = lang
    document.title = lang === 'en' ? 'Podium — Interview copilot' : 'Podium — Copilot wawancara'
    try {
      window.localStorage.setItem('podium.uiLanguage', lang)
    } catch {
      /* best effort */
    }
  }, [lang])

  const llmReady = Boolean(settings && llmStatus?.[settings.provider]?.ready)

  // The live engine always runs in the main window; the overlay mirrors its snapshot.
  const session = useLiveSession({
    settings: settings ?? DEFAULT_SETTINGS,
    profile: profile ?? buildDefaultProfile(),
    llmReady,
    onSaved: () => setHistoryVersion((v) => v + 1)
  })

  // ---- initial load --------------------------------------------------------
  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const [loadedSettings, loadedProfile, open, appVersion, loadedStatus] = await Promise.all([
          window.podium.settings.get(),
          window.podium.profile.get(),
          window.podium.overlay.isOpen().catch(() => false),
          window.podium.app.version().catch(() => '0.1.0'),
          window.podium.llm.status().catch(() => null)
        ])
        if (!alive) return
        savedSettingsJsonRef.current = JSON.stringify(loadedSettings)
        savedProfileJsonRef.current = JSON.stringify(loadedProfile)
        setSettings(loadedSettings)
        setProfile(loadedProfile)
        setOverlayOpen(open)
        setVersion(appVersion)
        setLlmStatus(loadedStatus)
      } catch (err) {
        if (!alive) return
        const fallbackSettings = { ...DEFAULT_SETTINGS }
        const fallbackProfile = buildDefaultProfile()
        savedSettingsJsonRef.current = JSON.stringify(fallbackSettings)
        savedProfileJsonRef.current = JSON.stringify(fallbackProfile)
        setSettings(fallbackSettings)
        setProfile(fallbackProfile)
        showToast(
          makeT(fallbackSettings.uiLanguage)('Gagal memuat data lokal: {detail}', {
            detail: errorText(err)
          }),
          'error'
        )
      }
    })()
    const offVisibility = window.podium.overlay.onVisibility((open) => setOverlayOpen(open))
    return () => {
      alive = false
      offVisibility()
    }
  }, [showToast])

  // Refresh provider readiness when the API keys change. CLI availability is
  // detected in the main process without ever exposing secrets to the UI.
  const geminiKey = settings?.geminiApiKey ?? ''
  const openaiKey = settings?.openaiApiKey ?? ''
  const hasSettings = Boolean(settings)
  useEffect(() => {
    if (!hasSettings || !settings) return
    let alive = true
    void window.podium.llm
      .status({ ...settings, geminiApiKey: geminiKey, openaiApiKey: openaiKey })
      .then((next) => {
        if (alive) setLlmStatus(next)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasSettings, geminiKey, openaiKey])

  useEffect(
    () => () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    },
    []
  )

  // ---- debounced auto-save: settings --------------------------------------
  useEffect(() => {
    if (!settings) return
    const json = JSON.stringify(settings)
    if (json === savedSettingsJsonRef.current) return
    setSettingsStatus('saving')
    const snapshot = settings
    const timer = window.setTimeout(() => {
      void window.podium.settings
        .save(snapshot)
        .then(() => {
          savedSettingsJsonRef.current = json
          setSettingsStatus('saved')
        })
        .catch((err) => {
          setSettingsStatus('saved')
          showToast(
            makeT(snapshot.uiLanguage)('Gagal menyimpan pengaturan: {detail}', {
              detail: errorText(err)
            }),
            'error'
          )
        })
    }, 450)
    return () => window.clearTimeout(timer)
  }, [settings, showToast])

  // ---- debounced auto-save: profile ---------------------------------------
  useEffect(() => {
    if (!profile) return
    const json = JSON.stringify(profile)
    if (json === savedProfileJsonRef.current) return
    setProfileStatus('saving')
    const snapshot = profile
    const timer = window.setTimeout(() => {
      void window.podium.profile
        .save(snapshot)
        .then(() => {
          savedProfileJsonRef.current = json
          setProfileStatus('saved')
        })
        .catch((err) => {
          setProfileStatus('saved')
          showToast(
            makeT(langRef.current)('Gagal menyimpan profil: {detail}', {
              detail: errorText(err)
            }),
            'error'
          )
        })
    }, 600)
    return () => window.clearTimeout(timer)
  }, [profile, showToast])

  // ---- handlers ------------------------------------------------------------
  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => (prev ? { ...prev, ...patch } : prev))
  }, [])

  const updateProfile = useCallback((next: CareerProfile) => {
    setProfile({ ...next, updatedAt: Date.now() })
  }, [])

  const handleStart = useCallback(() => {
    session.start()
    if (!overlayOpen) {
      void window.podium.overlay
        .open()
        .then(() => setOverlayOpen(true))
        .catch(() => undefined)
    }
  }, [session, overlayOpen])

  const handleToggleOverlay = useCallback(() => {
    void window.podium.overlay
      .toggle()
      .then((open) => setOverlayOpen(open))
      .catch((err) =>
        showToast(
          makeT(langRef.current)('Overlay: {detail}', { detail: errorText(err) }),
          'error'
        )
      )
  }, [showToast])

  // ---- loading splash ------------------------------------------------------
  if (!settings || !profile) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-1 bg-ink-900 text-paper">
        <span className="grid h-12 w-12 place-items-center rounded-[10px] bg-accent text-accent-ink">
          <LogoMark size={28} />
        </span>
        <div className="display-title mt-4 text-[36px] leading-none">Podium</div>
        <div className="mt-1 text-xs text-muted">
          {makeT(lang)('Membuka ruang kerja privat Anda…')}
        </div>
      </div>
    )
  }

  const platform = window.podium.platform
  const demoEffective = settings.demoMode || !llmReady
  const active = session.state.active
  const statusLabel = active
    ? session.state.demo
      ? t('Demo aktif')
      : t('Live aktif')
    : demoEffective
      ? t('Demo')
      : t('Langsung')
  const statusDetail = active
    ? session.state.demo
      ? t('Sesi demo berjalan')
      : t('Sesi langsung berjalan')
    : demoEffective
      ? llmReady
        ? t(
            'Mode demo aktif, tetapi {provider} sudah siap. Matikan Mode demo di Pengaturan untuk beralih ke jawaban nyata.',
            { provider: providerLabel(settings, lang) }
          )
        : t(
            'Pertanyaan skrip dengan jawaban simulasi. Siapkan penyedia AI (OpenCode gratis, atau Gemini/GPT lewat CLI laptop/kunci API) di Pengaturan, lalu matikan Mode demo.'
          )
      : t('Jawaban didasarkan pada profil Anda dan dihasilkan oleh {provider}.', {
          provider: providerLabel(settings, lang)
        })

  return (
    <I18nProvider lang={settings.uiLanguage}>
      <div className={cx('flex h-screen flex-col overflow-hidden text-paper', `platform-${platform}`)}>
        <header
          className={cx(
            'drag relative z-20 flex h-11 flex-none items-center justify-between gap-3 border-b border-line bg-ink-950 select-none',
            platform === 'darwin' ? 'pr-4 pl-[86px]' : 'pr-[150px] pl-4'
          )}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-6 w-6 flex-none place-items-center rounded-[6px] bg-accent text-accent-ink">
              <LogoMark size={15} />
            </span>
            <span className="display-title text-[20px] leading-none text-paper">Podium</span>
            <span className="mx-1.5 h-3.5 w-px flex-none bg-line-strong" />
            <span className="truncate font-mono text-[9.5px] font-medium tracking-[0.12em] text-muted uppercase">
              {t(PAGE_TITLES[page])}
            </span>
          </div>
          <div className="no-drag flex min-w-0 items-center gap-2">
            <span
              className={cx(
                'inline-flex h-6.5 max-w-[230px] items-center gap-1.5 truncate rounded-[6px] border px-2.5 font-mono text-[9.5px] font-medium tracking-[0.06em] uppercase',
                demoEffective
                  ? 'border-line-strong bg-white/[0.03] text-paper-2'
                  : 'border-accent/30 bg-accent/10 text-accent-strong'
              )}
            >
              <span
                className={cx(
                  'h-1.5 w-1.5 flex-none rounded-full',
                  demoEffective ? 'bg-steel' : 'animate-pulse-dot bg-accent'
                )}
              />
              <span className="truncate">
                {demoEffective ? t('Mode demo') : providerLabel(settings, lang)}
              </span>
            </span>
            <button
              type="button"
              className="no-drag inline-flex h-7 items-center gap-1.5 rounded-[7px] border border-line bg-white/[0.025] px-2.5 text-[11.5px] font-medium whitespace-nowrap text-paper-2 transition hover:border-line-strong hover:bg-ink-750 hover:text-paper"
              onClick={handleToggleOverlay}
              title={t('Tampilkan atau sembunyikan overlay mengambang')}
            >
              <OverlayIcon size={14} />
              {overlayOpen ? t('Sembunyikan overlay') : t('Tampilkan overlay')}
            </button>
          </div>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-[96px_minmax(0,1fr)]">
          <aside className="flex min-h-0 flex-col justify-between gap-4 overflow-x-hidden overflow-y-auto border-r border-line bg-ink-850/50 px-2.5 pt-4 pb-3.5">
            <nav className="flex flex-col gap-1.5" aria-label={t('Navigasi utama')}>
              {NAV_ITEMS.map((item) => {
                const isActive = page === item.id
                const showDot = item.id === 'live' && active
                const label = t(item.label)
                const desc = t(item.desc)
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={cx(
                      'group relative flex w-full flex-col items-start gap-1 rounded-[10px] border border-transparent px-2.5 py-2.5 text-left transition',
                      isActive
                        ? 'border-accent bg-accent text-accent-ink'
                        : 'text-muted hover:border-line hover:bg-white/[0.035] hover:text-paper'
                    )}
                    onClick={() => setPage(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    aria-label={`${label} — ${desc}`}
                    title={`${label} — ${desc}`}
                  >
                    <span className="flex w-full items-center justify-between">
                      <span
                        className={cx(
                          'font-mono text-[9px] leading-none tracking-[0.1em]',
                          isActive ? 'text-accent-ink/55' : 'text-faint'
                        )}
                      >
                        {item.index}
                      </span>
                      {showDot ? (
                        <span
                          className={cx(
                            'h-1.5 w-1.5 rounded-full',
                            isActive
                              ? 'bg-accent-ink'
                              : session.state.demo
                                ? 'bg-steel'
                                : 'animate-pulse-dot bg-accent'
                          )}
                        />
                      ) : null}
                    </span>
                    <span className="font-sans text-[12.5px] leading-none font-semibold tracking-[-0.01em]">
                      {t(item.short)}
                    </span>
                  </button>
                )
              })}
            </nav>

            <div className="flex flex-col items-stretch gap-2.5">
              <button
                type="button"
                onClick={() => setPage('settings')}
                title={statusDetail}
                aria-label={statusDetail}
                className="flex w-full flex-col items-start gap-1.5 rounded-[10px] border border-line bg-white/[0.02] px-2.5 py-2.5 text-left transition hover:border-line-strong hover:bg-white/[0.05]"
              >
                <span
                  className={cx(
                    'h-1.5 w-1.5 rounded-full',
                    active
                      ? session.state.demo
                        ? 'bg-steel'
                        : 'animate-pulse-dot bg-accent'
                      : demoEffective
                        ? 'bg-steel'
                        : 'bg-ok'
                  )}
                />
                <span className="font-mono text-[9px] leading-tight font-medium tracking-[0.06em] text-paper-2 uppercase">
                  {statusLabel}
                </span>
              </button>
              <div className="px-0.5 font-mono text-[8.5px] tracking-wide text-faint">
                Podium {version}
              </div>
            </div>
          </aside>

          <main className="min-h-0 min-w-0 overflow-hidden" id="main-content">
            {page === 'live' ? (
              <LivePage
                session={session}
                settings={settings}
                profile={profile}
                llmReady={llmReady}
                overlayOpen={overlayOpen}
                onStart={handleStart}
                onToggleOverlay={handleToggleOverlay}
                onNavigate={setPage}
                onToast={showToast}
              />
            ) : null}
            {page === 'profile' ? (
              <ProfilePage
                profile={profile}
                settings={settings}
                status={profileStatus}
                llmReady={llmReady}
                onChange={updateProfile}
                onChangeSettings={updateSettings}
                onToast={showToast}
                onNavigate={setPage}
              />
            ) : null}
            {page === 'history' ? (
              <HistoryPage
                historyVersion={historyVersion}
                onToast={showToast}
                onNavigate={setPage}
              />
            ) : null}
            {page === 'settings' ? (
              <SettingsPage
                settings={settings}
                status={settingsStatus}
                providerStatus={llmStatus}
                onChange={updateSettings}
                onToast={showToast}
                version={version}
              />
            ) : null}
          </main>
        </div>

        {toast ? (
          <div
            className={cx(
              'fixed right-6 bottom-6 z-50 flex max-w-[420px] animate-toast-in items-start gap-2.5 rounded-[12px] border px-4 py-3 text-[12.5px] leading-relaxed shadow-2xl backdrop-blur-xl',
              toast.tone === 'error'
                ? 'border-danger/35 bg-[#2a1511]/95 text-[#ffc9bf]'
                : toast.tone === 'success'
                  ? 'border-ok/30 bg-[#182015]/95 text-[#cfe6c8]'
                  : 'border-line-strong bg-ink-750/95 text-paper-2'
            )}
            role="status"
            key={toast.id}
          >
            {toast.tone === 'error' ? (
              <AlertIcon size={15} className="mt-0.5" />
            ) : toast.tone === 'success' ? (
              <CheckIcon size={15} className="mt-0.5" />
            ) : null}
            <span>{toast.text}</span>
          </div>
        ) : null}
      </div>
    </I18nProvider>
  )
}
