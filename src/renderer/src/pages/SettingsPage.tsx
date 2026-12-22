import { useEffect, useId, useRef, useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import {
  GEMINI_API_MODELS,
  GEMINI_CLI_MODELS,
  GPT_API_MODELS,
  GPT_CLI_MODELS,
  OPENCODE_MODELS,
  modelLabel
} from '../../../shared/models'
import type { ModelOption } from '../../../shared/models'
import type { AiProvider, LlmProviderStatusMap, Settings, SttLanguage } from '../../../shared/types'
import { DEFAULT_SETTINGS } from '../../../shared/types'
import { Segmented, SwitchRow } from '../components/ui'
import {
  AlertIcon,
  ArrowRightIcon,
  CheckIcon,
  EyeIcon,
  EyeOffIcon,
  KeyboardIcon,
  LogoMark,
  MonitorIcon,
  ShieldIcon,
  SparklesIcon,
  VolumeIcon
} from '../lib/icons'
import type { ShowToast } from '../lib/nav'
import {
  cx,
  errorText,
  formatHotkey,
  providerDisplayName,
  providerLabel,
  providerStatusLabel,
  uid
} from '../lib/utils'

interface SettingsPageProps {
  settings: Settings
  status: 'saved' | 'saving'
  providerStatus: LlmProviderStatusMap | null
  onChange: (patch: Partial<Settings>) => void
  onToast: ShowToast
  version: string
}

const STT_LANGUAGE_LABEL: Record<SttLanguage, string> = {
  en: 'Inggris',
  id: 'Indonesia',
  multi: 'Multi'
}

function ExternalLink({
  href,
  children
}: {
  href: string
  children: ReactNode
}): ReactElement {
  return (
    <a className="link-btn" href={href} target="_blank" rel="noreferrer noopener">
      {children} <ArrowRightIcon size={12} />
    </a>
  )
}

function SecretInput({
  id,
  value,
  onChange,
  placeholder
}: {
  id: string
  value: string
  onChange: (next: string) => void
  placeholder: string
}): ReactElement {
  const [show, setShow] = useState(false)
  return (
    <div className="secret-row">
      <input
        id={id}
        className="input mono-input"
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
      />
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? 'Sembunyikan kunci' : 'Tampilkan kunci'}
      >
        {show ? <EyeOffIcon size={14} /> : <EyeIcon size={14} />} {show ? 'Sembunyikan' : 'Tampilkan'}
      </button>
    </div>
  )
}

function ModelPicker({
  label,
  value,
  options,
  fallbackId,
  onChange,
  hint,
  tag
}: {
  label: string
  value: string
  options: ModelOption[]
  fallbackId: string
  onChange: (next: string) => void
  hint?: ReactNode
  tag?: string
}): ReactElement {
  const id = useId()
  const trimmed = value.trim()
  const known = options.some((option) => option.id === trimmed)
  const [custom, setCustom] = useState<boolean>(() => trimmed.length > 0 && !known)

  useEffect(() => {
    if (options.some((option) => option.id === value.trim())) setCustom(false)
  }, [value, options])

  const fallbackOption = options.find((option) => option.id === fallbackId) ?? options[0]
  const selectValue = custom ? '__custom__' : known ? trimmed : fallbackOption?.id ?? ''
  const fallbackLabel = fallbackOption ? modelLabel(options, fallbackOption.id) : fallbackId

  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
        {tag ? <span className="optional-tag">{tag}</span> : null}
      </label>
      <select
        id={id}
        className="input select"
        value={selectValue}
        onChange={(e) => {
          const next = e.target.value
          if (next === '__custom__') {
            setCustom(true)
            if (known) onChange('')
          } else {
            setCustom(false)
            onChange(next)
          }
        }}
      >
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
        <option value="__custom__">Kustom… (ketik ID model)</option>
      </select>
      {custom ? (
        <input
          className="input mono-input"
          value={value}
          placeholder={fallbackOption?.id ?? fallbackId}
          onChange={(e) => onChange(e.target.value)}
          spellCheck={false}
          aria-label={`ID model kustom untuk ${label}`}
        />
      ) : null}
      {hint ? (
        <span className="field-hint">
          {hint}
          {!custom && trimmed.length === 0 ? ` Bawaan: ${fallbackLabel}.` : ''}
        </span>
      ) : null}
    </div>
  )
}

