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

export default function HistoryPage(props: HistoryPageProps): ReactElement {
  const { historyVersion, onToast, onNavigate } = props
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
        onToast(`Gagal memuat sesi tersimpan: ${errorText(err)}`, 'error')
      })
    return () => {
      alive = false
    }
  }, [historyVersion, onToast])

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
        onToast(`Gagal membuka sesi: ${errorText(err)}`, 'error')
      })
      .finally(() => {
        if (alive) setDetailLoading(false)
      })
    return () => {
      alive = false
    }
  }, [selectedId, onToast])

  useEffect(() => {
    if (!copied) return
    const t = window.setTimeout(() => setCopied(false), 1600)
    return () => window.clearTimeout(t)
  }, [copied])

  const filtered = useMemo(() => {
    const list = summaries ?? []
    const q = query.trim().toLowerCase()
    if (!q) return list
    return list.filter((s) =>
      [s.title, s.role, s.mode].some((field) => field.toLowerCase().includes(q))
    )
  }, [summaries, query])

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
      onToast(`Gagal memuat ulang sesi: ${errorText(err)}`, 'error')
      return null
    }
  }, [onToast])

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
      onToast('Sesi dihapus.', 'info')
    } catch (err) {
      onToast(`Gagal menghapus sesi: ${errorText(err)}`, 'error')
      await refreshList()
    }
  }

  const handleCopy = async (): Promise<void> => {
    if (!detail) return
    const ok = await copyText(buildTranscriptText(detail))
    if (ok) {
      setCopied(true)
      onToast('Sesi disalin ke papan klip.', 'success')
    } else {
      onToast('Gagal menyalin ke papan klip.', 'error')
    }
  }

  const detailDuration = detail
    ? formatDuration((detail.endedAt - detail.startedAt) / 1000)
    : ''

  return (
    <div className="page history-page">
      <div className="page-head">
        <div className="page-head-copy">
          <div className="eyebrow">Riwayat</div>
          <h1 className="display">Setiap sesi, tetap privat.</h1>
          <p className="lede">
            Transkrip, pertanyaan, dan jawaban disimpan di perangkat ini setelah setiap sesi. Baca
            ulang, salin ke catatan Anda, atau hapus kapan saja.
          </p>
        </div>
        <div className="page-actions">
          <div className="history-stats">
            <div className="history-stat">
              <span className="history-stat-num">{totals.sessions}</span>
              <span className="history-stat-label">Sesi</span>
            </div>
            <div className="history-stat">
              <span className="history-stat-num">{totals.questions}</span>
              <span className="history-stat-label">Jawaban</span>
            </div>
            <div className="history-stat">
              <span className="history-stat-num">{formatDuration(totals.seconds)}</span>
              <span className="history-stat-label">Waktu latihan</span>
            </div>
          </div>
        </div>
      </div>

      {summaries === null ? (
        <div className="card history-loading">Memuat sesi tersimpan…</div>
      ) : summaries.length === 0 ? (
        <div className="card history-empty">
          <div className="history-empty-icon">
            <HistoryIcon size={26} />
          </div>
          <h2>Belum ada sesi tersimpan.</h2>
          <p>
            Mulai sesi demo atau langsung lalu akhiri — transkrip dan setiap jawaban akan disimpan di
            sini secara otomatis. Sesi juga disimpan saat Anda masih dalam panggilan.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => onNavigate('live')}>
            <PlayIcon size={14} /> Ke Copilot langsung
          </button>
        </div>
      ) : (
        <div className="history-layout">
          <section className="card history-list-panel" aria-label="Sesi tersimpan">
            <div className="history-search">
              <SearchIcon size={15} />
              <input
                className="history-search-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari sesi…"
                aria-label="Cari sesi"
              />
            </div>
            <div className="history-list">
              {filtered.length === 0 ? (
                <div className="history-list-empty">Tidak ada sesi yang cocok dengan “{query.trim()}”.</div>
              ) : (
                filtered.map((session) => (
                  <button
                    key={session.id}
                    type="button"
                    className={cx('history-item', session.id === selectedId && 'active')}
                    onClick={() => setSelectedId(session.id)}
                  >
                    <span className="history-item-top">
                      <span className={cx('history-mode', `mode-${session.mode}`)}>
                        {session.mode === 'demo' ? 'Demo' : 'Langsung'}
                      </span>
                      <span className="history-item-date">{formatDateTime(session.startedAt)}</span>
                    </span>
                    <span className="history-item-title">{session.title}</span>
                    <span className="history-item-meta">
                      {session.role} · {formatDuration(session.durationSec)} · {session.qaCount}{' '}
                      jawaban
                    </span>
                  </button>
                ))
              )}
            </div>
          </section>

          <section className="card history-detail" aria-label="Detail sesi">
            {detailLoading && !detail ? (
              <div className="history-detail-empty">Memuat sesi…</div>
            ) : !detail ? (
              <div className="history-detail-empty">
                <FileTextIcon size={22} />
                <span>Pilih sesi untuk melihat transkrip dan jawabannya.</span>
              </div>
            ) : (
              <>
                <div className="history-detail-head">
                  <div className="history-detail-copy">
                    <div className="eyebrow">Sesi · {detail.role}</div>
                    <h2 className="history-detail-title">{detail.title}</h2>
                    <div className="history-detail-meta">
                      <span>{formatDateTime(detail.startedAt)}</span>
                      <span className="meta-dot" />
                      <span>{detailDuration}</span>
                      <span className="meta-dot" />
                      <span>{detail.providerLabel}</span>
                      <span className="meta-dot" />
                      <span>{detail.qa.length} tanya-jawab</span>
                    </div>
                  </div>
                  <div className="history-detail-actions">
                    <button
                      type="button"
                      className="btn btn-soft btn-sm"
                      onClick={() => void handleCopy()}
                    >
                      {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}{' '}
                      {copied ? 'Tersalin' : 'Salin transkrip'}
                    </button>
                    {confirmDelete ? (
                      <span className="history-confirm">
                        <span>Hapus permanen?</span>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => void handleDelete()}
                        >
                          Hapus
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setConfirmDelete(false)}
                        >
                          Batal
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setConfirmDelete(true)}
                      >
                        <TrashIcon size={14} /> Hapus
                      </button>
                    )}
                  </div>
                </div>

                <div className="history-detail-body">
                  <div className="history-section-head">
                    <span className="eyebrow">Pertanyaan &amp; jawaban</span>
                    <span className="count-chip">{detail.qa.length}</span>
                  </div>
                  {detail.qa.length === 0 ? (
                    <div className="history-placeholder">
                      Tidak ada jawaban yang dihasilkan dalam sesi ini.
                    </div>
                  ) : (
                    <div className="history-qa-list">
                      {detail.qa.map((qa, index) => (
                        <article key={qa.id} className="history-qa">
                          <div className="history-qa-head">
                            <span className="item-index">{String(index + 1).padStart(2, '0')}</span>
                            <h3 className="history-qa-question">{qa.question}</h3>
                          </div>
                          <div className="history-qa-tags">
                            <span className="chip">{SOURCE_LABEL[qa.source]}</span>
                            {qa.coding ? <span className="chip chip-coral">Koding</span> : null}
                          </div>
                          {qa.answer.trim() ? (
                            <div className="history-qa-answer">
                              <RichText text={qa.answer} />
                            </div>
                          ) : (
                            <div className="history-placeholder">Jawaban lengkap tidak tersimpan.</div>
                          )}
                          {qa.glance.trim() ? (
                            <details className="history-qa-glance">
                              <summary>Poin kilasan</summary>
                              <GlanceCues text={qa.glance} size="md" />
                            </details>
                          ) : null}
                        </article>
                      ))}
                    </div>
                  )}

                  <div className="history-section-head">
                    <span className="eyebrow">Transkrip</span>
                    <span className="count-chip">{detail.transcript.length}</span>
                  </div>
                  {detail.transcript.length === 0 ? (
                    <div className="history-placeholder">
                      Tidak ada transkrip yang direkam untuk sesi ini.
                    </div>
                  ) : (
                    <div className="history-transcript">
                      {detail.transcript.map((entry) => (
                        <div key={entry.id} className={cx('history-tline', `speaker-${entry.speaker}`)}>
                          <span className="history-tline-time">
                            {formatClock(Math.max(0, Math.floor((entry.ts - detail.startedAt) / 1000)))}
                          </span>
                          <span className="history-tline-tag">{speakerLabel(entry.speaker)}</span>
                          <span className="history-tline-text">{entry.text}</span>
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
        <div className="history-foot">
          <span className="field-hint">
            {query.trim()
              ? `Menampilkan ${filtered.length} dari ${summaries.length} sesi`
              : `${summaries.length} sesi tersimpan secara lokal di folder data Podium Anda`}
            {filtered.length > 0 && filtered[0] ? ` · terbaru: ${truncate(filtered[0].title, 48)}` : ''}
          </span>
          <button type="button" className="link-btn" onClick={() => onNavigate('live')}>
            Sesi baru <ArrowRightIcon size={13} />
          </button>
        </div>
      ) : null}
    </div>
  )
}
