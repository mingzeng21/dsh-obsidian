import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { addCanvasItem, editCanvasDocument, validateVaultDocument } from './vault-document.js'
import { mkdir, readFile, writeFile, rename, realpath, rm, stat } from 'node:fs/promises'
import { parseFrontmatter, setFrontmatterProperty, deleteFrontmatterProperty } from './frontmatter.js'
import { extractTags } from './tags.js'
import { createLinkResolver, wikiTargets, noteTitleFromPath, sameNotePath, stripMd } from './wikilink.js'
import { rewriteNoteLinks } from './link-update.js'
import { renameAcrossDevices } from './rename.js'
import { searchVault, walkVaultFiles, type SearchOptions } from './search.js'
import { guardPath, normalizeVaultPath } from './vault-path.js'
import type {
  VaultAccess, NoteRef, SearchHit, Backlink, ReadResult,
  FrontmatterData, WriteResult, AppendResult, MoveResult, DeleteResult, TagRef,
} from './access.js'
import type { JsonValue } from './json-value.js'

// Multiple agents can edit different items in the same canvas simultaneously.
const canvasWrites = new Map<string, Promise<unknown>>()
async function withCanvasWrite<T>(abs: string, action: () => Promise<T>): Promise<T> {
  if (path.extname(abs).toLowerCase() !== '.canvas') return action()
  const key = process.platform === 'win32' ? abs.toLowerCase() : abs
  const current = (canvasWrites.get(key) ?? Promise.resolve()).catch(() => {}).then(action)
  canvasWrites.set(key, current)
  try { return await current } finally {
    if (canvasWrites.get(key) === current) canvasWrites.delete(key)
  }
}

export class FsAccess implements VaultAccess {
  private deleteCounter = 0
  constructor(readonly vaultRoot: string, readonly excludeDirs: string[]) {}

  async list(dir?: string, limit = 200, ext = 'md'): Promise<NoteRef[]> {
    const base = dir ? guardPath(this.vaultRoot, dir) : this.vaultRoot
    const files = await walkVaultFiles(base, this.excludeDirs, ext)
    files.sort()
    return files.slice(0, limit).map((file) => ({
      path: normalizeVaultPath(path.relative(this.vaultRoot, file)),
      title: noteTitleFromPath(file),
    }))
  }

  search(query: string, opts?: SearchOptions, signal?: AbortSignal): Promise<SearchHit[]> {
    return searchVault(this.vaultRoot, this.excludeDirs, query, opts, signal)
  }

  async read(filePath: string): Promise<ReadResult> {
    const abs = guardPath(this.vaultRoot, filePath)
    const content = await readFile(abs, 'utf8')
    const { data } = parseFrontmatter(content)
    return {
      path: normalizeVaultPath(path.relative(this.vaultRoot, abs)),
      title: noteTitleFromPath(filePath),
      frontmatter: data,
      content,
    }
  }

  async frontmatter(filePath: string): Promise<FrontmatterData> {
    const abs = guardPath(this.vaultRoot, filePath)
    const content = await readFile(abs, 'utf8')
    const { data, raw } = parseFrontmatter(content)
    return { path: normalizeVaultPath(path.relative(this.vaultRoot, abs)), data, raw }
  }

  async backlinks(notePath: string, signal?: AbortSignal): Promise<Backlink[]> {
    const targetAbs = guardPath(this.vaultRoot, notePath)
    const files = await walkVaultFiles(this.vaultRoot, this.excludeDirs, 'md', signal)
    const resolveLink = createLinkResolver(files.map((file) => path.relative(this.vaultRoot, file)))
    const targetPath = normalizeVaultPath(path.relative(this.vaultRoot, targetAbs))
    const target = stripMd(targetPath)
    const out: Backlink[] = []
    for (const file of files) {
      const content = await readFile(file, { encoding: 'utf8', signal })
      let snippet: string | undefined
      for (const link of wikiTargets(content)) {
        const resolved = resolveLink(link.target)
        if (!resolved || !sameNotePath(resolved, target)) continue
        const end = content.indexOf('\n', link.to)
        snippet = content.slice(content.lastIndexOf('\n', link.from) + 1, end < 0 ? content.length : end).trim()
        break
      }
      if (snippet === undefined) continue
      out.push({
        path: normalizeVaultPath(path.relative(this.vaultRoot, file)),
        title: noteTitleFromPath(file),
        snippet,
      })
    }
    return out
  }

  addCanvasItem(filePath: string, kind: 'node' | 'edge', item: JsonValue) {
    return this.updateCanvas(filePath, content => addCanvasItem(content, kind, item))
  }

  editCanvas(filePath: string, id: string, changes: JsonValue) {
    return this.updateCanvas(filePath, content => ({ id, content: editCanvasDocument(content, id, changes) }))
  }

  private async updateCanvas(filePath: string, change: (content: string) => { id: string; content: string }) {
    const abs = guardPath(this.vaultRoot, filePath)
    if (path.extname(abs).toLowerCase() !== '.canvas') throw new Error('Expected a .canvas file')
    return withCanvasWrite(abs, async () => {
      const before = await readFile(abs, 'utf8')
      const { id, content } = change(before)
      await this.atomicWrite(abs, content, before)
      return { path: normalizeVaultPath(path.relative(this.vaultRoot, abs)), id }
    })
  }

  async write(filePath: string, content: string): Promise<WriteResult> {
    const abs = guardPath(this.vaultRoot, filePath)
    validateVaultDocument(abs, content)
    return withCanvasWrite(abs, async () => {
      const existed = await this.exists(abs)
      await this.atomicWrite(abs, content)
      return { path: normalizeVaultPath(path.relative(this.vaultRoot, abs)), created: !existed }
    })
  }

  async append(filePath: string, content: string): Promise<AppendResult> {
    const abs = guardPath(this.vaultRoot, filePath)
    const existing = (await this.exists(abs)) ? await readFile(abs, 'utf8') : ''
    const separator = existing && !existing.endsWith('\n') ? '\n' : ''
    await this.atomicWrite(abs, existing + separator + content)
    return { path: normalizeVaultPath(path.relative(this.vaultRoot, abs)) }
  }

  async move(from: string, to: string): Promise<MoveResult> {
    const normalizedFrom = normalizeVaultPath(from)
    const normalizedTo = normalizeVaultPath(to)
    const fromAbs = guardPath(this.vaultRoot, normalizedFrom)
    const toAbs = guardPath(this.vaultRoot, normalizedTo)
    const canonicalFrom = normalizeVaultPath(path.relative(this.vaultRoot, fromAbs))
    const canonicalTo = normalizeVaultPath(path.relative(this.vaultRoot, toAbs))
    if (await this.exists(toAbs) && (await realpath(fromAbs)) !== (await realpath(toAbs))) {
      throw new Error(`Move destination already exists: ${canonicalTo}`)
    }
    const notePaths = (await walkVaultFiles(this.vaultRoot, this.excludeDirs, 'md'))
      .map((f) => path.relative(this.vaultRoot, f))
    const resolveLink = createLinkResolver(notePaths)
    const destinationResolver = createLinkResolver(notePaths.map(p => sameNotePath(p, canonicalFrom) ? canonicalTo : p))
    await mkdir(path.dirname(toAbs), { recursive: true })
    await renameAcrossDevices(fromAbs, toAbs)
    let linksUpdated = false
    for (const file of await walkVaultFiles(this.vaultRoot, this.excludeDirs, 'md')) {
      const content = await readFile(file, 'utf8')
      const { content: next, changed } = rewriteNoteLinks(content, canonicalFrom, canonicalTo, resolveLink, destinationResolver)
      if (changed) {
        await this.atomicWrite(file, next)
        linksUpdated = true
      }
    }
    return { from: canonicalFrom, to: canonicalTo, linksUpdated }
  }

  async delete(filePath: string): Promise<DeleteResult> {
    const abs = guardPath(this.vaultRoot, filePath)
    const rel = normalizeVaultPath(path.relative(this.vaultRoot, abs))
    const trashDir = path.join(this.vaultRoot, '.trash')
    await mkdir(trashDir, { recursive: true })
    let target = path.join(trashDir, rel)
    if (await this.exists(target)) {
      const ext = path.extname(rel)
      const stem = ext ? rel.slice(0, -ext.length) : rel
      target = path.join(trashDir, `${stem}.${Date.now()}.${++this.deleteCounter}${ext}`)
    }
    await mkdir(path.dirname(target), { recursive: true })
    await renameAcrossDevices(abs, target)
    return { path: rel, trashedTo: normalizeVaultPath(path.relative(this.vaultRoot, target)) }
  }

  async setProperty(filePath: string, key: string, value: JsonValue): Promise<FrontmatterData> {
    const abs = guardPath(this.vaultRoot, filePath)
    const content = await readFile(abs, 'utf8')
    await this.atomicWrite(abs, setFrontmatterProperty(content, key, value))
    return this.verifiedProperty(filePath, key, value)
  }

  async deleteProperty(filePath: string, key: string): Promise<FrontmatterData> {
    const abs = guardPath(this.vaultRoot, filePath)
    const content = await readFile(abs, 'utf8')
    await this.atomicWrite(abs, deleteFrontmatterProperty(content, key))
    return this.verifiedProperty(filePath, key)
  }

  protected async verifiedProperty(filePath: string, key: string, expected?: JsonValue): Promise<FrontmatterData> {
    const result = await this.frontmatter(filePath)
    const data = result.data
    if (data === null && result.raw !== null) throw new Error(`Invalid frontmatter in ${filePath}`)
    const present = data !== null && typeof data === 'object' && !Array.isArray(data) && Object.hasOwn(data, key)
    if (expected === undefined ? !present : present && isDeepStrictEqual(data[key], expected)) return result
    throw new Error(`Property ${key} in ${filePath} did not match the requested change on disk`)
  }

  async listTags(opts?: { dir?: string }, signal?: AbortSignal): Promise<TagRef[]> {
    const base = opts?.dir ? guardPath(this.vaultRoot, opts.dir) : this.vaultRoot
    const files = await walkVaultFiles(base, this.excludeDirs, 'md', signal)
    const counts = new Map<string, number>()
    for (const file of files) {
      const content = await readFile(file, { encoding: 'utf8', signal })
      for (const tag of extractTags(content)) counts.set(tag, (counts.get(tag) ?? 0) + 1)
    }
    return [...counts.entries()]
      .map(([tag, count]) => ({ tag: `#${tag}`, count }))
      .sort((a, b) => a.tag.localeCompare(b.tag))
  }

  private async exists(p: string): Promise<boolean> {
    try { await stat(p); return true } catch { return false }
  }

  private async atomicWrite(abs: string, content: string, expected?: string): Promise<void> {
    await mkdir(path.dirname(abs), { recursive: true })
    const tmp = path.join(path.dirname(abs), `.${path.basename(abs)}.${randomUUID()}.tmp`)
    await writeFile(tmp, content, 'utf8')
    try {
      if (expected !== undefined && await readFile(abs, 'utf8') !== expected) throw new Error('Canvas changed on disk. Retry the edit.')
      await rename(tmp, abs)
    } finally {
      await rm(tmp, { force: true })
    }
  }
}
