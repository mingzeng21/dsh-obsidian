import path from 'node:path'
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
  }
}
