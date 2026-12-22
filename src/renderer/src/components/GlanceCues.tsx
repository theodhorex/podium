import type { ReactElement } from 'react'
import { parseGlanceLines } from '../lib/utils'

interface GlanceCuesProps {
  text: string
  streaming?: boolean
  size?: 'md' | 'lg'
  emptyLabel?: string
}

export function GlanceCues({
  text,
  streaming = false,
  size = 'md',
  emptyLabel = 'Belum ada poin kilasan.'
}: GlanceCuesProps): ReactElement {
  const cues = parseGlanceLines(text)
  if (cues.length === 0) {
    if (streaming) {
      return (
        <div className={`glance glance-${size}`} aria-busy="true">
          <div className="glance-skeleton" />
          <div className="glance-skeleton short" />
          <div className="glance-skeleton" />
        </div>
      )
    }
    return <div className="empty-inline">{emptyLabel}</div>
  }
  return (
    <ol className={`glance glance-${size}`}>
      {cues.map((cue, index) => (
        <li key={`${index}-${cue}`} className="glance-item">
          <span className="glance-num">{String(index + 1).padStart(2, '0')}</span>
          <span className="glance-text">{cue}</span>
        </li>
      ))}
      {streaming ? <li className="glance-caret" aria-hidden="true" /> : null}
    </ol>
  )
}
