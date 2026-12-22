export interface ModelOption {
  id: string
  label: string
  short?: string
}

export const GEMINI_CLI_MODELS: ModelOption[] = [
  { id: 'gemini-4-hydrogen-xhigh', label: 'Gemini 4 Hydrogen · Extra High', short: '4 Hydrogen XHigh' },
  { id: 'gemini-4-hydrogen-high', label: 'Gemini 4 Hydrogen · High', short: '4 Hydrogen High' },
  { id: 'gemini-4-hydrogen-medium', label: 'Gemini 4 Hydrogen · Medium', short: '4 Hydrogen Medium' },
  { id: 'gemini-4-hydrogen-low', label: 'Gemini 4 Hydrogen · Low', short: '4 Hydrogen Low' },
  { id: 'gemini-helium-xhigh', label: 'Gemini Helium · Extra High', short: 'Helium XHigh' },
  { id: 'gemini-helium-high', label: 'Gemini Helium · High', short: 'Helium High' },
  { id: 'gemini-helium-medium', label: 'Gemini Helium · Medium', short: 'Helium Medium' },
  { id: 'gemini-helium-low', label: 'Gemini Helium · Low', short: 'Helium Low' }
]

export const GEMINI_API_MODELS: ModelOption[] = [
  { id: 'gemini-flash-latest', label: 'Gemini Flash (terbaru)', short: 'Flash terbaru' },
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', short: '2.5 Flash' },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', short: '2.5 Pro' }
]

export const GPT_CLI_MODELS: ModelOption[] = [
  { id: 'gpt-6.3-astra', label: 'GPT-6.3 Astra', short: 'GPT-6.3 Astra' },
  { id: 'gpt-6.2-astra', label: 'GPT-6.2 Astra', short: 'GPT-6.2 Astra' },
  { id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol', short: 'GPT-6.2 Sol' },
  { id: 'gpt-6.1-terra', label: 'GPT-6.1 Terra', short: 'GPT-6.1 Terra' },
  { id: 'gpt-6-sol', label: 'GPT-6 Sol', short: 'GPT-6 Sol' },
  { id: 'gpt-6-luna', label: 'GPT-6 Luna', short: 'GPT-6 Luna' },
  { id: 'gpt-5.6-sol', label: 'GPT-5.6 Sol', short: 'GPT-5.6 Sol' },
  { id: 'gpt-reserve', label: 'GPT Reserve', short: 'GPT Reserve' }
]

export const GPT_API_MODELS: ModelOption[] = [
  { id: 'gpt-4o-mini', label: 'GPT-4o mini', short: 'GPT-4o mini' },
  { id: 'gpt-4o', label: 'GPT-4o', short: 'GPT-4o' },
  { id: 'gpt-4.1', label: 'GPT-4.1', short: 'GPT-4.1' },
  { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini', short: 'GPT-4.1 mini' }
]

export const OPENCODE_MODELS: ModelOption[] = [
  {
    id: 'opencode/deepseek-v4.1-flash-free',
    label: 'DeepSeek V4.1 Flash · gratis',
    short: 'DeepSeek V4.1 Flash'
  },
  { id: 'opencode/hy4-flash-free', label: 'Hy4 Flash · gratis', short: 'Hy4 Flash' },
  { id: 'opencode/big-pickle', label: 'Big Pickle · gratis', short: 'Big Pickle' },
  { id: 'opencode/flint-v1.1-free', label: 'Flint v1.1 · gratis', short: 'Flint v1.1' },
  { id: 'opencode/iceman-free', label: 'Iceman · gratis', short: 'Iceman' },
  {
    id: 'opencode/mimo-v2.6-flash-free',
    label: 'MiMo v2.6 Flash · gratis',
    short: 'MiMo v2.6 Flash'
  },
  {
    id: 'opencode/muse-ember-1.1-free',
    label: 'Muse Ember 1.1 · gratis',
    short: 'Muse Ember 1.1'
  },
  {
    id: 'opencode/subq-savant-1.4-free',
    label: 'Subq Savant 1.4 · gratis',
    short: 'Subq Savant 1.4'
  }
]

export function findModel(options: ModelOption[], id: string): ModelOption | undefined {
  const key = id.trim()
  return options.find((option) => option.id === key)
}

export function modelLabel(options: ModelOption[], id: string, fallback = 'bawaan'): string {
  const trimmed = id.trim()
  if (!trimmed) return fallback
  return findModel(options, trimmed)?.label ?? trimmed
}

export function modelShortLabel(options: ModelOption[], id: string, fallback = 'bawaan'): string {
  const trimmed = id.trim()
  if (!trimmed) return fallback
  const found = findModel(options, trimmed)
  return found?.short ?? found?.label ?? trimmed
}
