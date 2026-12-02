import { noteTitleFromPath, sameNotePath, stripMd, wikiTargets, type LinkResolver } from './wikilink.js'
import { normalizeVaultPath } from './vault-path.js'

export interface LinkRewriteResult {
  content: string
  changed: boolean
}

export function rewriteNoteLinks(content: string, from: string, to: string, resolveLink: LinkResolver, destinationResolver?: LinkResolver): LinkRewriteResult {
  const normalizedFrom = normalizeVaultPath(from)
  const normalizedTo = normalizeVaultPath(to)
  const fromBase = noteTitleFromPath(normalizedFrom)
  const toBase = noteTitleFromPath(normalizedTo)
  const fromPath = stripMd(normalizedFrom)
  const toPath = stripMd(normalizedTo)
  const parts: string[] = []
  let last = 0
  for (const { target, from: start, to: end } of wikiTargets(content)) {
    const resolved = resolveLink(target)
    if (!resolved || !sameNotePath(resolved, fromPath)) continue
    const short = sameNotePath(stripMd(target), fromBase) && (!destinationResolver || destinationResolver(toBase) === toPath)
    let replacement = short ? toBase : toPath
    if (/\.md$/i.test(target) && /\.md$/i.test(normalizedTo)) replacement += normalizedTo.slice(-3)
    if (replacement === target) continue
    parts.push(content.slice(last, start), replacement)
    last = end
  }
  return { content: last ? parts.join('') + content.slice(last) : content, changed: last > 0 }
}
