import type { ReactElement, ReactNode, SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement> & { size?: number }

/**
 * Podium marks — a bespoke, instrument-panel set drawn on a 20px grid.
 * Square caps and joins, solid blocks instead of soft outlines, no borrowed icon-library paths.
 */
function Svg({
  size = 18,
  children,
  ...rest
}: IconProps & { children: ReactNode }): ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  )
}

export function LogoMark({ size = 24, ...rest }: IconProps): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...rest}>
      <path d="M2 16h4.4v-4.2H2z" />
      <path d="M7.8 16h4.4V3.5H7.8z" />
      <path d="M13.6 16H18v-7.4h-4.4z" />
    </svg>
  )
}

export function CaptureIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M2.4 6.4V2.4h4M13.6 2.4h4v4M17.6 13.6v4h-4M6.4 17.6h-4v-4" />
      <rect x="7.2" y="7.2" width="5.6" height="5.6" fill="currentColor" stroke="none" />
    </Svg>
  )
}

export function OverlayIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <rect x="2.4" y="6.4" width="11.2" height="11.2" />
      <path d="M6.4 6.4V2.4h11.2v11.2h-4" />
    </Svg>
  )
}

export function EyeIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M1.6 10c2.1-3.7 4.9-5.6 8.4-5.6s6.3 1.9 8.4 5.6c-2.1 3.7-4.9 5.6-8.4 5.6S3.7 13.7 1.6 10Z" />
      <rect x="8.2" y="8.2" width="3.6" height="3.6" fill="currentColor" stroke="none" />
    </Svg>
  )
}

export function EyeOffIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M3.4 6.6C2.7 7.6 2.1 8.7 1.6 10c2.1 3.7 4.9 5.6 8.4 5.6 1.5 0 2.9-.3 4.2-1" />
      <path d="M7.4 4.8c.8-.2 1.7-.4 2.6-.4 3.5 0 6.3 1.9 8.4 5.6-.4.7-.9 1.4-1.4 2" />
      <path d="M2.6 2.6 17.4 17.4" strokeWidth={1.8} />
      <rect x="8.2" y="8.2" width="3.6" height="3.6" fill="currentColor" stroke="none" />
    </Svg>
  )
}

export function PlayIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M6 3.2 16.5 10 6 16.8z" fill="currentColor" stroke="none" />
    </Svg>
  )
}

export function StopIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <rect x="4.8" y="4.8" width="10.4" height="10.4" fill="currentColor" stroke="none" />
    </Svg>
  )
}

export function PauseIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <rect x="5.2" y="4" width="3.2" height="12" fill="currentColor" stroke="none" />
      <rect x="11.6" y="4" width="3.2" height="12" fill="currentColor" stroke="none" />
    </Svg>
  )
}

export function XIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M4.2 4.2 15.8 15.8M15.8 4.2 4.2 15.8" strokeWidth={1.8} />
    </Svg>
  )
}

export function PlusIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M10 3.2v13.6M3.2 10h13.6" />
    </Svg>
  )
}

export function TrashIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M2.8 5.4h14.4M7.4 5.4V2.8h5.2v2.6M4.6 5.4l.8 11.8h9.2l.8-11.8M8.2 8.8v5.2M11.8 8.8v5.2" />
    </Svg>
  )
}

export function UploadIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M10 13.4V3.2M5.6 7.6 10 3.2l4.4 4.4M3.4 12.6v4.2h13.2v-4.2" />
    </Svg>
  )
}

export function CheckIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M3.6 10.6 7.8 14.8 16.4 5.2" strokeWidth={2} />
    </Svg>
  )
}

export function CopyIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <rect x="7" y="7" width="10.2" height="10.2" />
      <path d="M13 7V2.8H2.8V13H7" />
    </Svg>
  )
}

export function SearchIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <circle cx="8.4" cy="8.4" r="5.6" />
      <path d="M12.6 12.6 17.4 17.4" strokeWidth={1.8} />
    </Svg>
  )
}

export function ArrowRightIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M2.8 10h14.4M11.6 4.4 17.2 10l-5.6 5.6" strokeWidth={1.8} />
    </Svg>
  )
}

export function AlertIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <rect x="2.4" y="2.4" width="15.2" height="15.2" />
      <path d="M10 5.6v5.4" strokeWidth={2} />
      <rect x="9.2" y="12.8" width="1.6" height="1.6" fill="currentColor" stroke="none" />
    </Svg>
  )
}

export function RefreshIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M16.8 3.2v5h-5" />
      <path d="M16.4 8.2A6.9 6.9 0 1 0 16.9 12" />
    </Svg>
  )
}

export function FileTextIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M3.6 2.4h8.2l4.6 4.6v10.6H3.6z" />
      <path d="M11.8 2.4v4.6h4.6M6.8 10h6.4M6.8 13.4h4.2" />
    </Svg>
  )
}

export function ArchiveIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <rect x="2.4" y="3.2" width="15.2" height="13.6" />
      <path d="M2.4 7.4h15.2M6.2 10.6h7.6M6.2 13.2h4.8" />
    </Svg>
  )
}

export function ClockIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <rect x="2.4" y="2.4" width="15.2" height="15.2" />
      <path d="M10 5.4V10l3.2 2" />
    </Svg>
  )
}

export function ListIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M7.4 5h9.8M7.4 10h9.8M7.4 15h9.8" />
      <path d="M2.8 5h1.4M2.8 10h1.4M2.8 15h1.4" strokeWidth={2} />
    </Svg>
  )
}

export function LevelsIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M3 12.4V7.6M6.5 15V5M10 12.8V7.2M13.5 16.5V3.5M17 12.4V7.6" strokeWidth={1.7} />
    </Svg>
  )
}
