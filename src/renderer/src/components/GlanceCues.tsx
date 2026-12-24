import type { ReactElement } from 'react'
import { useT } from '../lib/i18n'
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
  emptyLabel
}: GlanceCuesProps): ReactElement {
  const t = useT()
  const cues = parseGlanceLines(text)
  if (cues.length === 0) {
    if (streaming) {
      return (
        <div className="flex flex-col gap-2.5" aria-busy="true">
          <div className="h-12 animate-shimmer rounded-[12px] border border-line bg-[linear-gradient(110deg,rgba(241,236,224,0.025)_30%,rgba(241,236,224,0.08)_50%,rgba(241,236,224,0.025)_70%)] bg-[length:200%_100%]" />
          <div className="h-12 w-2/3 animate-shimmer rounded-[12px] border border-line bg-[linear-gradient(110deg,rgba(241,236,224,0.025)_30%,rgba(241,236,224,0.08)_50%,rgba(241,236,224,0.025)_70%)] bg-[length:200%_100%]" />
          <div className="h-12 animate-shimmer rounded-[12px] border border-line bg-[linear-gradient(110deg,rgba(241,236,224,0.025)_30%,rgba(241,236,224,0.08)_50%,rgba(241,236,224,0.025)_70%)] bg-[length:200%_100%]" />
        </div>
      )
    }
    return <div className="text-xs leading-relaxed text-faint">{emptyLabel ?? t('Belum ada poin kilasan.')}</div>
  }
  return (
    <ol className="m-0 flex list-none flex-col gap-2 p-0">
      {cues.map((cue, index) => (
        <li
          key={`${index}-${cue}`}
          className={
            size === 'lg'
              ? 'flex items-start gap-3 rounded-[12px] border border-line bg-white/[0.035] px-4 py-3'
              : 'flex items-start gap-3 rounded-[12px] border border-line bg-white/[0.025] px-3.5 py-2.5'
          }
        >
          <span className="mt-px inline-grid h-6 min-w-7 shrink-0 place-items-center rounded-[5px] border border-accent/20 bg-accent/10 px-1.5 font-mono text-[10px] font-medium text-accent-strong">
            {String(index + 1).padStart(2, '0')}
          </span>
          <span
            className={
              size === 'lg'
                ? 'text-[14px] leading-relaxed text-paper'
                : 'text-[13px] leading-relaxed text-paper-2'
            }
          >
            {cue}
          </span>
        </li>
      ))}
      {streaming ? (
        <li aria-hidden="true" className="ml-1 h-4 w-1.5 animate-caret-blink rounded-[1px] bg-accent" />
      ) : null}
    </ol>
  )
}
