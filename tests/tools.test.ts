import { describe, it, expect, vi } from 'vitest'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { registerTools } from '../src/tools.js'
import type { VaultAccess } from '../src/access.js'
import { FsAccess } from '../src/fs-access.js'

function fakeCtx() {
  const registered: any[] = []
  const ctx = { tools: { register: (def: any) => { registered.push(def); return () => {} } } } as unknown as Context
  return { ctx, registered }
}

const fakeAccess = {
  vaultRoot: '/tmp/vault',
  list: async () => [{ path: 'a.md', title: 'a' }],
  search: async () => [],
  read: async () => ({ path: 'a.md', title: 'a', frontmatter: null, content: 'body' }),
  frontmatter: async () => ({ path: 'a.md', data: null, raw: null }),
  backlinks: async () => [],
  write: async () => ({ path: 'a.md', created: true }),
  append: async () => ({ path: 'a.md' }),
  move: async () => ({ from: 'a.md', to: 'b.md', linksUpdated: false }),
  delete: async () => ({ path: 'a.md', trashedTo: '.trash/a.md' }),
  setProperty: async () => ({ path: 'a.md', data: { title: 'a' }, raw: 'title: a' }),
  deleteProperty: async () => ({ path: 'a.md', data: {}, raw: null }),
  listTags: async () => [{ tag: '#a', count: 1 }],
} as unknown as VaultAccess

describe('registerTools', () => {
  it('registers the expected 15 filesystem obsidian tools', () => {
    const { ctx, registered } = fakeCtx()
    registerTools(ctx, fakeAccess)
    expect(registered.map((d) => d.name)).toEqual([
      'obsidian_list', 'obsidian_search', 'obsidian_read', 'obsidian_frontmatter',
      'obsidian_backlinks', 'obsidian_write', 'obsidian_append', 'obsidian_move', 'obsidian_delete',
      'obsidian_set_property', 'obsidian_delete_property', 'obsidian_tags', 'obsidian_canvas_edit', 'obsidian_canvas_add_node', 'obsidian_canvas_add_edge',
    ])
  })

  it('exposes concrete JSON Schema types for arbitrary-JSON parameters', () => {
    const { ctx, registered } = fakeCtx()
    registerTools(ctx, fakeAccess)
    const parameters = (name: string) => registered.find((d) => d.name === name).parameters
    expect(parameters('obsidian_set_property').properties.value.type).toBe('string')
    expect(parameters('obsidian_set_property').properties.valueType.enum).toEqual(['string', 'number', 'boolean', 'array', 'object', 'null'])
    for (const name of ['obsidian_canvas_add_node', 'obsidian_canvas_add_edge']) {
      expect(parameters(name).properties.item.type).toBe('object')
      expect(parameters(name).properties.item.additionalProperties).toBe(true)
    }
    expect(parameters('obsidian_canvas_edit').properties.changes.type).toBe('object')
    expect(parameters('obsidian_canvas_edit').properties.changes.additionalProperties).toBe(true)
  })

  it('preserves property value types and leaves the file unchanged for rejected inputs', async () => {
    const vault = await mkdtemp(path.join(os.tmpdir(), 'vault-set-property-'))
    try {
      const { ctx, registered } = fakeCtx()
      const access = new FsAccess(vault, [])
      registerTools(ctx, access)
      const tool = registered.find((d) => d.name === 'obsidian_set_property')
      const file = path.join(vault, 'note.md')
      await writeFile(file, '---\ntitle: initial\n---\nbody\n')
      const readValue = async () => {
        const { data } = await access.frontmatter('note.md')
        if (data === null || typeof data !== 'object' || Array.isArray(data)) throw new Error('Expected a YAML mapping')
        return data.value
      }
      const call = (value: string, valueType?: string) => tool.execute({ path: 'note.md', key: 'value', value, ...(valueType ? { valueType } : {}) })

      // The default type is string: JSON-looking text must stay a string.
      for (const value of ['5', '1.10', '9007199254740993', '-0', 'true', '[1,2]', '{"a":1}', 'hello']) {
        await call(value)
        expect(await readValue()).toBe(value)
        expect(typeof await readValue()).toBe('string')
      }
      await call('5', 'string')
      expect(await readValue()).toBe('5')
      expect(typeof await readValue()).toBe('string')

      await call('5', 'number')
      expect(await readValue()).toBe(5)
      expect(typeof await readValue()).toBe('number')
      await call('9007199254740991', 'number')
      expect(await readValue()).toBe(Number.MAX_SAFE_INTEGER)
      await call('[-9007199254740991,0,1.25,"9007199254740993"]', 'array')
      expect(await readValue()).toEqual([Number.MIN_SAFE_INTEGER, 0, 1.25, '9007199254740993'])
      await call('true', 'boolean')
      expect(await readValue()).toBe(true)
      expect(typeof await readValue()).toBe('boolean')
      await call('[1,2]', 'array')
      expect(await readValue()).toEqual([1, 2])
      expect(Array.isArray(await readValue())).toBe(true)
      await call('{"a":1}', 'object')
      expect(await readValue()).toEqual({ a: 1 })
      expect(typeof await readValue()).toBe('object')
      await call('null', 'null')
      expect(await readValue()).toBeNull()

      const rejected = [
        ['not-a-number', 'number'],
        ['1e999', 'number'],
        ['not-a-boolean', 'boolean'],
        ['{}', 'array'],
        ['[]', 'object'],
        ['[1e999]', 'array'],
        ['{"a":1e999}', 'object'],
        ['not-null', 'null'],
        ['bad json', 'object'],
      ]
      for (const [value, valueType] of rejected) {
        const before = await readFile(file)
        await expect(call(value, valueType)).rejects.toThrow()
        expect(await readFile(file)).toEqual(before)
      }

      // Inputs rejected by the host's argument schema must not touch the file.
      for (const args of [
        { path: 'note.md', key: 'value', value: 5 },
        { path: 'note.md', key: 'value', value: '5', valueType: 'bogus' },
      ]) {
        const before = await readFile(file)
        await expect(tool.execute(args)).rejects.toThrow()
        expect(await readFile(file)).toEqual(before)
      }
    } finally {
      await rm(vault, { recursive: true, force: true })
    }
  })

  it.each([
    ['number', '9007199254740993', /unsafe integer/],
    ['array', '[-9007199254740992]', /unsafe integer/],
    ['object', '{"items":[{"id":9007199254740993}]}', /unsafe integer/],
    ['number', '-0', /negative zero/],
    ['array', '[0,-0]', /negative zero/],
    ['object', '{"scores":[-0.0]}', /negative zero/],
  ])('obsidian_set_property rejects %s input %s without changing the note', async (valueType, value, error) => {
    const vault = await mkdtemp(path.join(os.tmpdir(), 'vault-set-property-'))
    try {
      const { ctx, registered } = fakeCtx()
      registerTools(ctx, new FsAccess(vault, []))
      const tool = registered.find((d) => d.name === 'obsidian_set_property')
      const file = path.join(vault, 'note.md')
      const before = Buffer.from('---\nvalue: original\n---\nbody\n')
      await writeFile(file, before)
      await expect(tool.execute({ path: 'note.md', key: 'value', value, valueType })).rejects.toThrow(error)
      expect(await readFile(file)).toEqual(before)
    } finally {
      await rm(vault, { recursive: true, force: true })
    }
  })

  it('obsidian_read delegates to access.read and returns the canonical value', async () => {
    const { ctx, registered } = fakeCtx()
    registerTools(ctx, fakeAccess)
    const readTool = registered.find((d) => d.name === 'obsidian_read')
    const value = await readTool.execute({ path: 'a.md' }, { signal: new AbortController().signal } as any)
    expect(value).toEqual({ path: 'a.md', title: 'a', frontmatter: null, content: 'body' })
  })

  it('creates, discovers and edits Canvas and Bases files through the registered tools', async () => {
    const vault = await mkdtemp(path.join(os.tmpdir(), 'vault-'))
    try {
      const { ctx, registered } = fakeCtx()
      registerTools(ctx, new FsAccess(vault, []))
      const call = (name: string, args: object) => registered.find(tool => tool.name === name).execute(args)
      const node = { type: 'text', text: '会议', x: 0, y: 0, width: 200, height: 100 }
      const nodes = [{ ...node, id: 'a' }, { ...node, id: 'b', x: 240 }]
      const edge = { id: 'edge', fromNode: 'a', toNode: 'b' }
      const canvas = JSON.stringify({ nodes, edges: [edge] })
      const base = 'views:\n  - type: table\n    name: Projects\n'
      for (const [ext, content] of [['canvas', canvas], ['base', base]]) {
        const path = `Projects/overview.${ext}`
        expect(await call('obsidian_write', { path, content })).toEqual({ path, created: true })
        expect(await call('obsidian_list', { dir: 'Projects', ext })).toMatchObject([{ path }])
        const invalid = ext === 'canvas' ? JSON.stringify({ nodes, edges: [{ ...edge, toNode: 'absent' }] }) : 'views: {}'
        await expect(call('obsidian_write', { path, content: invalid })).rejects.toThrow()
        expect(await call('obsidian_read', { path })).toMatchObject({ content })
        const updated = content.replace(ext === 'canvas' ? '会议' : 'Projects', 'Updated')
        expect(await call('obsidian_write', { path, content: updated })).toEqual({ path, created: false })
        expect(await call('obsidian_read', { path })).toMatchObject({ content: updated })
      }
      expect(await call('obsidian_list', {})).toEqual([])
    } finally {
      await rm(vault, { recursive: true, force: true })
    }
  })

  it('appends Canvas nodes without losing concurrent updates or accepting duplicate IDs', async () => {
    const vault = await mkdtemp(path.join(os.tmpdir(), 'vault-'))
    try {
      const access = new FsAccess(vault, [])
      const file = 'board.canvas'
      await access.write(file, '{"custom":true}')
      const node = { type: 'text', x: 0, y: 0, width: 200, height: 80, text: 'Review' }
      const [first] = await Promise.all([access.addCanvasItem(file, 'node', node), access.addCanvasItem(file, 'node', { ...node, id: 'review' })])
      expect(first.id).toMatch(/^[a-f0-9]{16}$/)
      const { content } = await access.read(file)
      expect(JSON.parse(content)).toEqual({ custom: true, nodes: [{ ...node, id: first.id }, { ...node, id: 'review' }] })
      await expect(access.addCanvasItem(file, 'node', { ...node, id: 'review' })).rejects.toThrow(/unique/)
      await expect(access.addCanvasItem(file, 'node', { ...node, color: 'invalid' })).rejects.toThrow(/color/)
      expect((await access.read(file)).content).toBe(content)
    } finally {
      await rm(vault, { recursive: true, force: true })
    }
  })

  it('connects existing nodes through the registered tool and rejects broken references and ID collisions', async () => {
    const vault = await mkdtemp(path.join(os.tmpdir(), 'vault-'))
    try {
      const access = new FsAccess(vault, [])
      const { ctx, registered } = fakeCtx()
      registerTools(ctx, access)
      const file = 'board.canvas'
      const node = { type: 'group', x: 0, y: 0, width: 100, height: 100 }
      await access.write(file, JSON.stringify({ nodes: [{ ...node, id: 'a' }, { ...node, id: 'b' }] }))
      const add = (item: object) => registered.find(tool => tool.name === 'obsidian_canvas_add_edge').execute({ path: file, item })
      const edge = { fromNode: 'a', toNode: 'b', label: 'Review', toEnd: 'arrow' }
      const { id } = await add(edge)
      const { content } = await access.read(file)
      expect(JSON.parse(content).edges).toEqual([{ id, ...edge }])
      await expect(add({ ...edge, id: 'a' })).rejects.toThrow(/unique/)
      await expect(add({ ...edge, toNode: 'missing' })).rejects.toThrow(/unknown node/)
      expect((await access.read(file)).content).toBe(content)
    } finally {
      await rm(vault, { recursive: true, force: true })
    }
  })

  it('edits concurrent Canvas items without losing fields or replacing the file on invalid input', async () => {
    const vault = await mkdtemp(path.join(os.tmpdir(), 'vault-'))
    try {
      const { ctx, registered } = fakeCtx()
      const access = new FsAccess(vault, [])
      registerTools(ctx, access)
      const file = 'board.canvas'
      const node = { id: 'a', type: 'text', text: 'Old', x: 0, y: 0, width: 100, height: 100, extra: true }
      const edge = { id: 'e', fromNode: 'a', toNode: 'b' }
      const board = { extra: { version: 2 }, nodes: [node, { ...node, id: 'b' }], edges: [edge] }
      await access.write(file, JSON.stringify(board))
      const tool = registered.find(tool => tool.name === 'obsidian_canvas_edit')
      const edit = (id: string, changes: object) => tool.execute({ path: file, id, changes })
      await Promise.all([edit('a', { text: 'New' }), edit('e', { label: 'Go' })])
      const { content } = await access.read(file)
      expect(JSON.parse(content)).toEqual({ ...board, nodes: [{ ...node, text: 'New' }, board.nodes[1]], edges: [{ ...edge, label: 'Go' }] })
      for (const [id, changes] of [['missing', { text: 'x' }], ['a', { id: 'c' }], ['e', { toNode: 'missing' }], ['a', { x: '1' }]] as const) {
        await expect(edit(id, changes)).rejects.toThrow()
        expect((await access.read(file)).content).toBe(content)
      }
      await expect(access.write('bad.base', 'views: [{name: A, type: table, order: [formula.missing]}]')).rejects.toThrow(/Undefined/)
      await expect(access.write('bad.base', 'views: [{name: A, type: table, sort: [{property: due, direction: desc}]}]')).rejects.toThrow(/sort/)
    } finally {
      await rm(vault, { recursive: true, force: true })
    }
  })

  it.each([
    { name: 'obsidian_backlinks', args: { path: 'a.md' } },
    { name: 'obsidian_search', args: { query: 'body' } },
    { name: 'obsidian_tags', args: {} },
  ])('$name honors cancellation from the host', async ({ name, args }) => {
    const vault = await mkdtemp(path.join(os.tmpdir(), 'vault-'))
    try {
      await writeFile(path.join(vault, 'a.md'), 'body #tag')
      const { ctx, registered } = fakeCtx()
      registerTools(ctx, new FsAccess(vault, []))
      const tool = registered.find((d) => d.name === name)
      const controller = new AbortController()
      const result = tool.execute(args, { signal: controller.signal })
      controller.abort()
      await expect(result).rejects.toMatchObject({ name: 'AbortError' })
    } finally {
      await rm(vault, { recursive: true, force: true })
    }
  })
})

const filesystemTools = [
  'obsidian_list', 'obsidian_search', 'obsidian_read', 'obsidian_frontmatter',
  'obsidian_backlinks', 'obsidian_write', 'obsidian_append', 'obsidian_move', 'obsidian_delete',
  'obsidian_set_property', 'obsidian_delete_property', 'obsidian_tags', 'obsidian_canvas_edit', 'obsidian_canvas_add_node', 'obsidian_canvas_add_edge',
]

function strictRegistry(taken: readonly string[] = [], detail = ' (for a per-agent variant, register through that agent\'s `agent.ctx` instead)') {
  const names = new Set(taken)
  const registered: Array<{ name: string }> = []
  const warn = vi.fn()
  const ctx = {
    logger: { warn },
    tools: {
      register: (definition: { name: string }) => {
        if (names.has(definition.name)) {
          throw new Error(`tool "${definition.name}" is already registered${detail}`)
        }
        names.add(definition.name)
        registered.push(definition)
        return () => { names.delete(definition.name) }
      },
    },
  } as unknown as Context
  return { ctx, names, registered, warn }
}

describe('tool names shared with another plugin', () => {
  it('registers obsidian_search when the name is free', () => {
    const host = strictRegistry()
    const unregister = registerTools(host.ctx, fakeAccess)
    expect(host.registered.map((tool) => tool.name)).toEqual(filesystemTools)
    expect(host.warn).not.toHaveBeenCalled()
    unregister()
    expect(host.names.size).toBe(0)
  })

  it.each([
    ' (for a per-agent variant, register through that agent\'s `agent.ctx` instead)',
    ' in this scope',
  ])('skips obsidian_search when the host reports it is already registered%s', (detail) => {
    const host = strictRegistry(['obsidian_search'], detail)
    const unregister = registerTools(host.ctx, fakeAccess)
    expect(host.registered.map((tool) => tool.name)).toEqual(filesystemTools.filter((name) => name !== 'obsidian_search'))
    expect(host.names.has('obsidian_search')).toBe(true)
    expect(host.warn).toHaveBeenCalledTimes(1)
    expect(host.warn).toHaveBeenCalledWith(
      'skipping tool %s because it is already registered: %s',
      'obsidian_search',
      `tool "obsidian_search" is already registered${detail}`,
    )
    unregister()
    expect([...host.names]).toEqual(['obsidian_search'])
  })

  it('leaves an earlier plugin\'s tools in place when every name is already registered', () => {
    const host = strictRegistry()
    const first = registerTools(host.ctx, fakeAccess)
    host.registered.splice(0)
    const second = registerTools(host.ctx, fakeAccess)
    expect(host.registered).toEqual([])
    expect(host.warn).toHaveBeenCalledTimes(filesystemTools.length)
    second()
    expect(host.names.size).toBe(filesystemTools.length)
    first()
    expect(host.names.size).toBe(0)
  })

  it('still fails registration when the host rejects a tool for another reason', () => {
    const registered: string[] = []
    const warn = vi.fn()
    const ctx = {
      logger: { warn },
      tools: {
        register: (definition: { name: string }) => {
          if (definition.name === 'obsidian_search') throw new Error('registry offline')
          registered.push(definition.name)
          return () => {}
        },
      },
    } as unknown as Context
    expect(() => registerTools(ctx, fakeAccess)).toThrow('registry offline')
    expect(registered).toEqual(['obsidian_list'])
    expect(warn).not.toHaveBeenCalled()
  })
})
