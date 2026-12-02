import { mkdtemp, mkdir, readFile, rename, writeFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { CliAccess } from '../src/cli-access.js'
import { registerTools } from '../src/tools.js'
import type { Context } from '@deepseek-ai/cordis'

vi.mock('../src/spawn.js', () => ({ run: vi.fn() }))
import { run } from '../src/spawn.js'

let tmp: string
let access: CliAccess
const note = 'notes/one.md'
const ok = (stdout: string) => ({ stdout, stderr: '' })
beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'vault-'))
  await mkdir(path.join(tmp, 'notes'))
  await writeFile(path.join(tmp, note), '---\ntitle: One\n---\nBody\n')
  access = new CliAccess(tmp, [])
  vi.mocked(run).mockReset().mockResolvedValueOnce(ok(tmp))
})
afterEach(async () => { await rm(tmp, { recursive: true, force: true }) })

describe('CliAccess', () => {
  it('verifies the CLI set on the selected vault and the canonical path', async () => {
    vi.mocked(run).mockImplementationOnce(async () => {
      await writeFile(path.join(tmp, note), '---\nscore: 7\n---\nBody')
      return ok('Set score: 7')
    })
    const result = await access.setProperty('notes\\one.md', 'score', 7)
    expect(result.data).toEqual({ score: 7 })
    expect(run).toHaveBeenLastCalledWith('obsidian', [`vault=${path.basename(tmp)}`, 'property:set', 'value=7', 'type=number', 'name=score', 'path=notes/one.md'], expect.objectContaining({ cwd: tmp }))
  })

  it('reports exit-zero error output and preserves the document', async () => {
    vi.mocked(run).mockResolvedValueOnce(ok('Error: file is locked'))
    await expect(access.setProperty(note, 'title', 'Two')).rejects.toThrow('file is locked')
    expect((await access.frontmatter(note)).data).toEqual({ title: 'One' })
  })

  it.each([['set', 'true'], ['delete', undefined]])('refuses an unapplied %s', async (kind) => {
    vi.mocked(run).mockResolvedValueOnce(ok('OK'))
    await expect(kind === 'set' ? access.setProperty(note, 'title', true) : access.deleteProperty(note, 'title')).rejects.toThrow(/did not match/)
  })

  it('detects a readback type mismatch', async () => {
    vi.mocked(run).mockImplementationOnce(async () => {
      await writeFile(path.join(tmp, note), '---\nscore: "7"\n---\nBody')
      return ok('Set score')
    })
    await expect(access.setProperty(note, 'score', 7)).rejects.toThrow(/did not match/)
  })

  it('uses the configured filesystem when CLI vault selection is unavailable', async () => {
    vi.mocked(run).mockReset().mockResolvedValue(ok(path.dirname(tmp)))
    expect((await access.setProperty(note, 'status', 'done')).data).toMatchObject({ status: 'done' })
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('lets Obsidian move and reports whether references changed', async () => {
    await writeFile(path.join(tmp, 'ref.md'), '[[one]]')
    vi.mocked(run).mockResolvedValueOnce(ok('[{"file":"ref.md"}]')).mockImplementationOnce(async () => {
      await rename(path.join(tmp, note), path.join(tmp, 'two.md'))
      await writeFile(path.join(tmp, 'ref.md'), '[[two]]')
      return ok('Moved')
    })
    expect(await access.move(note, 'two.md')).toEqual({ from: note, to: 'two.md', linksUpdated: true })
  })

  it('does not replay a failed native move', async () => {
    vi.mocked(run).mockResolvedValueOnce(ok('No backlinks found.')).mockResolvedValueOnce(ok('Error: destination exists'))
    await expect(access.move(note, 'two.md')).rejects.toThrow('destination exists')
    expect(await readFile(path.join(tmp, note), 'utf8')).toContain('Body')
  })

  it('exposes native Base rows through the registered tool', async () => {
    const tools = new Map()
    registerTools({ tools: { register: (tool: any) => { tools.set(tool.name, tool); return () => {} } } } as unknown as Context, access)
    vi.mocked(run).mockResolvedValueOnce(ok('[{"path":"A.md","Progress":"50%"}]'))
    const signal = new AbortController().signal
    const rows = await tools.get('obsidian_base_query').execute({ path: 'notes\\Projects.base', view: '进行中' }, { signal })
    expect(rows).toEqual([{ path: 'A.md', Progress: '50%' }])
    expect(run).toHaveBeenLastCalledWith('obsidian', [`vault=${path.basename(tmp)}`, 'base:query', 'path=notes/Projects.base', 'format=json', 'view=进行中'], { cwd: tmp, signal })
  })

  it('distinguishes an empty view from a missing one', async () => {
    vi.mocked(run).mockResolvedValueOnce(ok('[]')).mockResolvedValueOnce(ok(tmp)).mockResolvedValueOnce(ok('Error: View not found'))
    expect(await access.queryBase('a.base')).toEqual([])
    await expect(access.queryBase('a.base', 'Unknown')).rejects.toThrow('View not found')
    await expect(access.queryBase('../a.base')).rejects.toThrow(/escapes/)
  })
})
