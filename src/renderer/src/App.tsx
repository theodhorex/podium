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

