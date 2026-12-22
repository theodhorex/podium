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

