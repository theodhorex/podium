import type { ButtonHTMLAttributes, ReactElement, ReactNode } from 'react'
import { CheckIcon } from '../lib/icons'
import { useT } from '../lib/i18n'
import { cx } from '../lib/utils'

export const cardClass = 'rounded-[18px] border border-line bg-ink-800/70 shadow-card'

export const inputClass = 'input-base'
export const monoInputClass = 'input-base font-mono text-[12.5px]'

export const linkButtonClass =
  'inline-flex items-center gap-1 text-xs font-semibold text-accent transition hover:text-accent-strong disabled:opacity-50'

export function Eyebrow({
  children,
  className
}: {
  children: ReactNode
  className?: string
}): ReactElement {
  return (
    <span
      className={cx(
        'font-mono text-[10px] font-medium tracking-[0.16em] text-faint uppercase',
        className
      )}
    >
      {children}
    </span>
  )
}

type ButtonVariant = 'primary' | 'soft' | 'ghost' | 'danger'
type ButtonSize = 'sm' | 'md' | 'lg'

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-ink hover:bg-accent-strong active:translate-y-px',
  soft: 'border border-line bg-white/[0.035] text-paper-2 hover:border-line-strong hover:bg-ink-700 hover:text-paper',
  ghost:
    'border border-line bg-transparent text-paper-2 hover:border-line-strong hover:bg-white/[0.04] hover:text-paper',
  danger:
    'border border-danger/35 bg-danger/10 text-[#ffc9bf] hover:border-danger/55 hover:bg-danger/20'
}

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 gap-1.5 rounded-[9px] px-3 text-[11.5px]',
  md: 'h-9.5 gap-1.5 rounded-[10px] px-4 text-xs',
  lg: 'h-11 gap-2 rounded-[11px] px-5 text-[13px]'
}

export function Button({
  variant = 'soft',
  size = 'md',
  type = 'button',
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: ButtonSize
}): ReactElement {
  return (
    <button
      type={type}
      className={cx(
        'inline-flex shrink-0 items-center justify-center whitespace-nowrap font-semibold transition disabled:pointer-events-none disabled:opacity-45',
        BUTTON_SIZES[size],
        BUTTON_VARIANTS[variant],
        className
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

export function IconButton({
  size = 'md',
  type = 'button',
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { size?: 'sm' | 'md' }): ReactElement {
  return (
    <button
      type={type}
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-[9px] border border-line bg-white/[0.03] text-paper-2 transition hover:border-line-strong hover:bg-ink-700 hover:text-paper disabled:pointer-events-none disabled:opacity-40',
        size === 'sm' ? 'h-8 w-8' : 'h-9.5 w-9.5',
        className
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

type ChipTone = 'neutral' | 'accent' | 'steel' | 'ok' | 'warn'

const CHIP_TONES: Record<ChipTone, string> = {
  neutral: 'border-line bg-white/[0.04] text-paper-2',
  accent: 'border-accent/30 bg-accent/10 text-accent-strong',
  steel: 'border-steel/30 bg-steel/10 text-[#ccd4dd]',
  ok: 'border-ok/30 bg-ok/10 text-[#cfe6c8]',
  warn: 'border-warn/30 bg-warn/10 text-[#f2d7a3]'
}

export function Chip({
  tone = 'neutral',
  className,
  children
}: {
  tone?: ChipTone
  className?: string
  children: ReactNode
}): ReactElement {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-[5px] border px-2 py-0.5 font-mono text-[10px] leading-4 tracking-[0.03em]',
        CHIP_TONES[tone],
        className
      )}
    >
      {children}
    </span>
  )
}

export function CardHead({
  title,
  sub,
  action,
  className
}: {
  title: ReactNode
  sub?: ReactNode
  action?: ReactNode
  className?: string
}): ReactElement {
  return (
    <div className={cx('flex flex-wrap items-start justify-between gap-3', className)}>
      <div className="min-w-0">
        <h2 className="display-title text-[24px] text-paper">{title}</h2>
        {sub ? <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-muted">{sub}</p> : null}
      </div>
      {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
    </div>
  )
}

export function PageHeader({
  eyebrow,
  title,
  lede,
  actions
}: {
  eyebrow: ReactNode
  title: ReactNode
  lede?: ReactNode
  actions?: ReactNode
}): ReactElement {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0 max-w-[800px]">
        <span className="flex items-center gap-2.5">
          <span className="h-px w-6 flex-none bg-accent" />
          <Eyebrow className="text-muted">{eyebrow}</Eyebrow>
        </span>
        <h1 className="display-title mt-3 text-[40px] leading-[0.96] text-paper xl:text-[48px]">
          {title}
        </h1>
        {lede ? (
          <p className="mt-3 max-w-[640px] text-[13px] leading-relaxed text-muted">{lede}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2.5 pb-0.5">{actions}</div>
      ) : null}
    </header>
  )
}

export function SaveState({ status }: { status: 'saved' | 'saving' }): ReactElement {
  const t = useT()
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-[7px] border px-3 py-1.5 font-mono text-[10px] tracking-wide transition',
        status === 'saving'
          ? 'border-warn/25 bg-warn/10 text-[#f2d7a3]'
          : 'border-line bg-white/[0.025] text-muted'
      )}
    >
      {status === 'saving' ? (
        <>
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-warn" /> {t('Menyimpan…')}
        </>
      ) : (
        <>
          <CheckIcon size={12} className="text-ok" /> {t('Tersimpan secara lokal')}
        </>
      )}
    </span>
  )
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled = false
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  disabled?: boolean
}): ReactElement {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={cx(
        'relative h-5.5 w-9.5 shrink-0 rounded-[6px] border transition-colors disabled:opacity-40',
        checked ? 'border-accent bg-accent' : 'border-line-strong bg-white/[0.06]'
      )}
      onClick={() => onChange(!checked)}
    >
      <span
        className={cx(
          'absolute top-1/2 block h-3.5 w-3.5 -translate-y-1/2 rounded-[3px] transition-transform duration-200',
          checked ? 'translate-x-[17px] bg-accent-ink' : 'translate-x-[3px] bg-muted'
        )}
      />
    </button>
  )
}

export interface SegmentOption<T extends string> {
  value: T
  label: string
  icon?: ReactNode
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'md'
}: {
  options: SegmentOption<T>[]
  value: T
  onChange: (next: T) => void
  ariaLabel: string
  size?: 'sm' | 'md'
}): ReactElement {
  return (
    <div
      className="inline-flex max-w-full items-center gap-0.5 rounded-[10px] border border-line bg-ink-950/55 p-0.5"
      role="tablist"
      aria-label={ariaLabel}
    >
      {options.map((opt) => {
        const active = value === opt.value
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            className={cx(
              'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] font-semibold transition',
              size === 'sm' ? 'h-6.5 px-2.5 text-[11px]' : 'h-8 px-3 text-xs',
              active
                ? 'bg-accent text-accent-ink'
                : 'text-muted hover:bg-white/[0.05] hover:text-paper'
            )}
            onClick={() => onChange(opt.value)}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        )
      })}
    </div>
  )
}

export function Field({
  label,
  hint,
  children,
  className
}: {
  label: ReactNode
  hint?: ReactNode
  children: ReactNode
  className?: string
}): ReactElement {
  return (
    <label className={cx('flex min-w-0 flex-col gap-1.5', className)}>
      <span className="font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
        {label}
      </span>
      {children}
      {hint ? (
        <span className="text-[11.5px] leading-relaxed text-faint">{hint}</span>
      ) : null}
    </label>
  )
}

export function OptionalTag({ children }: { children?: ReactNode }): ReactElement {
  const t = useT()
  return (
    <span className="ml-1.5 rounded-[4px] border border-line bg-white/[0.04] px-1.5 py-px font-mono text-[9px] tracking-wide text-faint normal-case">
      {children ?? t('opsional')}
    </span>
  )
}

export function SwitchRow({
  title,
  description,
  checked,
  onChange
}: {
  title: string
  description: ReactNode
  checked: boolean
  onChange: (next: boolean) => void
}): ReactElement {
  return (
    <div className="flex items-start justify-between gap-6 border-b border-line pb-4 last:border-b-0 last:pb-0">
      <div className="min-w-0">
        <div className="text-[13px] font-semibold text-paper">{title}</div>
        <div className="mt-1 max-w-[620px] text-xs leading-relaxed text-muted">{description}</div>
      </div>
      <Toggle checked={checked} onChange={onChange} label={title} />
    </div>
  )
}

export function ProgressRing({
  value,
  size = 96,
  stroke = 4,
  children
}: {
  value: number
  size?: number
  stroke?: number
  children?: ReactNode
}): ReactElement {
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const progress = Math.max(0, Math.min(1, value))
  return (
    <span
      className="relative inline-grid shrink-0 place-items-center text-accent"
      style={{ width: size, height: size }}
    >
      <svg
        className="absolute inset-0 -rotate-90"
        viewBox={`0 0 ${size} ${size}`}
        aria-hidden="true"
      >
        <circle
          className="stroke-white/[0.07]"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
        />
        <circle
          className="stroke-current transition-[stroke-dashoffset] duration-500 ease-out"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - progress)}
        />
      </svg>
      <span className="relative inline-grid place-items-center">{children}</span>
    </span>
  )
}

/** One ledger card, three columns — replaces rows of floating metric tiles. */
export function StatStrip({
  children,
  className
}: {
  children: ReactNode
  className?: string
}): ReactElement {
  return (
    <div
      className={cx(
        'grid divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-ink-800/60 sm:grid-cols-3 sm:divide-x sm:divide-y-0',
        className
      )}
    >
      {children}
    </div>
  )
}

export function Stat({
  index,
  label,
  value,
  meta
}: {
  index?: string
  label: string
  value: ReactNode
  meta?: ReactNode
}): ReactElement {
  return (
    <div className="flex min-w-0 flex-col gap-2 px-5 py-4 sm:px-6 sm:py-5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-mono text-[10px] font-medium tracking-[0.13em] text-muted uppercase">
          {label}
        </span>
        {index ? <span className="font-mono text-[10px] text-faint">{index}</span> : null}
      </div>
      <div className="display-title text-[32px] leading-none text-paper">{value}</div>
      {meta ? <div className="text-[11.5px] leading-snug text-faint">{meta}</div> : null}
    </div>
  )
}
