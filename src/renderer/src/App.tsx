import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import type { CareerProfile, LlmProviderStatusMap, Settings } from '../../shared/types'
import { DEFAULT_SETTINGS } from '../../shared/types'
import { buildDefaultProfile } from '../../shared/defaultProfile'
import {
  AlertIcon,
  ArrowRightIcon,
  CheckIcon,
  EyeIcon,
  EyeOffIcon,
  HistoryIcon,
  LogoMark,
  SignalIcon,
  SlidersIcon,
  UserIcon
} from './lib/icons'
import type { Page, ShowToast, ToastMessage } from './lib/nav'
import { useLiveSession } from './lib/useLiveSession'
import { cx, errorText, providerLabel } from './lib/utils'
import HistoryPage from './pages/HistoryPage'
import LivePage from './pages/LivePage'
import ProfilePage from './pages/ProfilePage'
import SettingsPage from './pages/SettingsPage'

interface NavItem {
  id: Page
  label: string
  desc: string
  icon: ReactNode
}

const NAV_ITEMS: NavItem[] = [
  { id: 'live', label: 'Copilot langsung', desc: 'Jawaban real-time', icon: <SignalIcon size={17} /> },
  { id: 'profile', label: 'Profil karier', desc: 'Resume & cerita', icon: <UserIcon size={17} /> },
  { id: 'history', label: 'Riwayat', desc: 'Sesi tersimpan', icon: <HistoryIcon size={17} /> },
  { id: 'settings', label: 'Pengaturan', desc: 'AI, audio, overlay', icon: <SlidersIcon size={17} /> }
]

const PAGE_TITLES: Record<Page, string> = {
  live: 'Copilot langsung',
  profile: 'Profil karier',
  history: 'Riwayat',
  settings: 'Pengaturan'
}

export default function App(): ReactElement {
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
        showToast(`Gagal memuat data lokal: ${errorText(err)}`, 'error')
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
          showToast(`Gagal menyimpan pengaturan: ${errorText(err)}`, 'error')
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
          showToast(`Gagal menyimpan profil: ${errorText(err)}`, 'error')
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
      .catch((err) => showToast(`Overlay: ${errorText(err)}`, 'error'))
  }, [showToast])

  // ---- loading splash ------------------------------------------------------
  if (!settings || !profile) {
    return (
      <div className="boot">
        <span className="boot-mark">
          <LogoMark size={36} />
        </span>
        <div className="boot-name">Podium</div>
        <div className="boot-text">Membuka ruang kerja privat Anda…</div>
      </div>
    )
  }

  const platform = window.podium.platform
  const demoEffective = settings.demoMode || !llmReady
  const active = session.state.active

  return (
    <div className={cx('app', `platform-${platform}`)}>
      <header className="titlebar">
        <div className="titlebar-brand">
          <span className="brand-mark">
            <LogoMark size={16} />
          </span>
          <span className="brand-name">Podium</span>
          <span className="brand-sep" />
          <span className="titlebar-page">{PAGE_TITLES[page]}</span>
        </div>
        <div className="titlebar-actions">
          <span className={cx('mode-chip', demoEffective ? 'demo' : 'live')}>
            <span className="mode-chip-dot" />
            {demoEffective ? 'Mode demo' : providerLabel(settings)}
          </span>
          <button
            type="button"
            className="titlebar-btn"
            onClick={handleToggleOverlay}
            title="Tampilkan atau sembunyikan overlay mengambang"
          >
            {overlayOpen ? <EyeOffIcon size={15} /> : <EyeIcon size={15} />}
            {overlayOpen ? 'Sembunyikan overlay' : 'Tampilkan overlay'}
          </button>
        </div>
      </header>

      <div className="shell">
        <aside className="sidebar">
          <nav className="nav" aria-label="Navigasi utama">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={cx('nav-item', page === item.id && 'active')}
                onClick={() => setPage(item.id)}
                aria-current={page === item.id ? 'page' : undefined}
              >
                <span className="nav-icon">{item.icon}</span>
                <span className="nav-copy">
                  <span className="nav-label">{item.label}</span>
                  <span className="nav-desc">{item.desc}</span>
                </span>
                {item.id === 'live' && active ? (
                  <span className={cx('nav-live-dot', session.state.demo ? 'demo' : 'live')} />
                ) : null}
              </button>
            ))}
          </nav>

          <div className="sidebar-foot">
            <div className="sidebar-card">
              <div className="sidebar-card-head">
                <span className={cx('live-dot', active ? (session.state.demo ? 'demo' : 'live') : 'idle')} />
                <span>
                  {active ? (session.state.demo ? 'Sesi demo berjalan' : 'Sesi langsung berjalan') : demoEffective ? 'Mode demo' : 'Mode langsung'}
                </span>
              </div>
              <p>
                {demoEffective
                  ? llmReady
                    ? `Mode demo aktif, tetapi ${providerLabel(settings)} sudah siap. Matikan Mode demo di Pengaturan untuk beralih ke jawaban nyata.`
                    : 'Pertanyaan skrip dengan jawaban simulasi. Siapkan penyedia AI (OpenCode gratis, atau Gemini/GPT lewat CLI laptop/kunci API) di Pengaturan, lalu matikan Mode demo.'
                  : `Jawaban didasarkan pada profil Anda dan dihasilkan oleh ${providerLabel(settings)}.`}
              </p>
              <button
                type="button"
                className="link-btn"
                onClick={() => setPage('settings')}
              >
                {demoEffective ? (llmReady ? 'Buka pengaturan' : 'Siapkan mode langsung') : 'Pengaturan penyedia'}{' '}
                <ArrowRightIcon size={12} />
              </button>
            </div>
            <div className="sidebar-version">Podium {version} · lokal</div>
          </div>
        </aside>

        <main className="content" id="main-content">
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
              status={profileStatus}
              llmReady={llmReady}
              onChange={updateProfile}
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
        <div className={cx('toast', `toast-${toast.tone}`)} role="status" key={toast.id}>
          {toast.tone === 'error' ? (
            <AlertIcon size={15} />
          ) : toast.tone === 'success' ? (
            <CheckIcon size={15} />
          ) : null}
          <span>{toast.text}</span>
        </div>
      ) : null}
    </div>
  )
}
