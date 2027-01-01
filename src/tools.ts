import { registerKnap } from './knap.js'
import { registerDefuddle } from './defuddle.js'
import { registerHeadless } from './headless.js'
import { registerTool } from './register-tool.js'
import { workflows, type Workflow } from './cli-workflows.js'
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { baseFormats, type VaultAccess } from './access.js'
import type { JsonValue } from './json-value.js'

type PropertyValueType = 'string' | 'number' | 'boolean' | 'array' | 'object' | 'null'

function validatePropertyNumbers(value: unknown): void {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('value must contain only finite JSON numbers')
    // The host rejects negative zero when it snapshots tool results.
    if (Object.is(value, -0)) throw new Error('value must not contain negative zero')
    if (Number.isInteger(value) && !Number.isSafeInteger(value)) {
      throw new Error('value contains an unsafe integer. Pass large identifiers as strings.')
    }
  } else if (value !== null && typeof value === 'object') {
    for (const item of Object.values(value)) validatePropertyNumbers(item)
  }
}

/**
 * Convert the property value text according to the declared JSON type. The
 * default is `string`: text is stored verbatim and never coerced. Other types
 * parse the text as JSON and are validated before any write.
 */
function parsePropertyValue(value: string, valueType: PropertyValueType = 'string'): JsonValue {
  if (valueType === 'string') return value
  let parsed: unknown
  try {
    parsed = JSON.parse(value)
  } catch {
    throw new Error(`value is not valid JSON for valueType "${valueType}"`)
  }
  validatePropertyNumbers(parsed)
  if (valueType === 'number') {
    if (typeof parsed !== 'number') throw new Error('value must be a JSON number for valueType "number"')
    return parsed
  }
  if (valueType === 'boolean') {
    if (typeof parsed !== 'boolean') throw new Error('value must be true or false for valueType "boolean"')
    return parsed
  }
  if (valueType === 'array') {
    if (!Array.isArray(parsed)) throw new Error('value must be a JSON array for valueType "array"')
    return parsed as JsonValue
  }
  if (valueType === 'object') {
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('value must be a JSON object for valueType "object"')
    return parsed as JsonValue
  }
  if (valueType === 'null') {
    if (parsed !== null) throw new Error('value must be null for valueType "null"')
    return null
  }
  throw new Error(`unsupported valueType "${valueType}"`)
}

export function registerTools(ctx: Context, access: VaultAccess, companions: readonly string[] = []): () => void {
  const unregister: Array<() => void> = []
  unregister.push(registerTool(ctx, defineTool({
    name: 'obsidian_list',
    description: 'List vault files by extension, optionally under a subdirectory. Defaults to Markdown notes.',
    parameters: {
      dir: { type: 'string', description: 'Subdirectory relative to the vault root.' },
      ext: { type: 'string', description: 'File extension without the dot, e.g. md, base, or canvas (default md).' },
      limit: { type: 'integer', description: 'Maximum files to return (default 200).' },
    },
    output: {
      schema: {
        type: 'array',
        items: {
          type: 'object', additionalProperties: false,
          properties: {
            path: { type: 'string', required: true },
            title: { type: 'string', required: true },
          },
        },
      },
      render: (_args: any, value: any) => value.length === 0
        ? [{ type: 'text', text: 'No files found.' }]
        : [{ type: 'text', text: value.map((n: any) => `${n.path} (${n.title})`).join('\n') }],
    },
    execute: (args) => access.list(args.dir, args.limit, args.ext),
  })))

  unregister.push(registerTool(ctx, defineTool({
    name: 'obsidian_search',
    description: 'Full-text search the Obsidian vault. Returns matching lines with surrounding context.',
    parameters: {
      query: { type: 'string', required: true, description: 'Case-insensitive substring to search for.' },
      dir: { type: 'string', description: 'Subdirectory to limit the search to.' },
      context: { type: 'integer', description: 'Lines of context before/after each match (default 1).' },
      limit: { type: 'integer', description: 'Maximum matches to return (default 50).' },
    },
    output: {
      schema: {
        type: 'array',
        items: {
          type: 'object', additionalProperties: false,
          properties: {
            path: { type: 'string', required: true },
            line: { type: 'integer', required: true },
            lineText: { type: 'string', required: true },
            contextBefore: { type: 'array', required: true, items: { type: 'string' } },
            contextAfter: { type: 'array', required: true, items: { type: 'string' } },
          },
        },
      },
      render: (_args: any, value: any) => value.length === 0
        ? [{ type: 'text', text: 'No matches.' }]
        : [{ type: 'text', text: value.map((h: any) => `${h.path}:${h.line}: ${h.lineText}`).join('\n') }],
    },
    execute: (args, execution) => access.search(args.query, { dir: args.dir, context: args.context, limit: args.limit }, execution.signal),
  })))

  unregister.push(registerTool(ctx, defineTool({
    name: 'obsidian_read',
    description: 'Read a Markdown note, Bases YAML, or Canvas JSON by its path relative to the vault root (e.g. "Folder/Note.md").',
    parameters: {
      path: { type: 'string', required: true, description: 'Path relative to the vault root.' },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          path: { type: 'string', required: true },
          title: { type: 'string', required: true },
          frontmatter: { type: 'json', required: true },
          content: { type: 'string', required: true },
        },
      },
      render: (_args: any, value: any) => [{ type: 'text', text: value.content }],
    },
    execute: (args) => access.read(args.path),
  })))

  unregister.push(registerTool(ctx, defineTool({
    name: 'obsidian_frontmatter',
    description: 'Read only the YAML frontmatter (properties) of a note.',
    parameters: {
      path: { type: 'string', required: true, description: 'Path relative to the vault root.' },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          path: { type: 'string', required: true },
          data: { type: 'json', required: true },
          raw: { type: 'json', required: true },
        },
      },
      render: (_args: any, value: any) => [{ type: 'text', text: typeof value.raw === 'string' ? value.raw : JSON.stringify(value.raw) }],
    },
    execute: (args) => access.frontmatter(args.path),
  })))

  unregister.push(registerTool(ctx, defineTool({
    name: 'obsidian_backlinks',
    description: 'Find notes that link to the given note via [[wikilinks]].',
    parameters: {
      path: { type: 'string', required: true, description: 'Path relative to the vault root.' },
    },
    output: {
      schema: {
        type: 'array',
        items: {
          type: 'object', additionalProperties: false,
          properties: {
            path: { type: 'string', required: true },
            title: { type: 'string', required: true },
            snippet: { type: 'string', required: true },
          },
        },
      },
      render: (_args: any, value: any) => value.length === 0
        ? [{ type: 'text', text: 'No backlinks.' }]
        : [{ type: 'text', text: value.map((b: any) => `${b.path}: ${b.snippet}`).join('\n') }],
    },
    execute: (args, execution) => access.backlinks(args.path, execution.signal),
  })))

  unregister.push(registerTool(ctx, defineTool({
    name: 'obsidian_write',
    description: 'Create or overwrite a Markdown note, Bases YAML (.base), or JSON Canvas (.canvas). Parent directories are created as needed.',
    parameters: {
      path: { type: 'string', required: true, description: 'Path relative to the vault root, including the file extension.' },
      content: { type: 'string', required: true, description: 'Complete file contents. For Bases, use YAML with named views. For Canvas, use JSON with nodes and edges referencing node IDs.' },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          path: { type: 'string', required: true },
          created: { type: 'boolean', required: true },
        },
      },
      render: (_args: any, value: any) => [{ type: 'text', text: `${value.created ? 'Created' : 'Updated'} ${value.path}` }],
    },
    execute: (args) => access.write(args.path, args.content),
  })))

  unregister.push(registerTool(ctx, defineTool({
    name: 'obsidian_append',
    description: 'Append text to the end of a note, creating it if it does not exist.',
    parameters: {
      path: { type: 'string', required: true, description: 'Path relative to the vault root.' },
      content: { type: 'string', required: true, description: 'Text to append.' },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          path: { type: 'string', required: true },
        },
      },
      render: (_args: any, value: any) => [{ type: 'text', text: `Appended to ${value.path}` }],
    },
    execute: (args) => access.append(args.path, args.content),
  })))

  unregister.push(registerTool(ctx, defineTool({
    name: 'obsidian_move',
    description: 'Move or rename a note. [[wikilinks]] pointing to it are updated automatically.',
    parameters: {
      from: { type: 'string', required: true, description: 'Current path relative to the vault root.' },
      to: { type: 'string', required: true, description: 'Destination path relative to the vault root.' },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          from: { type: 'string', required: true },
          to: { type: 'string', required: true },
          linksUpdated: { type: 'boolean', required: true },
        },
      },
      render: (_args: any, value: any) => [{ type: 'text', text: `Moved ${value.from} to ${value.to}${value.linksUpdated ? ' (links updated)' : ''}` }],
    },
    execute: (args, execution) => access.move(args.from, args.to, execution.signal),
  })))

  unregister.push(registerTool(ctx, defineTool({
    name: 'obsidian_delete',
    description: 'Move a note to the vault trash (.trash/). Reversible; never permanently deletes.',
    parameters: {
      path: { type: 'string', required: true, description: 'Path relative to the vault root.' },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          path: { type: 'string', required: true },
          trashedTo: { type: 'string', required: true },
        },
      },
      render: (_args: any, value: any) => [{ type: 'text', text: `Trashed ${value.path} to ${value.trashedTo}` }],
    },
    execute: (args) => access.delete(args.path),
  })))

  unregister.push(registerTool(ctx, defineTool({
    name: 'obsidian_set_property',
    description: 'Set or update a single frontmatter property (YAML) on a note.',
    parameters: {
      path: { type: 'string', required: true, description: 'Path relative to the vault root.' },
      key: { type: 'string', required: true, description: 'Property name.' },
      value: { type: 'string', required: true, description: 'Always pass text. Versions like "1.10" and long IDs stay strings by default.' },
      valueType: { type: 'string', enum: ['string', 'number', 'boolean', 'array', 'object', 'null'] as const, description: 'Defaults to string. For other types, pass JSON text matching the type, e.g. {"value":"5","valueType":"number"} or {"value":"null","valueType":"null"}.' },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          path: { type: 'string', required: true },
          data: { type: 'json', required: true },
          raw: { type: 'json', required: true },
        },
      },
      render: (_args: any, value: any) => [{ type: 'text', text: typeof value.raw === 'string' ? value.raw : JSON.stringify(value.raw) }],
    },
    execute: (args) => {
      const value = parsePropertyValue(args.value, args.valueType)
      return access.setProperty(args.path, args.key, value)
    },
  })))

  unregister.push(registerTool(ctx, defineTool({
    name: 'obsidian_delete_property',
    description: 'Remove a frontmatter property from a note.',
    parameters: {
      path: { type: 'string', required: true, description: 'Path relative to the vault root.' },
      key: { type: 'string', required: true, description: 'Property name.' },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          path: { type: 'string', required: true },
          data: { type: 'json', required: true },
          raw: { type: 'json', required: true },
        },
      },
      render: (_args: any, value: any) => [{ type: 'text', text: typeof value.raw === 'string' ? value.raw : JSON.stringify(value.raw) }],
    },
    execute: (args) => access.deleteProperty(args.path, args.key),
  })))

  unregister.push(registerTool(ctx, defineTool({
    name: 'obsidian_tags',
    description: 'List all tags in the vault with usage counts.',
    parameters: {
      dir: { type: 'string', description: 'Subdirectory relative to the vault root.' },
    },
    output: {
      schema: {
        type: 'array',
        items: {
          type: 'object', additionalProperties: false,
          properties: {
            tag: { type: 'string', required: true },
            count: { type: 'integer', required: true },
          },
        },
      },
      render: (_args: any, value: any) => value.length === 0
        ? [{ type: 'text', text: 'No tags found.' }]
        : [{ type: 'text', text: value.map((t: any) => `${t.tag} (${t.count})`).join('\n') }],
    },
    execute: (args, execution) => access.listTags({ dir: args.dir }, execution.signal),
  })))
  if (access.workflow) {
    const execute = access.workflow.bind(access)
    // The filesystem tools with these names retain their existing parameters and return types.
    const existingNames = new Set<Workflow>(['delete', 'move', 'backlinks', 'read', 'append', 'search', 'tags'])
    for (const command of Object.keys(workflows) as Workflow[]) {
      const { description, parameters } = workflows[command]
      unregister.push(registerTool(ctx, defineTool({
        name: (existingNames.has(command) ? 'obsidian_cli_' : 'obsidian_') + command.replace(':', '_'),
        description, parameters,
        output: { schema: { type: 'string' }, render: (_args, text) => [{ type: 'text', text }] },
        execute: (args, execution) => execute(command, args, execution.signal),
      })))
    }
  }
  if (access.queryBase) {
    const query = access.queryBase.bind(access)
    unregister.push(registerTool(ctx, defineTool({
      name: 'obsidian_base_query',
      description: 'Query a Bases view in Obsidian and return its filtered, sorted rows and computed columns.',
      parameters: {
        path: { type: 'string', description: 'Exact vault-relative .base path. Omit both targets to query the active Base.' },
        file: { type: 'string', description: 'Base file name including .base, e.g. Board.base.' },
        format: { type: 'string', enum: baseFormats, description: 'JSON rows (default), or native CSV, TSV, Markdown or paths text.' },
        view: { type: 'string', description: 'Exact view name. Defaults to the first view.' },
      },
      output: {
        schema: { oneOf: [{ type: 'array', items: { type: 'json' } }, { type: 'string' }] },
        render: (_args, result) => [{ type: 'text', text: typeof result === 'string' ? result : JSON.stringify(result) }],
      },
      execute: (args, execution) => query({ path: args.path, file: args.file, format: args.format }, args.view, execution.signal),
    })))
  }
  unregister.push(registerTool(ctx, defineTool({
    name: 'obsidian_canvas_edit',
    description: 'Edit an existing Canvas node or edge by ID. Supply only the fields to change.',
    parameters: {
      path: { type: 'string', required: true, description: 'Vault-relative .canvas path.' },
      id: { type: 'string', required: true, description: 'Existing node or edge ID.' },
      changes: { type: 'object', additionalProperties: true, required: true, description: 'Object of fields, e.g. {"text":"Final review"}, {"x":240}, or {"toNode":"other-id","label":"Next"}. ID and type are fixed.' },
    },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: {
        path: { type: 'string', required: true }, id: { type: 'string', required: true },
      } },
      render: (_args, result) => [{ type: 'text', text: `Updated ${result.id} in ${result.path}` }],
    },
    execute: (args) => access.editCanvas(args.path, args.id, args.changes),
  })))
  for (const kind of ['node', 'edge'] as const) {
    unregister.push(registerTool(ctx, defineTool({
      name: 'obsidian_canvas_add_' + kind,
      description: kind === 'node'
        ? 'Append a JSON Canvas node to the top layer. Supply its type, position, size and content. Omit id to generate one.'
        : 'Connect two existing Canvas nodes by their IDs. Omit the edge id to generate one.',
      parameters: {
        path: { type: 'string', required: true, description: 'Vault-relative .canvas path.' },
        item: { type: 'object', additionalProperties: true, required: true, description: kind === 'node'
          ? 'Node object, e.g. {"type":"text","x":0,"y":0,"width":200,"height":80,"text":"Review"}.'
          : 'Edge object with fromNode and toNode IDs and optional ends, sides, color and label.' },
      },
      output: {
        schema: { type: 'object', additionalProperties: false, properties: {
          path: { type: 'string', required: true }, id: { type: 'string', required: true },
        } },
        render: (_args, result) => [{ type: 'text', text: `Added ${result.id} to ${result.path}` }],
      },
      execute: args => access.addCanvasItem(args.path, kind, args.item),
    })))
  }
  if (companions.includes('defuddle')) unregister.push(registerDefuddle(ctx, access.vaultRoot))
  if (companions.includes('knap')) unregister.push(...registerKnap(ctx, access.vaultRoot))
  if (companions.includes('ob')) unregister.push(...registerHeadless(ctx, access.vaultRoot))
  return () => { for (const remove of unregister.reverse()) remove() }
}
