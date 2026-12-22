import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactElement } from 'react'
import type { AnswerRecord, SessionRecord, SessionSummary } from '../../../shared/types'
import { GlanceCues } from '../components/GlanceCues'
import { RichText } from '../components/RichText'
import {
  ArrowRightIcon,
  CheckIcon,
  CopyIcon,
  FileTextIcon,
  HistoryIcon,
  PlayIcon,
  SearchIcon,
  TrashIcon
} from '../lib/icons'
import type { Page, ShowToast } from '../lib/nav'
import {
  copyText,
  cx,
  errorText,
  formatClock,
  formatDateTime,
  formatDuration,
  truncate
} from '../lib/utils'

interface HistoryPageProps {
  historyVersion: number
  onToast: ShowToast
  onNavigate: (page: Page) => void
}

const SOURCE_LABEL: Record<AnswerRecord['source'], string> = {
  auto: 'Otomatis',
  manual: 'Jawab sekarang',
  screen: 'Tangkapan layar',
  typed: 'Diketik'
}

function speakerLabel(speaker: string): string {
  if (speaker === 'interviewer') return 'Pewawancara'
  if (speaker === 'candidate') return 'Anda'
  return 'Catatan'
}

function buildTranscriptText(detail: SessionRecord): string {
  const lines: string[] = []
  lines.push(`Sesi Podium — ${detail.title}`)
  lines.push(
    `${formatDateTime(detail.startedAt)} · ${formatDuration((detail.endedAt - detail.startedAt) / 1000)} · ${detail.role} · ${detail.providerLabel}`
  )
  lines.push('')
  if (detail.qa.length > 0) {
    lines.push('PERTANYAAN & JAWABAN')
    detail.qa.forEach((qa, index) => {
      lines.push('')
      lines.push(`${index + 1}. ${qa.question}`)
      if (qa.answer.trim()) lines.push(qa.answer.trim())
      if (qa.glance.trim()) {
        lines.push('Poin kilasan:')
        lines.push(
          qa.glance
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean)
            .map((l) => `  - ${l.replace(/^[-*•]\s*/, '').replace(/^\d+[.)]\s*/, '')}`)
            .join('\n')
        )
      }
    })
    lines.push('')
  }
  if (detail.transcript.length > 0) {
    lines.push('TRANSKRIP')
    detail.transcript.forEach((entry) => {
      const offset = Math.max(0, Math.floor((entry.ts - detail.startedAt) / 1000))
      lines.push(`[${formatClock(offset)}] ${speakerLabel(entry.speaker)}: ${entry.text}`)
    })
  }
  return lines.join('\n').trim()
}

