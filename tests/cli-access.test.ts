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

  it('preserves native text output and rejects conflicting Base selectors', async () => {
    const csv = 'File,Status\r\nNote,Done\r\n'
    vi.mocked(run).mockResolvedValueOnce(ok(csv))
    expect(await access.queryBase({ file: 'Board', format: 'csv' }, 'Review')).toBe(csv)
    await expect(access.queryBase({ file: 'Board', path: 'Other.base' })).rejects.toThrow(/Choose only one/)
  })

  it('distinguishes an empty view from a missing one', async () => {
    vi.mocked(run).mockResolvedValueOnce(ok('[]')).mockResolvedValueOnce(ok(tmp)).mockResolvedValueOnce(ok('Error: View not found'))
    expect(await access.queryBase('a.base')).toEqual([])
    await expect(access.queryBase('a.base', 'Unknown')).rejects.toThrow('View not found')
    await expect(access.queryBase('../a.base')).rejects.toThrow(/escapes/)
  })
})

describe('native desktop tools', () => {
  const signal = new AbortController().signal
  function call(name: string, args: object) {
    const tools = new Map()
    registerTools({ tools: { register: (t: any) => { tools.set(t.name, t); return () => {} } } } as unknown as Context, access)
    return tools.get(name).execute(args, { signal })
  }
  it.each([
    ['obsidian_files', { folder: 'notes', ext: 'md', total: true }, ["files","folder=notes","ext=md","total"]],
    ['obsidian_bases', {}, ["bases"]],
    ['obsidian_cli_backlinks', { file: 'one', counts: true, format: 'json' }, ["backlinks","file=one","counts","format=json"]],
    ['obsidian_property_set', { name: 'due', type: 'date', value: '2026-12-03' }, ["property:set","name=due","type=date","value=2026-12-03"]],
    ['obsidian_property_remove', { name: 'due', file: 'one' }, ["property:remove","name=due","file=one"]],
    ['obsidian_cli_move', { path: 'one.md', to: 'notes' }, ["move","path=one.md","to=notes"]],
    ['obsidian_rename', { file: 'one', name: 'Final' }, ["rename","file=one","name=Final"]],
    ['obsidian_cli_delete', { path: 'one.md', permanent: false }, ["delete","path=one.md"]],
    ['obsidian_base_views', {}, ["base:views"]],
    ['obsidian_base_create', { file: 'Board', view: 'Review', name: 'Trial' }, ["base:create","file=Board","view=Review","name=Trial"]],
    ['obsidian_open', { path: 'notes\\one.md', newtab: true }, ['open', 'path=notes/one.md', 'newtab']],
    ['obsidian_cli_search', { path: '.', query: 'Case Sensitive', case: true }, ['search', 'query=Case Sensitive', 'case']],
    ['obsidian_cli_append', { path: 'notes/one.md', heading: 'Project', content: 'A=B' }, ['append', 'path=notes/one.md', 'heading=Project', 'content=A=B']],
    ['obsidian_properties', { sort: 'count', counts: true, format: 'json' }, ['properties', 'sort=count', 'counts', 'format=json']],
    ['obsidian_tag', { name: 'team/review', verbose: true }, ['tag', 'name=team/review', 'verbose']],
    ['obsidian_daily_append', { content: 'A\nB = C', heading: 'Review', inline: true, open: false }, ['daily:append', 'content=A\nB = C', 'heading=Review', 'inline']],
    ['obsidian_task', { ref: 'notes\\one.md:2', status: '?' }, ['task', 'ref=notes/one.md:2', 'status=?']],
    ['obsidian_tasks', { daily: true, todo: true, format: 'json' }, ['tasks', 'daily', 'todo', 'format=json']],
    ['obsidian_unresolved', { counts: true, verbose: true }, ['unresolved', 'counts', 'verbose']],
  ] as const)('dispatches %s to the selected vault with literal arguments', async (name, args, expected) => {
    vi.mocked(run).mockResolvedValueOnce(ok('response\n'))
    expect(await call(name, args)).toBe('response\n')
    expect(run).toHaveBeenLastCalledWith('obsidian', [`vault=${path.basename(tmp)}`, ...expected], { cwd: tmp, signal })
  })

  it.each([
    ['obsidian_cli_move', { file: 'one', to: '../outside' }],
    ['obsidian_rename', { name: '../outside' }],
    ['obsidian_base_create', { name: '../outside' }],
    ['obsidian_random_read', { folder: '../outside' }],
    ['obsidian_cli_search', { query: 'test', path: '/outside' }],
    ['obsidian_create', { name: '../../elsewhere', open: true }],
    ['obsidian_unique', { name: 'C:\\elsewhere' }],
    ['obsidian_task', { ref: '../outside.md:2', toggle: true }],
    ['obsidian_task', { path: '.', line: 1, toggle: true }],
    ['obsidian_task', { ref: 'one.md:2', line: 1 }],
    ['obsidian_task', { path: 'one.md', line: 0 }],
    ['obsidian_task', { daily: true, line: 1, done: true, status: '?' }],
    ['obsidian_tasks', { path: 'one.md', active: true }],
    ['obsidian_links', { file: '../outside.md' }],
    ['obsidian_orphans', { vault: 'other' }],
  ])('rejects invalid arguments to %s before calling the CLI', async (name, args) => {
    await expect(call(String(name), args as object)).rejects.toThrow()
    expect(run).not.toHaveBeenCalled()
  })

  it('does not run a native mutation against a different selected vault', async () => {
    vi.mocked(run).mockReset().mockResolvedValue(ok(path.dirname(tmp)))
    await expect(call('obsidian_daily_prepend', { content: 'new' })).rejects.toThrow(/configured vault/)
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('preserves literal error-looking diary content and leading/trailing whitespace', async () => {
    const contents = 'Error: draft\n\n  indented  \n'
    await writeFile(path.join(tmp, note), contents)
    vi.mocked(run).mockResolvedValueOnce(ok(contents)).mockResolvedValueOnce(ok(note))
    expect(await call('obsidian_daily_read', {})).toBe(contents)
  })

  it('distinguishes an error-looking property value on the active note from a CLI failure', async () => {
    vi.mocked(run).mockResolvedValueOnce(ok('Error: draft\n')).mockResolvedValueOnce(ok('{"message":"Error: draft"}'))
    expect(await call('obsidian_property_read', { name: 'message' })).toBe('Error: draft\n')
    expect(run).toHaveBeenLastCalledWith('obsidian', [`vault=${path.basename(tmp)}`, 'properties', 'active', 'format=json'], { cwd: tmp, signal })
  })

  it('reports a missing desktop property even when the CLI exits successfully', async () => {
    vi.mocked(run).mockResolvedValueOnce(ok('Error: Property "message" not found.')).mockResolvedValueOnce(ok('{}'))
    await expect(call('obsidian_property_read', { name: 'message', path: note })).rejects.toThrow(/not found/)
  })

  it('opens another vault using one URI-encoded argument', async () => {
    vi.mocked(run).mockResolvedValueOnce(ok(''))
    await call('obsidian_vault_open', { name: 'A & B' })
    expect(vi.mocked(run).mock.lastCall?.[1].at(-1)).toBe('obsidian://open?vault=A%20%26%20B')
  })

  it('reads an active note whose body looks like a CLI error', async () => {
    await writeFile(path.join(tmp, note), 'Error: markdown')
    vi.mocked(run).mockResolvedValueOnce(ok('Error: markdown\n')).mockResolvedValueOnce(ok('path\t' + note + '\nname\tone'))
    expect(await call('obsidian_cli_read', {})).toBe('Error: markdown\n')
  })

  it('reports native errors on exit code zero, without retrying mutations', async () => {
    vi.mocked(run).mockResolvedValueOnce(ok('Error: Line 2 is not a task.\n'))
    await expect(call('obsidian_task', { ref: 'one.md:2', toggle: true })).rejects.toThrow('not a task')
    expect(run).toHaveBeenCalledTimes(2)
  })
})
