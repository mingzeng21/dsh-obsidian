import { mkdtemp, mkdir, writeFile, readFile, rm, readdir } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, it, expect } from 'vitest'
import { FsAccess } from '../src/fs-access.js'

let tmp: string
afterEach(async () => { if (tmp) await rm(tmp, { recursive: true, force: true }) })

async function makeVault(): Promise<string> {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'vault-'))
  await mkdir(path.join(tmp, 'notes'), { recursive: true })
  await writeFile(path.join(tmp, 'notes', 'one.md'), '---\ntitle: One\n---\nBody one\n\nSee [[two]].\n')
  await writeFile(path.join(tmp, 'notes', 'two.md'), '# Two\n\nLinks to [[one]].\n')
  return tmp
}

describe('FsAccess', () => {
  it('lists notes sorted by path', async () => {
    const a = new FsAccess(await makeVault(), ['.obsidian', '.git', '.trash'])
    expect(await a.list()).toEqual([
      { path: 'notes/one.md', title: 'one' },
      { path: 'notes/two.md', title: 'two' },
    ])
  })

  it('reads a note with parsed frontmatter', async () => {
    const a = new FsAccess(await makeVault(), [])
    const r = await a.read('notes/one.md')
    expect(r.title).toBe('one')
    expect(r.frontmatter).toEqual({ title: 'One' })
    expect(r.content).toContain('Body one')
  })

  it('accepts Windows separators in public path inputs', async () => {
    const a = new FsAccess(await makeVault(), [])
    const r = await a.read('notes\\one.md')
    expect(r.path).toBe('notes/one.md')
  })

  it('finds backlinks', async () => {
    const a = new FsAccess(await makeVault(), [])
    const backlinks = await a.backlinks('notes/one.md')
    expect(backlinks).toHaveLength(1)
    expect(backlinks[0].path).toBe('notes/two.md')
  })

  it('does not count an ambiguous basename link as a backlink', async () => {
    const a = new FsAccess(await makeVault(), [])
    await a.write('a/Foo.md', '# Foo A\n')
    await a.write('b/Foo.md', '# Foo B\n')
    await a.write('x.md', 'links [[Foo]]\n')
    expect(await a.backlinks('a/Foo.md')).toHaveLength(0)
  })

  it('uses the live table link for the backlink snippet and for the move', async () => {
    const access = new FsAccess(await makeVault(), [])
    await access.write('Review.md', '# Review')
    const prefix = ['`[[Review]]`', '', '~~~', '[[Review]]', '~~~', '', '| Note |', '| --- |'].join('\r\n') + '\r\n'
    const row = '| [[Review\\|Open]] |'
    await access.write('index.md', prefix + row)
    await access.write('other/Final.md', '# Different file')
    expect(await access.backlinks('Review.md')).toEqual([{ path: 'index.md', title: 'index', snippet: row }])
    await access.move('Review.md', 'out/Final.md')
    expect((await access.read('index.md')).content).toBe(prefix + '| [[out/Final\\|Open]] |')
    expect((await access.backlinks('out/Final.md'))[0].snippet).toBe('| [[out/Final\\|Open]] |')
  })

  it('preserves both notes if a move destination already exists', async () => {
    const access = new FsAccess(await makeVault(), [])
    await expect(access.move('notes/one.md', 'notes/two.md')).rejects.toThrow(/already exists/)
    expect((await access.read('notes/one.md')).content).toContain('Body one')
    expect((await access.read('notes/two.md')).content).toContain('# Two')
  })

  it('counts an unambiguous path link as a backlink', async () => {
    const a = new FsAccess(await makeVault(), [])
    await a.write('a/Foo.md', '# Foo A\n')
    await a.write('b/Foo.md', '# Foo B\n')
    await a.write('x.md', 'links [[a/Foo]]\n')
    expect((await a.backlinks('a/Foo.md')).map((b) => b.path)).toContain('x.md')
  })

  it('leaves a path link ambiguous when both an exact match and a suffix match exist', async () => {
    const access = new FsAccess(await makeVault(), [])
    await access.write('a/Foo.md', '# Foo A\n')
    await access.write('nested/a/Foo.md', '# Foo B\n')
    await access.write('source.md', 'See [[a/Foo#section|Alias]].\n')
    expect(await access.backlinks('a/Foo.md')).toEqual([])
    expect(await access.backlinks('nested/a/Foo.md')).toEqual([])
  })

  it('finds backlinks in a vault of 5,000 notes with 20 links each', async () => {
    const access = new FsAccess(await makeVault(), [])
    const folder = path.join(tmp, 'references')
    await mkdir(folder)
    const content = Array.from({ length: 20 }, (_, i) => `[[Reference ${i}]]`).join(' ')
    for (let start = 0; start < 4998; start += 64) {
      const size = Math.min(64, 4998 - start)
      await Promise.all(Array.from({ length: size }, (_, i) =>
        writeFile(path.join(folder, `Reference ${start + i}.md`), content)))
    }
    const start = performance.now()
    const backlinks = await access.backlinks('notes/one.md')
    expect(backlinks.map((b) => b.path)).toEqual(['notes/two.md'])
    expect(performance.now() - start).toBeLessThan(10_000)
  }, 20_000)

  it('finds an aliased backlink for a nested Unicode path', async () => {
    const access = new FsAccess(await makeVault(), [])
    const target = '书籍笔记/01-创伤与解离/创伤心理学-拆解/00-全书概览.md'
    await access.write(target, '# 全书概览\n')
    await access.write('source.md', `参见 [[${target.replace(/\.md$/, '')}|别名]]\n`)

    const windowsTarget = target.replaceAll('/', '\\')
    const expected = {
      path: 'source.md',
      title: 'source',
      snippet: `参见 [[${target.replace(/\.md$/, '')}|别名]]`,
    }
    expect(await access.backlinks(target)).toEqual([expected])
    expect(await access.backlinks(windowsTarget)).toEqual([expected])
  })

  it('matches Windows note identity and snippets without case sensitivity', async () => {
    if (process.platform !== 'win32') return
    const access = new FsAccess(await makeVault(), [])
    await access.write('Folder/Note.MD', '# Note\n')
    await access.write('source.md', 'See [[Note]]\r\n')
    expect(await access.backlinks('folder\\note.md')).toEqual([{
      path: 'source.md',
      title: 'source',
      snippet: 'See [[Note]]',
    }])
  })

  it('writes a new note and reports created', async () => {
    const a = new FsAccess(await makeVault(), [])
    const w = await a.write('notes/three.md', 'hello')
    expect(w.created).toBe(true)
    expect(await readFile(path.join(tmp, 'notes', 'three.md'), 'utf8')).toBe('hello')
  })

  it('appends to an existing note', async () => {
    const a = new FsAccess(await makeVault(), [])
    await a.append('notes/two.md', 'appended')
    expect(await readFile(path.join(tmp, 'notes', 'two.md'), 'utf8')).toContain('appended')
  })

  it('leaves no temp files behind after write', async () => {
    const a = new FsAccess(await makeVault(), [])
    await a.write('notes/new.md', 'hello')
    const entries = await readdir(path.join(tmp, 'notes'))
    expect(entries).toContain('new.md')
    expect(entries.filter((e) => e.includes('.tmp'))).toHaveLength(0)
  })

  it('moves a note without updating links', async () => {
    const a = new FsAccess(await makeVault(), [])
    const m = await a.move('notes/two.md', 'archive/two.md')
    expect(m.linksUpdated).toBe(false)
    expect(await readFile(path.join(tmp, 'archive', 'two.md'), 'utf8')).toContain('# Two')
  })

  it('moves a note and updates links when the basename changes', async () => {
    const a = new FsAccess(await makeVault(), [])
    const m = await a.move('notes/two.md', 'notes/renamed.md')
    expect(m.linksUpdated).toBe(true)
    expect(await readFile(path.join(tmp, 'notes', 'one.md'), 'utf8')).toContain('[[renamed]]')
  })

  it('moves with Windows separators and updates wikilinks', async () => {
    const a = new FsAccess(await makeVault(), [])
    const m = await a.move('notes\\two.md', 'notes\\renamed.md')
    expect(m).toEqual({ from: 'notes/two.md', to: 'notes/renamed.md', linksUpdated: true })
    expect(await readFile(path.join(tmp, 'notes', 'one.md'), 'utf8')).toContain('[[renamed]]')
  })

  it('canonicalizes dot segments before rewriting links', async () => {
    const a = new FsAccess(await makeVault(), [])
    const m = await a.move('./notes/../notes/two.md', './archive/../notes/renamed.md')
    expect(m).toEqual({ from: 'notes/two.md', to: 'notes/renamed.md', linksUpdated: true })
    expect(await readFile(path.join(tmp, 'notes', 'one.md'), 'utf8')).toContain('[[renamed]]')
  })

  it('leaves no temp files behind after a link-updating move', async () => {
    const a = new FsAccess(await makeVault(), [])
    const m = await a.move('notes/two.md', 'notes/renamed.md')
    expect(m.linksUpdated).toBe(true)
    const entries = await readdir(path.join(tmp, 'notes'))
    expect(entries.filter((e) => e.includes('.tmp'))).toHaveLength(0)
  })

  it('moves a note into .trash on delete', async () => {
    const a = new FsAccess(await makeVault(), [])
    const d = await a.delete('notes/two.md')
    expect(d.trashedTo).toBe('.trash/notes/two.md')
    expect(await readFile(path.join(tmp, '.trash', 'notes', 'two.md'), 'utf8')).toContain('# Two')
  })

  it('does not overwrite an existing trash entry', async () => {
    const a = new FsAccess(await makeVault(), [])
    const d1 = await a.delete('notes/two.md')
    await a.write('notes/two.md', 'new content')
    const d2 = await a.delete('notes/two.md')
    expect(d2.trashedTo).not.toBe(d1.trashedTo)
  })

  it('rejects a path escaping the vault', async () => {
    const a = new FsAccess(await makeVault(), [])
    await expect(a.read('../secret.md')).rejects.toThrow(/escapes/)
    await expect(a.backlinks('../secret.md')).rejects.toThrow(/escapes/)
  })

  it('sets and deletes a frontmatter property', async () => {
    const a = new FsAccess(await makeVault(), [])
    await a.setProperty('notes/one.md', 'status', 'done')
    const after = await a.read('notes/one.md')
    expect(after.frontmatter).toMatchObject({ title: 'One', status: 'done' })
    await a.deleteProperty('notes/one.md', 'status')
    const afterDel = await a.read('notes/one.md')
    expect(afterDel.frontmatter).toEqual({ title: 'One' })
  })

  it('lists tags with counts', async () => {
    const a = new FsAccess(await makeVault(), [])
    await a.write('notes/tagged.md', '---\ntags: [a, b]\n---\nsee #a')
    await a.write('notes/tagged2.md', '---\ntags: a\n---\nbody')
    const tags = await a.listTags()
    expect(tags).toEqual(expect.arrayContaining([{ tag: '#a', count: 2 }, { tag: '#b', count: 1 }]))
  })
})
