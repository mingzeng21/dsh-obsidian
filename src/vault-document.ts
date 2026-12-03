import path from 'node:path'
import { randomBytes } from 'node:crypto'
import { parse as parseYaml } from 'yaml'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function entries(doc: Record<string, unknown>, key: string): Record<string, unknown>[] {
  const value = doc[key]
  if (value === undefined) return []
  if (!Array.isArray(value) || !value.every(isRecord)) throw new Error(`Expected ${key} to be a list of objects`)
  return value
}

const canvasContentFields = new Map([['text', 'text'], ['file', 'file'], ['link', 'url']])

function validateCanvas(doc: Record<string, unknown>): void {
  const ids = new Set<string>()
  function registerId(id: unknown): string {
    if (typeof id !== 'string' || !id || ids.has(id)) throw new Error('Canvas IDs must be unique non-empty strings')
    ids.add(id)
    return id
  }
  const nodeIds = new Set<string>()
  for (const node of entries(doc, 'nodes')) {
    nodeIds.add(registerId(node.id))
    for (const field of ['x', 'y', 'width', 'height']) {
      if (!Number.isInteger(node[field])) throw new Error(`Canvas node ${node.id} needs an integer ${field}`)
    }
    if (node.type === 'group') continue
    const field = typeof node.type === 'string' && canvasContentFields.get(node.type)
    if (!field || typeof node[field] !== 'string') throw new Error(`Invalid Canvas node type or content on ${node.id}`)
  }
  for (const edge of entries(doc, 'edges')) {
    registerId(edge.id)
    for (const endpoint of [edge.fromNode, edge.toNode]) {
      if (typeof endpoint !== 'string' || !nodeIds.has(endpoint)) {
        throw new Error(`Canvas edge ${edge.id} references an unknown node: ${endpoint}`)
      }
    }
  }
}

const editableCanvasFields: Record<string, readonly string[]> = {
  text: ['text'], file: ['file', 'subpath'], link: ['url'], group: ['label', 'background', 'backgroundStyle'],
  edge: ['fromNode', 'toNode', 'fromSide', 'toSide', 'fromEnd', 'toEnd', 'label', 'color'],
}
const canvasEnums: Record<string, readonly string[]> = {
  fromSide: ['top', 'right', 'bottom', 'left'], toSide: ['top', 'right', 'bottom', 'left'],
  fromEnd: ['none', 'arrow'], toEnd: ['none', 'arrow'], backgroundStyle: ['cover', 'ratio', 'repeat'],
}
const geometry = ['x', 'y', 'width', 'height']

function setCanvasFields(item: Record<string, unknown>, fields: readonly string[], changes: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(changes)) {
    if (!fields.includes(key)) throw new Error(`Cannot edit ${key} on Canvas item ${item.id}`)
    if (geometry.includes(key) ? !Number.isInteger(value) : typeof value !== 'string') {
      throw new Error(`Invalid value for Canvas field ${key}`)
    }
    if (canvasEnums[key] && !canvasEnums[key].includes(String(value))) throw new Error(`Invalid Canvas ${key}`)
    if (key === 'subpath' && !String(value).startsWith('#')) throw new Error('Canvas subpath must start with #')
    if (key === 'color' && !/^(?:[1-6]|#[0-9a-f]{6})$/i.test(String(value))) throw new Error('Invalid Canvas color')
    item[key] = value
  }
}

export function addCanvasItem(content: string, kind: 'node' | 'edge', input: unknown): { content: string; id: string } {
  if (!isRecord(input)) throw new Error(`Expected a Canvas ${kind} object`)
  const { id = randomBytes(8).toString('hex'), ...fields } = input
  if (typeof id !== 'string' || !id) throw new Error('Expected a non-empty Canvas ID')
  const doc: unknown = JSON.parse(content)
  if (!isRecord(doc)) throw new Error('Expected a Canvas object')
  const item: Record<string, unknown> = { id }
  if (kind === 'node') {
    const { type, ...changes } = fields
    if (typeof type !== 'string' || !['text', 'file', 'link', 'group'].includes(type)) throw new Error('Invalid Canvas node type')
    item.type = type
    setCanvasFields(item, [...geometry, 'color', ...editableCanvasFields[type]], changes)
    doc.nodes = [...entries(doc, 'nodes'), item]
  } else {
    setCanvasFields(item, editableCanvasFields.edge, fields)
    doc.edges = [...entries(doc, 'edges'), item]
  }
  validateCanvas(doc)
  return { content: JSON.stringify(doc, null, 2) + '\n', id }
}

export function editCanvasDocument(content: string, id: string, changes: unknown): string {
  if (!isRecord(changes) || !Object.keys(changes).length) throw new Error('Canvas changes must be a non-empty object')
  const doc: unknown = JSON.parse(content)
  if (!isRecord(doc)) throw new Error('Expected a Canvas object')
  validateCanvas(doc)
  const node = entries(doc, 'nodes').find(item => item.id === id)
  const item = node ?? entries(doc, 'edges').find(item => item.id === id)
  if (!item) throw new Error(`No Canvas node or edge with ID ${id}`)
  const fields = node ? [...geometry, 'color', ...editableCanvasFields[String(node.type)]] : editableCanvasFields.edge
  setCanvasFields(item, fields, changes)
  validateCanvas(doc)
  return JSON.stringify(doc, null, 2) + '\n'
}

export function validateVaultDocument(file: string, content: string): void {
  const ext = path.extname(file).toLowerCase()
  if (ext !== '.base' && ext !== '.canvas') return
  const doc: unknown = ext === '.canvas' ? JSON.parse(content) : parseYaml(content)
  if (!isRecord(doc)) throw new Error(`Expected a top-level object in ${ext} file`)
  if (ext === '.canvas') return validateCanvas(doc)
  for (const view of entries(doc, 'views')) {
    if (typeof view.type !== 'string' || typeof view.name !== 'string') {
      throw new Error('Each Bases view needs a type and name')
    }
    const columns = Array.isArray(view.order) ? view.order : []
    const sorts = entries(view, 'sort')
    for (const sort of sorts) {
      if (typeof sort.property !== 'string' || !['ASC', 'DESC'].includes(String(sort.direction))) {
        throw new Error(`Invalid sort in Bases view ${view.name}. Supply a property and ASC or DESC.`)
      }
    }
    for (const column of [...columns, ...sorts.map(sort => sort.property)]) {
      if (typeof column === 'string' && column.startsWith('formula.') &&
          !(isRecord(doc.formulas) && Object.hasOwn(doc.formulas, column.slice(8)))) {
        throw new Error(`Undefined ${column} in Bases view ${view.name}`)
      }
    }
  }
}
