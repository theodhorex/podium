import type { ReactElement, ReactNode } from 'react'

function renderInline(text: string, prefix: string): ReactNode[] {
  const nodes: ReactNode[] = []
  const re = /(`[^`]+`|\*\*[^*]+\*\*)/g
  let last = 0
  let match: RegExpExecArray | null
  let i = 0
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index))
    const token = match[0]
    if (token.startsWith('`')) {
      nodes.push(
        <code
          key={`${prefix}-ic-${i++}`}
          className="rounded-[4px] border border-line bg-white/[0.045] px-1.5 py-0.5 font-mono text-[0.86em] text-accent-strong"
        >
          {token.slice(1, -1)}
        </code>
      )
    } else {
      nodes.push(
        <strong key={`${prefix}-b-${i++}`} className="font-semibold text-paper">
          {token.slice(2, -2)}
        </strong>
      )
    }
    last = match.index + token.length
  }
  if (last < text.length) nodes.push(text.slice(last))
  return nodes
}

const LABEL_RE = /^[A-Z][A-Z0-9 &/().,+-]{1,28}:?$/
const LIST_RE = /^\s*(?:[-*•]|\d+[.)])\s+/

export function RichText({ text }: { text: string }): ReactElement | null {
  if (!text) return null
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  const blocks: ReactElement[] = []
  let i = 0
  let key = 0
  let inCode = false
  let codeLang = ''
  let codeLines: string[] = []
  let paragraph: string[] = []
  let listItems: string[] = []
  let listOrdered = false

  const flushParagraph = (): void => {
    if (!paragraph.length) return
    const k = key++
    blocks.push(
      <p key={`p-${k}`} className="m-0">
        {renderInline(paragraph.join(' '), `p${k}`)}
      </p>
    )
    paragraph = []
  }
  const flushList = (): void => {
    if (!listItems.length) return
    const k = key++
    const items = listItems.map((item, idx) => (
      <li key={`li-${k}-${idx}`} className="pl-0.5">
        {renderInline(item, `li${k}-${idx}`)}
      </li>
    ))
    blocks.push(
      listOrdered ? (
        <ol key={`list-${k}`} className="m-0 flex list-decimal flex-col gap-1.5 pl-5 marker:font-mono marker:text-[11px] marker:text-accent">
          {items}
        </ol>
      ) : (
        <ul key={`list-${k}`} className="m-0 flex list-disc flex-col gap-1.5 pl-5 marker:text-accent">
          {items}
        </ul>
      )
    )
    listItems = []
  }
  const flushCode = (): void => {
    const k = key++
    blocks.push(
      <pre
        key={`code-${k}`}
        className="m-0 overflow-x-auto rounded-[12px] border border-line bg-ink-950 p-4 font-mono text-[12px] leading-relaxed text-paper-2"
        data-lang={codeLang}
      >
        <code>{codeLines.join('\n')}</code>
      </pre>
    )
    codeLines = []
    codeLang = ''
  }

  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    if (inCode) {
      if (trimmed.startsWith('```')) {
        inCode = false
        flushCode()
      } else {
        codeLines.push(line)
      }
      i += 1
      continue
    }

    if (trimmed.startsWith('```')) {
      flushParagraph()
      flushList()
      inCode = true
      codeLang = trimmed.slice(3).trim()
      i += 1
      continue
    }

    if (!trimmed) {
      flushParagraph()
      flushList()
      i += 1
      continue
    }

    if (LABEL_RE.test(trimmed) && !LIST_RE.test(line)) {
      flushParagraph()
      flushList()
      blocks.push(
        <div
          key={`label-${key++}`}
          className="mt-1 font-mono text-[10px] font-medium tracking-[0.13em] text-accent-strong uppercase"
        >
          {trimmed.replace(/:$/, '')}
        </div>
      )
      i += 1
      continue
    }

    if (LIST_RE.test(line)) {
      flushParagraph()
      const ordered = /^\s*\d+[.)]\s+/.test(line)
      if (listItems.length && ordered !== listOrdered) flushList()
      listOrdered = ordered
      listItems.push(line.replace(LIST_RE, '').trim())
      i += 1
      continue
    }

    flushList()
    paragraph.push(trimmed)
    i += 1
  }

  // Tolerate an unterminated code fence while an answer is still streaming.
  if (inCode) flushCode()
  flushParagraph()
  flushList()

  return <div className="flex flex-col gap-2.5 text-[13.5px] leading-[1.7] text-paper-2">{blocks}</div>
}
