import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactElement } from 'react'
import type { AnswerRecord, SessionRecord, SessionSummary } from '../../../shared/types'
import { GlanceCues } from '../components/GlanceCues'
import { RichText } from '../components/RichText'
import {
  Button,
  Chip,
  Eyebrow,
  PageHeader,
  Stat,
  StatStrip,
  cardClass,
  linkButtonClass
} from '../components/ui'
import {
  ArrowRightIcon,
  CheckIcon,
  CopyIcon,
  FileTextIcon,
  PlayIcon,
  SearchIcon,
  TrashIcon
} from '../lib/icons'
import { useI18n } from '../lib/i18n'
import type { TFunction } from '../lib/i18n'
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

function buildTranscriptText(
  detail: SessionRecord,
  lang: 'id' | 'en',
  t: TFunction
): string {
  const lines: string[] = []
  lines.push(t('Sesi Podium — {title}', { title: detail.title }))
  lines.push(
    `${formatDateTime(detail.startedAt, lang)} · ${formatDuration(
      (detail.endedAt - detail.startedAt) / 1000,
      lang
    )} · ${t(detail.role)} · ${t(detail.providerLabel)}`
  )
  lines.push('')
  if (detail.qa.length > 0) {
    lines.push(t('PERTANYAAN & JAWABAN'))
    detail.qa.forEach((qa, index) => {
      lines.push('')
      lines.push(`${index + 1}. ${qa.question}`)
      if (qa.answer.trim()) lines.push(qa.answer.trim())
      if (qa.glance.trim()) {
        lines.push(t('Poin kilasan:'))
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
    lines.push(t('TRANSKRIP'))
    detail.transcript.forEach((entry) => {
      const offset = Math.max(0, Math.floor((entry.ts - detail.startedAt) / 1000))
      lines.push(`[${formatClock(offset)}] ${t(speakerLabel(entry.speaker))}: ${entry.text}`)
    })
  }
  return lines.join('\n').trim()
}

export default function HistoryPage(props: HistoryPageProps): ReactElement {
  const { historyVersion, onToast, onNavigate } = props
  const { lang, t } = useI18n()
  const [summaries, setSummaries] = useState<SessionSummary[] | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<SessionRecord | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [query, setQuery] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [copied, setCopied] = useState(false)

  // Load the list whenever the component mounts or a session is saved.
  useEffect(() => {
    let alive = true
    void window.podium.sessions
      .list()
      .then((list) => {
        if (!alive) return
        setSummaries(list)
        setSelectedId((current) => {
          if (current && list.some((s) => s.id === current)) return current
          return list[0]?.id ?? null
        })
      })
      .catch((err) => {
        if (!alive) return
        setSummaries([])
        onToast(t('Gagal memuat sesi tersimpan: {detail}', { detail: errorText(err) }), 'error')
      })
    return () => {
      alive = false
    }
  }, [historyVersion, onToast, t])

  // Load the selected session's full detail.
  useEffect(() => {
    if (!selectedId) {
      setDetail(null)
      return
    }
    let alive = true
    setDetailLoading(true)
    setConfirmDelete(false)
    setCopied(false)
    void window.podium.sessions
      .get(selectedId)
      .then((record) => {
        if (!alive) return
        setDetail(record)
      })
      .catch((err) => {
        if (!alive) return
        setDetail(null)
        onToast(t('Gagal membuka sesi: {detail}', { detail: errorText(err) }), 'error')
      })
      .finally(() => {
        if (alive) setDetailLoading(false)
      })
    return () => {
      alive = false
    }
  }, [selectedId, onToast, t])

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 1600)
    return () => window.clearTimeout(timer)
  }, [copied])

  const filtered = useMemo(() => {
    const list = summaries ?? []
    const q = query.trim().toLowerCase()
    if (!q) return list
    return list.filter((s) =>
      [s.title, s.role, t(s.role), s.mode].some((field) => field.toLowerCase().includes(q))
    )
  }, [summaries, query, t])

  const totals = useMemo(() => {
    const list = summaries ?? []
    return {
      sessions: list.length,
      seconds: list.reduce((sum, s) => sum + s.durationSec, 0),
      questions: list.reduce((sum, s) => sum + s.qaCount, 0)
    }
  }, [summaries])

  const refreshList = useCallback(async () => {
    try {
      const list = await window.podium.sessions.list()
      setSummaries(list)
      return list
    } catch (err) {
      onToast(t('Gagal memuat ulang sesi: {detail}', { detail: errorText(err) }), 'error')
      return null
    }
  }, [onToast, t])

  const handleDelete = async (): Promise<void> => {
    if (!detail) return
    try {
      const list = await window.podium.sessions.remove(detail.id)
      setSummaries(list)
      setConfirmDelete(false)
      setDetail(null)
      setSelectedId((current) => {
        if (current !== detail.id) return current
        return list[0]?.id ?? null
      })
      onToast(t('Sesi dihapus.'), 'info')
    } catch (err) {
      onToast(t('Gagal menghapus sesi: {detail}', { detail: errorText(err) }), 'error')
      await refreshList()
    }
  }

  const handleCopy = async (): Promise<void> => {
    if (!detail) return
    const ok = await copyText(buildTranscriptText(detail, lang, t))
    if (ok) {
      setCopied(true)
      onToast(t('Sesi disalin ke papan klip.'), 'success')
    } else {
      onToast(t('Gagal menyalin ke papan klip.'), 'error')
    }
  }

  const detailDuration = detail
    ? formatDuration((detail.endedAt - detail.startedAt) / 1000, lang)
    : ''

  return (
    <div className="flex h-full animate-page-in flex-col gap-5 overflow-y-auto px-7 pt-6 pb-8 xl:px-8">
      <PageHeader
        eyebrow={t('Riwayat')}
        title={
          <>
            {t('Setiap sesi, tetap')} <em>{t('privat')}</em>.
          </>
        }
        lede={t(
          'Transkrip, pertanyaan, dan jawaban disimpan di perangkat ini setelah setiap sesi. Baca ulang, salin ke catatan Anda, atau hapus kapan saja.'
        )}
        actions={<Chip tone="ok">{t('Lokal · tanpa cloud')}</Chip>}
      />

      <StatStrip>
        <Stat
          index="01"
          label={t('Sesi tersimpan')}
          value={totals.sessions}
          meta={totals.sessions > 0 ? t('Semua tersimpan lokal') : t('Belum ada sesi')}
        />
        <Stat
          index="02"
          label={t('Jawaban tersimpan')}
          value={totals.questions}
          meta={t('Lintas semua sesi')}
        />
        <Stat
          index="03"
          label={t('Waktu latihan')}
          value={formatDuration(totals.seconds, lang)}
          meta={t('Akumulasi durasi sesi')}
        />
      </StatStrip>

      {summaries === null ? (
        <div className={cx(cardClass, 'px-6 py-8 text-sm text-muted')}>
          {t('Memuat sesi tersimpan…')}
        </div>
      ) : summaries.length === 0 ? (
        <div className={cx(cardClass, 'flex flex-col items-center gap-3 px-6 py-16 text-center')}>
          <span className="font-mono text-[10px] tracking-[0.16em] text-faint uppercase">
            {t('00 — Arsip kosong')}
          </span>
          <h2 className="display-title text-[30px] text-paper">{t('Belum ada sesi tersimpan.')}</h2>
          <p className="max-w-lg text-xs leading-relaxed text-muted">
            {t(
              'Mulai sesi demo atau langsung lalu akhiri — transkrip dan setiap jawaban akan disimpan di sini secara otomatis. Sesi juga disimpan saat Anda masih dalam panggilan.'
            )}
          </p>
          <Button variant="primary" className="mt-2" onClick={() => onNavigate('live')}>
            <PlayIcon size={14} /> {t('Ke Copilot langsung')}
          </Button>
        </div>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(280px,320px)_minmax(0,1fr)]">
          <section className={cx(cardClass, 'overflow-hidden')} aria-label={t('Sesi tersimpan')}>
            <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
              <SearchIcon size={15} className="text-faint" />
              <input
                className="min-w-0 flex-1 bg-transparent text-xs text-paper placeholder:text-faint focus:outline-none"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('Cari sesi…')}
                aria-label={t('Cari sesi')}
              />
            </div>
            <div className="flex max-h-[600px] flex-col gap-1 overflow-y-auto p-2.5">
              {filtered.length === 0 ? (
                <div className="px-2.5 py-4 text-xs leading-relaxed text-faint">
                  {t('Tidak ada sesi yang cocok dengan “{query}”.', { query: query.trim() })}
                </div>
              ) : (
                filtered.map((session) => (
                  <button
                    key={session.id}
                    type="button"
                    className={cx(
                      'w-full rounded-[11px] border px-3.5 py-3 text-left transition',
                      session.id === selectedId
                        ? 'border-accent/35 bg-accent/[0.07]'
                        : 'border-transparent hover:bg-white/[0.035]'
                    )}
                    onClick={() => setSelectedId(session.id)}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <Chip tone={session.mode === 'demo' ? 'steel' : 'ok'}>
                        {session.mode === 'demo' ? t('Demo') : t('Langsung')}
                      </Chip>
                      <span className="font-mono text-[9.5px] text-faint">
                        {formatDateTime(session.startedAt, lang)}
                      </span>
                    </span>
                    <span className="mt-2 block text-[13.5px] leading-snug font-semibold text-paper">
                      {session.title}
                    </span>
                    <span className="mt-1 block text-[11px] text-muted">
                      {t(session.role)} · {formatDuration(session.durationSec, lang)} ·{' '}
                      {t(session.qaCount === 1 ? '1 jawaban' : '{n} jawaban', {
                        n: session.qaCount
                      })}
                    </span>
                  </button>
                ))
              )}
            </div>
          </section>

          <section
            className={cx(cardClass, 'min-h-[460px] min-w-0 p-6')}
            aria-label={t('Detail sesi')}
          >
            {detailLoading && !detail ? (
              <div className="grid min-h-[380px] place-items-center text-xs text-muted">
                {t('Memuat sesi…')}
              </div>
            ) : !detail ? (
              <div className="flex min-h-[380px] flex-col items-center justify-center gap-2.5 text-xs text-muted">
                <FileTextIcon size={22} className="text-faint" />
                <span>{t('Pilih sesi untuk melihat transkrip dan jawabannya.')}</span>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
                  <div className="min-w-0">
                    <Eyebrow>{t('Sesi · {role}', { role: t(detail.role) })}</Eyebrow>
                    <h2 className="display-title mt-1.5 text-[28px] text-paper">{detail.title}</h2>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[11.5px] text-muted">
                      <span>{formatDateTime(detail.startedAt, lang)}</span>
                      <span className="h-1 w-1 rounded-[1px] bg-faint" />
                      <span>{detailDuration}</span>
                      <span className="h-1 w-1 rounded-[1px] bg-faint" />
                      <span>{t(detail.providerLabel)}</span>
                      <span className="h-1 w-1 rounded-[1px] bg-faint" />
                      <span>
                        {t(detail.qa.length === 1 ? '1 tanya-jawab' : '{n} tanya-jawab', {
                          n: detail.qa.length
                        })}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="soft" size="sm" onClick={() => void handleCopy()}>
                      {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}{' '}
                      {copied ? t('Tersalin') : t('Salin transkrip')}
                    </Button>
                    {confirmDelete ? (
                      <span className="inline-flex items-center gap-2 rounded-[10px] border border-danger/25 bg-danger/10 px-2.5 py-1 text-[11px] text-[#ffc9bf]">
                        <span>{t('Hapus permanen?')}</span>
                        <Button variant="danger" size="sm" onClick={() => void handleDelete()}>
                          {t('Hapus')}
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
                          {t('Batal')}
                        </Button>
                      </span>
                    ) : (
                      <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(true)}>
                        <TrashIcon size={14} /> {t('Hapus')}
                      </Button>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-5 pt-5">
                  <div className="flex items-center justify-between gap-2">
                    <Eyebrow>{t('Pertanyaan & jawaban')}</Eyebrow>
                    <Chip>{detail.qa.length}</Chip>
                  </div>
                  {detail.qa.length === 0 ? (
                    <div className="text-xs text-faint">
                      {t('Tidak ada jawaban yang dihasilkan dalam sesi ini.')}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {detail.qa.map((qa, index) => (
                        <article
                          key={qa.id}
                          className="rounded-[13px] border border-line bg-ink-900/45 p-4"
                        >
                          <div className="flex items-start gap-3">
                            <span className="mt-0.5 inline-grid h-6 min-w-7 flex-none place-items-center rounded-[6px] border border-accent/20 bg-accent/10 px-1.5 font-mono text-[10px] text-accent-strong">
                              {String(index + 1).padStart(2, '0')}
                            </span>
                            <h3 className="text-[14px] leading-snug font-semibold text-paper">
                              {qa.question}
                            </h3>
                          </div>
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            <Chip>{t(SOURCE_LABEL[qa.source])}</Chip>
                            {qa.coding ? <Chip tone="accent">{t('Koding')}</Chip> : null}
                          </div>
                          {qa.answer.trim() ? (
                            <div className="mt-3">
                              <RichText text={qa.answer} />
                            </div>
                          ) : (
                            <div className="mt-3 text-xs text-faint">
                              {t('Jawaban lengkap tidak tersimpan.')}
                            </div>
                          )}
                          {qa.glance.trim() ? (
                            <details className="mt-3 rounded-[11px] border border-line bg-white/[0.02] px-3.5 py-2.5">
                              <summary className="cursor-pointer font-mono text-[10px] tracking-[0.1em] text-muted uppercase transition hover:text-paper">
                                {t('Poin kilasan')}
                              </summary>
                              <div className="mt-3">
                                <GlanceCues text={qa.glance} size="md" />
                              </div>
                            </details>
                          ) : null}
                        </article>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <Eyebrow>{t('Transkrip')}</Eyebrow>
                    <Chip>{detail.transcript.length}</Chip>
                  </div>
                  {detail.transcript.length === 0 ? (
                    <div className="text-xs text-faint">
                      {t('Tidak ada transkrip yang direkam untuk sesi ini.')}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1">
                      {detail.transcript.map((entry) => (
                        <div
                          key={entry.id}
                          className="flex items-start gap-2.5 rounded-[10px] px-2.5 py-2 text-xs transition hover:bg-white/[0.025]"
                        >
                          <span className="w-9 flex-none pt-px font-mono text-[10px] text-faint">
                            {formatClock(
                              Math.max(0, Math.floor((entry.ts - detail.startedAt) / 1000))
                            )}
                          </span>
                          <span
                            className={cx(
                              'w-20 flex-none pt-px font-mono text-[9px] tracking-wide uppercase',
                              entry.speaker === 'interviewer'
                                ? 'text-accent-strong'
                                : entry.speaker === 'candidate'
                                  ? 'text-ok'
                                  : 'text-muted'
                            )}
                          >
                            {t(speakerLabel(entry.speaker))}
                          </span>
                          <span className="min-w-0 flex-1 leading-relaxed text-paper-2">
                            {entry.text}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {summaries !== null && summaries.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-faint">
          <span>
            {query.trim()
              ? t('Menampilkan {shown} dari {total} sesi', {
                  shown: filtered.length,
                  total: summaries.length
                })
              : t(
                  summaries.length === 1
                    ? '1 sesi tersimpan secara lokal di folder data Podium Anda'
                    : '{n} sesi tersimpan secara lokal di folder data Podium Anda',
                  { n: summaries.length }
                )}
            {filtered.length > 0 && filtered[0]
              ? t(' · terbaru: {title}', { title: truncate(filtered[0].title, 48) })
              : ''}
          </span>
          <button type="button" className={linkButtonClass} onClick={() => onNavigate('live')}>
            {t('Sesi baru')} <ArrowRightIcon size={13} />
          </button>
        </div>
      ) : null}
    </div>
  )
}
