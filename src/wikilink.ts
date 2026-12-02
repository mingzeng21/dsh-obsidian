import { parser } from '@lezer/markdown'
import { normalizeVaultPath } from './vault-path.js'
import { foldCase } from './case-fold.js'

// Offsets refer to the original Markdown, including CRLF and table escapes.
export interface WikiTarget { target: string; from: number; to: number }

export function* wikiTargets(content: string): Generator<WikiTarget> {
  if (!content.includes('[[')) return
  const ignored: { from: number; to: number }[] = []
  parser.parse(content).iterate({
    enter(node) {
      if (['CodeBlock', 'FencedCode', 'InlineCode', 'Comment', 'CommentBlock'].includes(node.name)) {
        ignored.push({ from: node.from, to: node.to })
        return false
      }
    },
  })
  const tokens = /%%|\[\[([^\[\]\r\n|#]+?)(?:#[^\[\]\r\n|]*)?(?:\\?\|[^\[\]\r\n]*)?\]\]/g
  let range = 0
  let comment = false
  for (const match of content.matchAll(tokens)) {
    const start = match.index
    while (range < ignored.length && ignored[range].to <= start) range++
    if (range < ignored.length && ignored[range].from < start + match[0].length) continue
    let backslashes = 0
    while (content[start - backslashes - 1] === '\\') backslashes++
    if (backslashes % 2) continue
    if (match[0] === '%%') {
      comment = !comment
      continue
    }
    const target = match[1].trim()
    if (comment || !target) continue
    const from = start + 2 + match[1].indexOf(target)
    yield { target, from, to: from + target.length }
  }
}

export function extractLinkTargets(content: string): string[] {
  return [...new Set(Array.from(wikiTargets(content), link => link.target))]
}

export function noteTitleFromPath(filePath: string): string {
  const base = filePath.split(/[\\/]/).pop() ?? filePath
  return base.replace(/\.md$/i, '')
}

export function normalizeNotePath(p: string): string {
  return normalizeVaultPath(p)
}

export function stripMd(p: string): string {
  return normalizeNotePath(p).replace(/\.md$/i, '')
}

export function sameNotePath(a: string, b: string): boolean {
  return notePathKey(normalizeNotePath(a)) === notePathKey(normalizeNotePath(b))
}

function notePathKey(p: string): string {
  return process.platform === 'win32' ? foldCase(p) : p
}

export type LinkResolver = (target: string) => string | null

export function createLinkResolver(notePaths: string[]): LinkResolver {
  const pathsBySuffix = new Map<string, string | null>()
  for (const notePath of notePaths) {
    const candidate = stripMd(notePath)
    const key = notePathKey(candidate)
    // Full paths and shorter suffixes share the same ambiguity rules.
    for (let start = 0; ; ) {
      const suffix = key.slice(start)
      pathsBySuffix.set(suffix, pathsBySuffix.has(suffix) ? null : candidate)
      const slash = key.indexOf('/', start)
      if (slash === -1) break
      start = slash + 1
    }
  }
  return (target) => pathsBySuffix.get(notePathKey(stripMd(target))) ?? null
}
