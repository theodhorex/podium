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

