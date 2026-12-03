import path from 'node:path'
import type { ParameterSchemaSpec } from '@deepseek-ai/dsh-tools'
import { guardPath, normalizeVaultPath } from './vault-path.js'

const paneType = { type: 'string', enum: ['tab', 'split', 'window'], description: 'Pane to open in.' } as const
const bodyWrite = {
  content: { type: 'string', required: true, description: 'Text to insert using Obsidian CLI content semantics.' },
  heading: { type: 'string', description: 'Target heading section.' },
  inline: { type: 'boolean', description: 'Insert without adding a newline.' },
} as const
const open = { type: 'boolean', description: 'Open the note after writing.' } as const
const dailyWrite = {
  ...bodyWrite, open,
  paneType,
} as const
const target = {
  file: { type: 'string', description: 'Note name resolved by Obsidian. Choose one target.' },
  path: { type: 'string', description: 'Exact vault-relative file path.' },
} as const
const daily = { type: 'boolean', description: "Target today's configured daily note." } as const
const status = { type: 'string', description: 'One task status character, including a space for unchecked.' } as const
const total = { type: 'boolean', description: 'Return only the native count.' } as const
const format = { type: 'string', enum: ['json', 'tsv', 'csv'], description: 'Native CLI output format.' } as const
const graphList = { total, all: { type: 'boolean', description: 'Include non-Markdown files.' } } as const

const newtab = { type: 'boolean', description: 'Open in a new desktop tab.' } as const
const active = { type: 'boolean', description: 'Only the active file.' } as const
const scopedFile = { ...target, active } as const
const sort = { type: 'string', enum: ['count'], description: 'Sort by count; omit for name order.' } as const
const counts = { type: 'boolean', description: 'Include occurrence counts.' } as const
const folder = { type: 'string', description: 'Limit to this vault-relative folder.' } as const
const initialContent = { type: 'string', description: 'Initial note text.' } as const
const noteName = { type: 'string', description: 'Name of the note to create.' } as const
const search = {
  query: { type: 'string', required: true, description: 'Obsidian search query.' },
  path: folder, limit: { type: 'integer', description: 'Maximum number of matching files.' },
  case: { type: 'boolean', description: 'Match case.' },
  format: { type: 'string', enum: ['text', 'json'], description: 'Native search output format.' },
} as const

export const workflows = {
  sync: {
    description: "Pause or resume sync",
    parameters: {
      on: { type: 'boolean', description: "Resume sync" },
      off: { type: 'boolean', description: "Pause sync" },
    },
  },
  'sync:status': {
    description: "Show sync status",
    parameters: {},
  },
  'sync:deleted': {
    description: "List deleted files in sync",
    parameters: {
      total: total,
    },
  },
  'publish:site': {
    description: "Show publish site info",
    parameters: {},
  },
  'publish:status': {
    description: "List publish changes",
    parameters: {
      total: total,
      new: { type: 'boolean', description: "Show new files only" },
      changed: { type: 'boolean', description: "Show changed files only" },
      deleted: { type: 'boolean', description: "Show deleted files only" },
    },
  },
  'publish:list': {
    description: "List published files",
    parameters: {
      total: total,
    },
  },
  'publish:add': {
    description: "Publish a file or all changed files",
    parameters: {
      file: target.file,
      path: target.path,
      changed: { type: 'boolean', description: "Publish all changed files" },
    },
  },
  'publish:remove': {
    description: "Unpublish a file",
    parameters: {
      file: target.file,
      path: target.path,
    },
  },
  'publish:open': {
    description: "Open file on published site",
    parameters: {
      file: target.file,
      path: target.path,
    },
  },
  'plugin:reload': {
    description: "Reload a plugin (for developers)",
    parameters: {
      id: { type: 'string', required: true, description: "Plugin ID" },
    },
  },
  'dev:debug': {
    description: "Attach/detach Chrome DevTools Protocol debugger",
    parameters: {
      on: { type: 'boolean', description: "Attach debugger" },
      off: { type: 'boolean', description: "Detach debugger" },
    },
  },
  'dev:screenshot': {
    description: "Take a screenshot",
    parameters: {
      path: { type: 'string', description: "Output file path" },
    },
  },
  'dev:dom': {
    description: "Query DOM elements",
    parameters: {
      selector: { type: 'string', required: true, description: "CSS selector" },
      total: total,
      text: { type: 'boolean', description: "Return text content" },
      inner: { type: 'boolean', description: "Return innerHTML instead of outerHTML" },
      all: { type: 'boolean', description: "Return all matches instead of first" },
      attr: { type: 'string', description: "Get attribute value" },
      css: { type: 'string', description: "Get CSS property value" },
    },
  },
  'dev:css': {
    description: "Inspect CSS with source locations",
    parameters: {
      selector: { type: 'string', required: true, description: "CSS selector" },
      prop: { type: 'string', description: "Filter by property name" },
    },
  },
  'dev:console': {
    description: "Show captured console messages",
    parameters: {
      clear: { type: 'boolean', description: "Clear the console buffer" },
      limit: { type: 'integer', description: "Max messages to show (default 50)" },
      level: { type: 'string', enum: ['log', 'warn', 'error', 'info', 'debug'], description: "Filter by log level" },
    },
  },
  'dev:errors': {
    description: "Show captured errors",
    parameters: {
      clear: { type: 'boolean', description: "Clear the error buffer" },
    },
  },
  commands: {
    description: "List available commands",
    parameters: {
      filter: { type: 'string', description: "Filter by ID prefix" },
    },
  },
  command: {
    description: "Execute an Obsidian command",
    parameters: {
      id: { type: 'string', required: true, description: "Command ID to execute" },
    },
  },
  hotkeys: {
    description: "List hotkeys",
    parameters: {
      total: total,
      verbose: { type: 'boolean', description: "Show if hotkey is custom" },
      format: format,
      all: { type: 'boolean', description: "Include commands without hotkeys" },
    },
  },
  hotkey: {
    description: "Get hotkey for a command",
    parameters: {
      id: { type: 'string', required: true, description: "Command ID" },
      verbose: { type: 'boolean', description: "Show if custom or default" },
    },
  },
  plugins: {
    description: "List installed plugins",
    parameters: {
      filter: { type: 'string', enum: ['core', 'community'], description: "Filter by plugin type" },
      versions: { type: 'boolean', description: "Include version numbers" },
      format: format,
    },
  },
  'plugins:enabled': {
    description: "List enabled plugins",
    parameters: {
      filter: { type: 'string', enum: ['core', 'community'], description: "Filter by plugin type" },
      versions: { type: 'boolean', description: "Include version numbers" },
      format: format,
    },
  },
  plugin: {
    description: "Get plugin info",
    parameters: {
      id: { type: 'string', required: true, description: "Plugin ID" },
    },
  },
  'plugin:enable': {
    description: "Enable a plugin",
    parameters: {
      id: { type: 'string', required: true, description: "Plugin ID" },
      filter: { type: 'string', enum: ['core', 'community'], description: "Plugin type" },
    },
  },
  'plugin:disable': {
    description: "Disable a plugin",
    parameters: {
      id: { type: 'string', required: true, description: "Plugin ID" },
      filter: { type: 'string', enum: ['core', 'community'], description: "Plugin type" },
    },
  },
  'plugin:install': {
    description: "Install a community plugin",
    parameters: {
      id: { type: 'string', required: true, description: "Plugin ID" },
      enable: { type: 'boolean', description: "Enable after install" },
    },
  },
  'plugin:uninstall': {
    description: "Uninstall a community plugin",
    parameters: {
      id: { type: 'string', required: true, description: "Plugin ID" },
    },
  },
  'plugins:restrict': {
    description: "Toggle or check restricted mode",
    parameters: {
      on: { type: 'boolean', description: "Enable restricted mode" },
      off: { type: 'boolean', description: "Disable restricted mode" },
    },
  },
  themes: {
    description: "List installed themes",
    parameters: {
      versions: { type: 'boolean', description: "Include version numbers" },
    },
  },
  theme: {
    description: "Show active theme or get info",
    parameters: {
      name: { type: 'string', description: "Theme name for details" },
    },
  },
  'theme:set': {
    description: "Set active theme",
    parameters: {
      name: { type: 'string', required: true, description: "Theme name (empty for default)" },
    },
  },
  'theme:install': {
    description: "Install a community theme",
    parameters: {
      name: { type: 'string', required: true, description: "Theme name" },
      enable: { type: 'boolean', description: "Activate after install" },
    },
  },
  'theme:uninstall': {
    description: "Uninstall a theme",
    parameters: {
      name: { type: 'string', required: true, description: "Theme name" },
    },
  },
  snippets: {
    description: "List installed CSS snippets",
    parameters: {},
  },
  'snippets:enabled': {
    description: "List enabled CSS snippets",
    parameters: {},
  },
  'snippet:enable': {
    description: "Enable a CSS snippet",
    parameters: {
      name: { type: 'string', required: true, description: "Snippet name" },
    },
  },
  'snippet:disable': {
    description: "Disable a CSS snippet",
    parameters: {
      name: { type: 'string', required: true, description: "Snippet name" },
    },
  },
  reload: {
    description: "Reload the vault",
    parameters: {},
  },
  restart: {
    description: "Restart the app",
    parameters: {},
  },
  history: {
    description: "List file history versions",
    parameters: {
      file: target.file,
      path: target.path,
    },
  },
  'history:list': {
    description: "List files with history",
    parameters: {},
  },
  'history:read': {
    description: "Read a file history version",
    parameters: {
      file: target.file,
      path: target.path,
      version: { type: 'integer', description: "Version number (default: 1)" },
    },
  },
  'history:restore': {
    description: "Restore a file history version",
    parameters: {
      file: target.file,
      path: target.path,
      version: { type: 'integer', required: true, description: "Version number" },
    },
  },
  'history:open': {
    description: "Open file recovery",
    parameters: {
      file: target.file,
      path: target.path,
    },
  },
  diff: {
    description: "List or diff local/sync versions",
    parameters: {
      file: target.file,
      path: target.path,
      from: { type: 'integer', description: "Version number to diff from" },
      to: { type: 'integer', description: "Version number to diff to" },
      filter: { type: 'string', enum: ['local', 'sync'], description: "Filter by version source" },
    },
  },
  'sync:history': {
    description: "List sync version history for a file",
    parameters: {
      file: target.file,
      path: target.path,
      total: total,
    },
  },
  'sync:read': {
    description: "Read a sync version",
    parameters: {
      file: target.file,
      path: target.path,
      version: { type: 'integer', required: true, description: "Version number" },
    },
  },
  'sync:restore': {
    description: "Restore a sync version",
    parameters: {
      file: target.file,
      path: target.path,
      version: { type: 'integer', required: true, description: "Version number" },
    },
  },
  'sync:open': {
    description: "Open sync history",
    parameters: {
      file: target.file,
      path: target.path,
    },
  },
  'vault:open': {
    description: 'Open or focus a registered desktop vault by name or ID using Obsidian URI. DSH remains bound to its configured vault.',
    parameters: { name: { type: 'string', required: true, description: 'Registered vault name or ID.' } },
  },
  vault: {
    description: "Show vault info",
    parameters: {
      info: { type: 'string', enum: ['name', 'path', 'files', 'folders', 'size'], description: "Return specific info only" },
    },
  },
  vaults: {
    description: "List known vaults",
    parameters: {
      total: total,
      verbose: { type: 'boolean', description: "Include vault paths" },
    },
  },
  bookmarks: {
    description: "List bookmarks",
    parameters: {
      total: total,
      verbose: { type: 'boolean', description: "Include bookmark types" },
      format: format,
    },
  },
  bookmark: {
    description: "Add a bookmark",
    parameters: {
      file: { type: 'string', description: "File to bookmark" },
      subpath: { type: 'string', description: "Subpath (heading or block) within file" },
      folder: folder,
      search: { type: 'string', description: "Search query to bookmark" },
      url: { type: 'string', description: "URL to bookmark" },
      title: { type: 'string', description: "Bookmark title" },
    },
  },
  workspace: {
    description: "Show workspace tree",
    parameters: {
      ids: { type: 'boolean', description: "Include workspace item IDs" },
    },
  },
  workspaces: {
    description: "List saved workspaces",
    parameters: {
      total: total,
    },
  },
  'workspace:save': {
    description: "Save current layout as workspace",
    parameters: {
      name: { type: 'string', description: "Workspace name" },
    },
  },
  'workspace:load': {
    description: "Load a saved workspace",
    parameters: {
      name: { type: 'string', required: true, description: "Workspace name" },
    },
  },
  'workspace:delete': {
    description: "Delete a saved workspace",
    parameters: {
      name: { type: 'string', required: true, description: "Workspace name" },
    },
  },
  tabs: {
    description: "List open tabs",
    parameters: {
      ids: { type: 'boolean', description: "Include tab IDs" },
    },
  },
  'tab:open': {
    description: "Open a new tab",
    parameters: {
      group: { type: 'string', description: "Tab group ID" },
      file: { type: 'string', description: "File to open" },
      view: { type: 'string', description: "View type to open" },
    },
  },
  recents: {
    description: "List recently opened files",
    parameters: {
      total: total,
    },
  },
  web: {
    description: "Open URL in Web viewer",
    parameters: {
      url: { type: 'string', required: true, description: "URL to open" },
      newtab: { type: 'boolean', description: "Open in new tab" },
    },
  },
  outline: {
    description: "Show headings for the current file",
    parameters: {
      file: target.file,
      path: target.path,
      format: { type: 'string', enum: ['tree', 'md', 'json'], description: "Output format (default: tree)" },
      total: total,
    },
  },
  wordcount: {
    description: "Count words and characters",
    parameters: {
      file: target.file,
      path: target.path,
      words: { type: 'boolean', description: "Return word count only" },
      characters: { type: 'boolean', description: "Return character count only" },
    },
  },
  folder: {
    description: "Show folder info",
    parameters: {
      path: { type: 'string', required: true, description: "Folder path" },
      info: { type: 'string', enum: ['files', 'folders', 'size'], description: "Return specific info only" },
    },
  },
  folders: {
    description: "List folders in the vault",
    parameters: {
      folder: folder,
      total: total,
    },
  },
  templates: {
    description: "List templates",
    parameters: {
      total: total,
    },
  },
  'template:read': {
    description: "Read template content",
    parameters: {
      name: { type: 'string', required: true, description: "Template name" },
      resolve: { type: 'boolean', description: "Resolve template variables" },
      title: { type: 'string', description: "Title for variable resolution" },
    },
  },
  'template:insert': {
    description: "Insert template into active file",
    parameters: {
      name: { type: 'string', required: true, description: "Template name" },
    },
  },
  files: {
    description: "List vault files from the desktop index, optionally returning only the count.",
    parameters: { folder, ext: { type: 'string', description: 'File extension without a leading dot.' }, total },
  },
  bases: {
    description: "List all Bases files in the selected vault.",
    parameters: {},
  },
  backlinks: {
    description: "Read backlinks from the desktop link index for the selected or active file.",
    parameters: { ...target, counts, total, format },
  },
  'property:set': {
    description: "Set a property on a named, exact-path or active note using native Obsidian types.",
    parameters: { ...target,
      name: { type: 'string', required: true, description: 'Property name.' },
      value: { type: 'string', required: true, description: 'Literal CLI property value.' },
      type: { type: 'string', enum: ['text', 'list', 'number', 'checkbox', 'date', 'datetime'], description: 'Native property type.' },
    },
  },
  'property:remove': {
    description: "Remove a property from the selected or active note.",
    parameters: { ...target, name: { type: 'string', required: true, description: 'Property name to remove.' } },
  },
  move: {
    description: "Move a selected or active file to a folder or new file path using desktop link-update settings.",
    parameters: { ...target, to: { type: 'string', required: true, description: 'Destination folder or new file path inside the vault.' } },
  },
  rename: {
    description: "Rename the selected or active file in its current folder using desktop link-update settings.",
    parameters: { ...target, name: { type: 'string', required: true, description: 'New file name in the same folder.' } },
  },
  delete: {
    description: "Send the selected or active file to trash through the desktop CLI. Set permanent=true to bypass trash.",
    parameters: { ...target, permanent: { type: 'boolean', description: 'Permanently delete instead of sending to trash.' } },
  },
  'base:views': {
    description: "List the views of the active Bases file in Obsidian.",
    parameters: {},
  },
  'base:create': {
    description: "Create a note as a new item in the selected Base view using Obsidian.",
    parameters: { ...target, view: { type: 'string', description: 'Base view name.' }, name: noteName, content: initialContent, open, newtab },
  },
  file: { description: 'Get desktop file information, including the path of the active file when no target is given.', parameters: target },
  read: { description: 'Read note contents from the desktop by file name or vault path. Omit both to read the active note.', parameters: target },
  open: { description: 'Open a file in Obsidian, optionally in a new tab.', parameters: { ...target, newtab } },
  create: {
    description: 'Create a note through the desktop app. Use open and newtab to open the result. Set overwrite only to replace an existing note.',
    parameters: { name: noteName, path: target.path, content: initialContent, template: { type: 'string', description: 'Template name.' },
      overwrite: { type: 'boolean', description: 'Replace an existing target.' }, open, newtab },
  },
  search: { description: 'Search the desktop vault and return matching files or their count.', parameters: { ...search, total } },
  'search:context': { description: 'Search with matching line numbers and text using the desktop search engine.', parameters: search },
  'search:open': { description: 'Open the native search view, optionally with an initial query.', parameters: { query: { type: 'string', description: 'Initial query.' } } },
  append: { description: 'Append to the selected or active note, optionally under a heading.', parameters: { ...target, ...bodyWrite } },
  prepend: { description: 'Insert after frontmatter or at the start of a heading in the selected or active note.', parameters: { ...target, ...bodyWrite } },
  random: { description: 'Open a random note, optionally in a folder or a new tab.', parameters: { folder, newtab } },
  'random:read': { description: 'Read a random note and its path, optionally within a folder.', parameters: { folder } },
  unique: {
    description: 'Create a unique note using the target vault’s Unique note creator core plugin and naming settings.',
    parameters: { name: noteName, content: initialContent, paneType, open },
  },
  properties: {
    description: 'List vault property names, types and frequencies, or get properties for a single note.',
    parameters: { ...scopedFile, name: { type: 'string', description: 'Get the count for this property name.' },
      total, sort, counts, format: { type: 'string', enum: ['yaml', 'json', 'tsv'], description: 'Native property output format.' } },
  },
  aliases: { description: 'List vault or note aliases, optionally showing file paths.', parameters: {
    ...scopedFile, total, verbose: { type: 'boolean', description: 'Include file paths.' },
  } },
  'property:read': { description: 'Read one named property from the selected or active note.', parameters: {
    ...target, name: { type: 'string', required: true, description: 'Exact property key.' },
  } },
  tags: { description: 'List tags from the Obsidian index for the vault, active note or selected file.', parameters: { ...scopedFile, total, counts, sort, format } },
  tag: { description: 'Look up one tag, optionally listing files or returning the occurrence count.', parameters: {
    name: { type: 'string', required: true, description: 'Tag name.' }, total, verbose: { type: 'boolean', description: 'Include the matching files.' },
  } },
  daily: { description: "Create or open today's daily note using its vault settings.", parameters: { paneType } },
  'daily:path': { description: "Get today's configured daily note path, even before creation.", parameters: {} },
  'daily:read': { description: "Read today's daily note. Obsidian may create it from the configured template.", parameters: {} },
  'daily:append': { description: "Append content to today's daily note.", parameters: dailyWrite },
  'daily:prepend': { description: "Prepend content to today's daily note.", parameters: dailyWrite },
  tasks: {
    description: 'List tasks across the vault, or choose file, path, active or daily. Use format=json for file and line references.',
    parameters: {
      ...scopedFile, daily,
      done: { type: 'boolean', description: 'Only completed tasks.' }, todo: { type: 'boolean', description: 'Only incomplete tasks.' },
      status, total, verbose: { type: 'boolean', description: 'Group by file with line numbers.' }, format,
    },
  },
  task: {
    description: 'Inspect a task or change its status. Supply ref, or line with file, path, daily, or the active file. Choose one change.',
    parameters: {
      ref: { type: 'string', description: 'Vault-relative path and 1-based line, e.g. Projects/A.md:8.' },
      ...target, line: { type: 'integer', description: '1-based line number in the file.' }, daily,
      toggle: { type: 'boolean', description: 'Toggle completion.' }, done: { type: 'boolean', description: 'Mark completed.' },
      todo: { type: 'boolean', description: 'Mark incomplete.' }, status,
    },
  },
  links: { description: 'List outgoing links from the selected file, defaulting to the active file.', parameters: { ...target, total } },
  unresolved: {
    description: 'List unresolved internal links in the vault.',
    parameters: {
      total, counts,
      verbose: { type: 'boolean', description: 'Include source files.' }, format,
    },
  },
  orphans: { description: 'List files with no incoming links in the Obsidian index.', parameters: graphList },
  deadends: { description: 'List files with no outgoing links in the Obsidian index.', parameters: graphList },
} as const satisfies Record<string, { description: string; parameters: ParameterSchemaSpec }>

export type Workflow = keyof typeof workflows
export type WorkflowArgs = Record<string, string | number | boolean | undefined>

export function workflowArgs(vaultRoot: string, command: Workflow, args: WorkflowArgs): string[] {
  const parameters = workflows[command].parameters
  const argv: string[] = [command]
  const canonical = (value: string, isFolder = false) => {
    const relative = path.relative(vaultRoot, guardPath(vaultRoot, value))
    if (!relative && !isFolder) throw new Error('Expected a file inside the vault')
    return normalizeVaultPath(relative)
  }
  // A ref already contains the target and line. Avoid silently applying a change
  // to the wrong task when callers combine native target or mutation forms.
  const provided = (key: string) => args[key] !== undefined && args[key] !== false
  for (const keys of [['ref', 'file', 'path', 'daily', 'active'], ['toggle', 'done', 'todo', 'status']]) {
    if (keys.filter(provided).length > 1) throw new Error('Choose only one of: ' + keys.join(', '))
  }
  if (command === 'task' && provided('ref') === provided('line')) throw new Error('Supply either ref or a 1-based line')
  for (const [key, value] of Object.entries(args)) {
    if (!Object.hasOwn(parameters, key)) throw new Error('Unknown parameter for ' + command + ': ' + key)
    if (value === undefined || value === false) continue
    if (value === true) { argv.push(key); continue }
    let text = String(value)
    const componentName = (key === 'id' && command.startsWith('plugin:')) ||
      (key === 'name' && (command === 'rename' || /^(?:theme|snippet):/.test(command)))
    if (componentName && (/[\\/]/.test(text) || text === '..' || text === '.')) throw new Error('Expected a component name, not a path')
    if (command === 'web' && key === 'url' && !['http:', 'https:'].includes(new URL(text).protocol)) {
      throw new Error('Web viewer requires an HTTP or HTTPS URL')
    }
    if (key === 'ref') {
      const match = /^(.+):([1-9]\d*)$/u.exec(text)
      if (!match) throw new Error('Expected a vault-relative ref in path:line form')
      text = canonical(match[1]) + ':' + match[2]
    }
    if (key === 'line' && (!Number.isSafeInteger(value) || Number(value) < 1)) throw new Error('line must be a positive integer')
    if (key === 'status' && ([...text].length !== 1 || /[\r\n]/.test(text))) throw new Error('status must be a single task marker')
    const folderArg = key === 'folder' || (key === 'path' && (command === 'search' || command === 'search:context'))
    if (command === 'move' && key === 'to') {
      text = canonical(text, true) || '/'
    } else if (command === 'folder' && key === 'path') {
      text = canonical(text, true) || '/'
    } else if (folderArg) {
      text = canonical(text, true)
      if (!text) continue // A root folder is equivalent to an unscoped native query.
    } else if (key === 'path' || key === 'file' || key === 'template' || (key === 'name' && (command === 'create' || command === 'unique' || command === 'base:create'))) {
      text = canonical(text)
    }
    argv.push(key + '=' + text)
  }
  return argv
}
