import type { Workflow, WorkflowArgs } from './cli-workflows.js'
import type { JsonValue } from './json-value.js'

export const baseFormats = ['json', 'csv', 'tsv', 'md', 'paths'] as const
export interface BaseQueryTarget {
  path?: string
  file?: string
  format?: typeof baseFormats[number]
}

export interface NoteRef { path: string; title: string }

export interface SearchHit {
  path: string
  line: number
  lineText: string
  contextBefore: string[]
  contextAfter: string[]
}

export interface Backlink { path: string; title: string; snippet: string }

export interface ReadResult {
  path: string
  title: string
  frontmatter: JsonValue | null
  content: string
}

export interface FrontmatterData {
  path: string
  data: JsonValue | null
  raw: string | null
}

export interface TagRef { tag: string; count: number }

export interface WriteResult { path: string; created: boolean }
export interface AppendResult { path: string }
export interface MoveResult { from: string; to: string; linksUpdated: boolean }
export interface DeleteResult { path: string; trashedTo: string }

export interface VaultAccess {
  readonly vaultRoot: string
  list(dir?: string, limit?: number, ext?: string): Promise<NoteRef[]>
  search(query: string, opts?: { dir?: string; context?: number; limit?: number }, signal?: AbortSignal): Promise<SearchHit[]>
  read(path: string): Promise<ReadResult>
  frontmatter(path: string): Promise<FrontmatterData>
  backlinks(path: string, signal?: AbortSignal): Promise<Backlink[]>
  workflow?(command: Workflow, args: WorkflowArgs, signal?: AbortSignal): Promise<string>
  queryBase?(target: string | BaseQueryTarget, view?: string, signal?: AbortSignal): Promise<JsonValue[] | string>
  addCanvasItem(path: string, kind: 'node' | 'edge', item: JsonValue): Promise<{ path: string; id: string }>
  editCanvas(path: string, id: string, changes: JsonValue): Promise<{ path: string; id: string }>
  write(path: string, content: string): Promise<WriteResult>
  append(path: string, content: string): Promise<AppendResult>
  move(from: string, to: string, signal?: AbortSignal): Promise<MoveResult>
  delete(path: string): Promise<DeleteResult>
  setProperty(path: string, key: string, value: JsonValue): Promise<FrontmatterData>
  deleteProperty(path: string, key: string): Promise<FrontmatterData>
  listTags(opts?: { dir?: string }, signal?: AbortSignal): Promise<TagRef[]>
}
