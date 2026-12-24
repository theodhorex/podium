import { createContext, useContext, useMemo } from 'react'
import type { ReactElement, ReactNode } from 'react'
import type { UiLanguage } from '../../../shared/types'
import { EN } from './en'

export { EN }

export type TranslateVars = Record<string, string | number>
export type TFunction = (source: string, vars?: TranslateVars) => string

function interpolate(template: string, vars?: TranslateVars): string {
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : match
  )
}

function translateDetail(detail: string): string {
  if (!detail) return detail
  return EN[detail] ?? translateEnglishPattern(detail) ?? detail
}

/**
 * Runtime messages from the main process are often built by interpolating
 * status codes, provider labels and error details after the fact. They cannot
 * be exact keys, so translate the Indonesian wrapper and preserve the detail.
 */
function translateEnglishPattern(source: string): string | null {
  let match: RegExpExecArray | null

  match = /^Gagal menjalankan ([\s\S]+?): ([\s\S]+)$/.exec(source)
  if (match) return `Failed to run ${match[1]}: ${translateDetail(match[2])}`

  match = /^Kesalahan Gemini \((\d+)\): ([\s\S]*)$/.exec(source)
  if (match) return `Gemini error (${match[1]}): ${translateDetail(match[2])}`

  match = /^Kesalahan AI \((\d+)\): ([\s\S]*)$/.exec(source)
  if (match) return `AI error (${match[1]}): ${translateDetail(match[2])}`

  match =
    /^Gemini tidak mengembalikan teks \(alasan: ([\s\S]+)\)\. Periksa nama model lalu coba lagi\.$/.exec(
      source
    )
  if (match) {
    return `Gemini returned no text (reason: ${match[1]}). Check the model name and try again.`
  }

  match = /^CLI (Antigravity \(agy\)|Codex|OpenCode) gagal(?: \(kode (\d+)\))?(?:: ([\s\S]+)|\.)$/.exec(
    source
  )
  if (match) {
    const name =
      match[1] === 'Antigravity (agy)'
        ? 'Antigravity CLI (agy)'
        : match[1] === 'Codex'
          ? 'Codex CLI'
          : 'OpenCode CLI'
    const code = match[2] ? ` (code ${match[2]})` : ''
    const detail = match[3] ? `: ${translateDetail(match[3])}` : '.'
    return `${name} failed${code}${detail}`
  }

  match = /^Model OpenCode tidak ditemukan atau tidak tersedia: ([\s\S]+)$/.exec(source)
  if (match) return `OpenCode model not found or unavailable: ${translateDetail(match[1])}`

  match =
    /^CLI OpenCode tidak dapat terhubung ke layanan lokalnya\. Pastikan OpenCode sudah terpasang dan berjalan\.(?: Detail: ([\s\S]+))?$/.exec(
      source
    )
  if (match) {
    return `The OpenCode CLI could not connect to its local service. Make sure OpenCode is installed and running.${
      match[1] ? ` Detail: ${translateDetail(match[1])}` : ''
    }`
  }

  match = /^Tidak dapat membaca berkas: ([\s\S]+)$/.exec(source)
  if (match) return `Could not read file: ${translateDetail(match[1])}`

  match = /^Tangkapan layar gagal: ([\s\S]+)$/.exec(source)
  if (match) return `Screenshot failed: ${translateDetail(match[1])}`

  match =
    /^Koneksi speech-to-text ditutup \(kode ([\s\S]+)\)\. Periksa kunci Deepgram dan model di Pengaturan\.$/.exec(
      source
    )
  if (match) {
    return `Speech-to-text connection closed (code ${match[1]}). Check the Deepgram key and model in Settings.`
  }

  match = /^Koneksi terputus \(kode ([\s\S]+)\), menyambung ulang…$/.exec(source)
  if (match) return `Connection lost (code ${match[1]}), reconnecting…`

  match = /^Tidak dapat terhubung ke GitHub: ([\s\S]+)$/.exec(source)
  if (match) return `Could not connect to GitHub: ${translateDetail(match[1])}`

  match = /^(Gemini|GPT|OpenCode) · ([\s\S]+)$/.exec(source)
  if (match) return `${match[1]} · ${translateDetail(match[2])}`

  return null
}

export function localeCode(lang: UiLanguage): string {
  return lang === 'en' ? 'en-US' : 'id-ID'
}

export function translate(lang: UiLanguage, source: string, vars?: TranslateVars): string {
  const template =
    lang === 'en' ? (EN[source] ?? translateEnglishPattern(source) ?? source) : source
  return interpolate(template, vars)
}

export function makeT(lang: UiLanguage): TFunction {
  return (source: string, vars?: TranslateVars): string => translate(lang, source, vars)
}

interface I18nContextValue {
  lang: UiLanguage
  t: TFunction
}

const I18nContext = createContext<I18nContextValue>({ lang: 'id', t: makeT('id') })

export function I18nProvider({
  lang,
  children
}: {
  lang: UiLanguage
  children: ReactNode
}): ReactElement {
  const value = useMemo<I18nContextValue>(() => ({ lang, t: makeT(lang) }), [lang])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext)
}

export function useT(): TFunction {
  return useContext(I18nContext).t
}
