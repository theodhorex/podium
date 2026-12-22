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
        <code key={`${prefix}-ic-${i++}`} className="inline-code">
          {token.slice(1, -1)}
        </code>
      )
    } else {
      nodes.push(<strong key={`${prefix}-b-${i++}`}>{token.slice(2, -2)}</strong>)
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
      <p key={`p-${k}`} className="rt-p">
        {renderInline(paragraph.join(' '), `p${k}`)}
      </p>
    )
    paragraph = []
  }
  const flushList = (): void => {
    if (!listItems.length) return
    const k = key++
    const items = listItems.map((item, idx) => (
      <li key={`li-${k}-${idx}`}>{renderInline(item, `li${k}-${idx}`)}</li>
    ))
    blocks.push(
      listOrdered ? (
        <ol key={`list-${k}`} className="rt-list">
          {items}
        </ol>
      ) : (
        <ul key={`list-${k}`} className="rt-list">
          {items}
        </ul>
      )
    )
    listItems = []
  }
  const flushCode = (): void => {
    const k = key++
    blocks.push(
      <pre key={`code-${k}`} className="code-block" data-lang={codeLang}>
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
        <div key={`label-${key++}`} className="rt-label">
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

  return <div className="rich-text">{blocks}</div>
}
