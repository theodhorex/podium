import { ipcMain } from 'electron'
import { IPC } from '../shared/api'
import type { ResumeParseResult } from '../shared/types'

function normalize(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 60000)
}

export function registerResumeIpc(): void {
  ipcMain.handle(
    IPC.profileParseResume,
    async (_event, file: { name: string; base64: string }): Promise<ResumeParseResult> => {
      try {
        const buf = Buffer.from(file.base64 || '', 'base64')
        if (buf.length === 0) return { text: '', error: 'Berkas kosong.' }
        if (buf.length > 15 * 1024 * 1024) {
          return { text: '', error: 'Ukuran berkas melebihi 15 MB.' }
        }

        const lower = (file.name || '').toLowerCase()

        if (lower.endsWith('.pdf')) {
          // pdf-parse v1's entrypoint runs a self-test when module.parent is missing,
          // so require the library file directly.
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          const pdfParse = require('pdf-parse/lib/pdf-parse.js') as (b: Buffer) => Promise<{
            text: string
            numpages: number
          }>
          const data = await pdfParse(buf)
          const text = normalize(data.text || '')
          if (!text) {
            return {
              text: '',
              pages: data.numpages,
              error:
                'Tidak ada teks yang dapat dipilih dalam PDF ini (mungkin berupa gambar hasil pindai). Salin teksnya lalu tempel sebagai gantinya.'
            }
          }
          return { text, pages: data.numpages }
        }

        if (lower.endsWith('.docx')) {
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          const mammoth = require('mammoth') as {
            extractRawText(input: { buffer: Buffer }): Promise<{ value: string }>
          }
          const result = await mammoth.extractRawText({ buffer: buf })
          const text = normalize(result.value || '')
          if (!text) return { text: '', error: 'Tidak ada teks yang ditemukan dalam berkas DOCX ini.' }
          return { text }
        }

        if (lower.endsWith('.txt') || lower.endsWith('.md') || lower.endsWith('.markdown')) {
          return { text: normalize(buf.toString('utf8')) }
        }

        return {
          text: '',
          error:
            'Jenis berkas tidak didukung. Gunakan PDF, DOCX, TXT, atau MD — atau tempel teks resume.'
        }
      } catch (err) {
        return {
          text: '',
          error: `Tidak dapat membaca berkas: ${err instanceof Error ? err.message : String(err)}`
        }
      }
    }
  )
}
