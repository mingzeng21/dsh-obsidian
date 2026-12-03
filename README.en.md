# dsh-obsidian

Connect [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (`dsh`) to a local [Obsidian](https://obsidian.md) vault. Because an Obsidian vault is just a folder of Markdown files on disk, your `dsh` agent can search, read, write, move, and trash notes directly — **no MCP server, no OAuth**.

[![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com) [![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE) [![Node: >=22.12.0](https://img.shields.io/badge/Node-%3E%3D22.12.0-339933.svg)](https://nodejs.org) [![dsh: v0.2.3-alpha.3 verified](https://img.shields.io/badge/dsh-v0.2.3--alpha.3%20verified-2ea44f.svg)](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.2.3-alpha.3)

[中文](README.md) | English

## What it does

The plugin uses the configured vault or detects one from Obsidian on startup. Its 15 default tools cover note operations, search, backlinks, and Canvas editing. An available, enabled desktop CLI adds desktop note operations, native search, property and tag queries, Bases, daily notes, tasks, and link analysis.

## Features

- **Canvas editing by ID.** Ask your agent to draw a review workflow, then change one node's text or one edge's label. The plugin validates the nodes and edges before saving and preserves other fields and layer order.
- **Bases view queries.** Create a project table, then ask which projects are awaiting review. With `useCli` enabled and the vault open in Obsidian desktop, the agent can query a named view and return rows in the order and with the formula values computed by Obsidian.
- **Zero server** — reads/writes the vault filesystem directly; no Local REST API community plugin, no standing MCP server.
- **Safe by default** — deletes move notes into `.trash/` (reversible), paths can't escape the vault root, and `.obsidian/` is never touched.

## How it works

```text
dsh agent calls obsidian_* tools
   │
   ▼
VaultAccess interface
   ├─ FsAccess (default) — vault files, note properties, and Markdown links
   └─ CliAccess (when enabled) — desktop notes and search, properties and tags, moves, Bases, daily notes, tasks, and link analysis
```

The configured `vaultPath` takes precedence over auto-detection from `obsidian.json`. With `useCli` enabled, the plugin checks the desktop vault path before delegating property changes, moves, Bases queries, daily notes, tasks, and link analysis. Filesystem mode also handles property changes and link updates. Property operations read the file back to verify the result.

## Install

```sh
dsh plugin --profile web add dsh-obsidian
```

Replace `web` with the profile you run your agent in (`web`, `headless`, `tui`, …).

## Update

Re-running `add` pulls the latest (`latest`):

```sh
dsh plugin --profile web add dsh-obsidian
```

Or pin a specific version:

```sh
dsh plugin --profile web add dsh-obsidian@0.2.10
```

Restart the harness (`dsh web`) or refresh the Web UI after updating; verify with `dsh plugin --profile web list`.

## Uninstall

```sh
dsh plugin --profile web remove dsh-obsidian
```

## Configuration

In the DSH v0.2.3-alpha.3 Web UI, open **Plugins → dsh-obsidian → obsidian component → Configure** and select **Save configuration** after editing. Leave `vaultPath` blank to auto-detect a vault. The DSH host log records the resolved path. You can also edit the profile's `cordis.patch.yml`.

| Key | Default | Description |
| --- | --- | --- |
| `vaultPath` | (auto-detected) | Absolute path to the vault; leave empty to auto-detect the currently-open vault from `obsidian.json` |
| `useCli` | `false` | Enable desktop CLI tools including active notes, native search, body editing, and vault-wide metadata queries |
| `vaultWorkspaceOnly` | `false` | Expose `obsidian_*` tools only to agents whose session working directory is inside the vault; agents without a working directory receive no tools |
| `excludeDirs` | `[".obsidian", ".git", ".trash"]` | Directories excluded from search and list |

### Paths and Windows compatibility

- Tool paths are vault-relative and are always returned with `/`; inputs may use either `/` or `\\`.
- Tool path arguments must be relative. Unix absolute paths, Windows drive-letter paths, and UNC absolute paths are rejected; the configured `vaultPath` may be a local Windows path or a UNC vault root.
- Windows note identity is case-insensitive and recognizes `.md`, `.MD`, and other case variants; Unix keeps case-sensitive behavior and the existing `.md` semantics.
- Search removes `\\r` from CRLF lines while preserving Unicode paths and content. `ripgrep` is an optional accelerator: if it is unavailable or fails, the built-in scanner is used automatically.
- Vault discovery prefers the platform-native `obsidian.json` location (Windows `%APPDATA%`, macOS `Library/Application Support`, Linux `.config`) before trying other known locations. `.exe`/`.cmd` CLI forms are supported and filesystem access remains the fallback.

## Tools

| Tool | Purpose |
| --- | --- |
| `obsidian_list` | List files by extension, e.g. `{"ext":"canvas"}` or `{"ext":"base"}`. Defaults to Markdown notes. Supports a subdirectory and result limit |
| `obsidian_search` | Full-text search with match lines + context (case-insensitive; Windows recognizes mixed-case `.md` extensions) |
| `obsidian_read` | Read Markdown, Canvas JSON, or Bases YAML by path. Returns note frontmatter when present |
| `obsidian_frontmatter` | Read only a note's YAML properties |
| `obsidian_backlinks` | Find notes linking to a note via `[[wikilinks]]` |
| `obsidian_write` | Create or overwrite a Markdown, Canvas, or Bases file with its full contents. Creates parent directories |
| `obsidian_canvas_add_node` | Append a text, file, link or group node using `path` and `item`, e.g. `{"type":"text","x":0,"y":0,"width":200,"height":80,"text":"Review"}`. Omit `item.id` for a generated ID. |
| `obsidian_canvas_add_edge` | Connect node IDs, e.g. `{"path":"Review.canvas","item":{"fromNode":"draft","toNode":"review","label":"Submit","toEnd":"arrow"}}`. |
| `obsidian_canvas_edit` | Edit fields of an existing node or edge by ID, e.g. `{"path":"Review.canvas","id":"review","changes":{"text":"Ready for review"}}` |
| `obsidian_base_query` | Query filtered, sorted rows and computed columns through the desktop CLI, e.g. `{"path":"Projects.base","view":"In review"}`. Omit `view` for the first view. Select by `{"file":"Projects.base"}`, vault path or active Base. Get JSON rows by default or request native `csv`, `tsv`, `md` or `paths` text |
| `obsidian_append` | Append text to the end of a note |
| `obsidian_move` | Move or rename a note. Filesystem mode preserves table aliases and skips code examples. CLI mode uses the desktop link-update preference |
| `obsidian_delete` | Trash a note into `.trash/` (reversible, never permanently deletes) |
| `obsidian_set_property` | Set or update a single frontmatter property (YAML) on a note |
| `obsidian_delete_property` | Remove a frontmatter property from a note |
| `obsidian_tags` | List all tags in the vault with usage counts |

The following tools require an enabled and available desktop CLI. They return native CLI output as text, including empty-result messages. Daily notes use the vault's Daily Notes configuration. Task line numbers start at 1.

| Tool | Purpose |
| --- | --- |
| `obsidian_files` | List indexed files, filter by `folder` or `ext`, or set `total:true` to count. |
| `obsidian_bases` | List every `.base` file in the selected vault. |
| `obsidian_cli_backlinks` | Query indexed backlinks for a file or the active note, with counts, totals and JSON, TSV or CSV output. |
| `obsidian_property_set` | Set a property by file name, path or active note. Pass the CLI value as a string and optionally select `text`, `list`, `number`, `checkbox`, `date` or `datetime`. |
| `obsidian_property_remove` | Remove one property from a selected or active note. |
| `obsidian_cli_move` | Move a selected or active file to a folder or a new path using the desktop link-update settings. |
| `obsidian_rename` | Rename the selected or active file in place using native extension and link handling. |
| `obsidian_cli_delete` | Send the selected or active file to trash through the desktop CLI and return its status message. Explicit `permanent:true` bypasses the trash. |
| `obsidian_base_views` | List views of the active desktop Base. |
| `obsidian_base_create` | Create a note in a Base view, with optional `name`, `content`, `open` and `newtab`. |
| `obsidian_file`, `obsidian_cli_read` | Inspect desktop file info or read contents. Omit the target for the active note, or pass `file` or `path` |
| `obsidian_open`, `obsidian_create` | Open or create a note. Open in a new tab with `{"path":"Projects/Plan.md","newtab":true}`; add `open:true` to open after creation |
| `obsidian_cli_search`, `obsidian_search_context`, `obsidian_search_open` | Get matching files, get matching lines, or open the desktop search view. The first two accept a folder, case sensitivity and a file limit, e.g. `{"query":"TokenBlue","path":"Projects","case":true,"format":"json"}` |
| `obsidian_cli_append`, `obsidian_prepend` | Append or prepend content to the active or selected note. Supports `heading` and `inline`. Prepending without a heading inserts after frontmatter |
| `obsidian_random`, `obsidian_random_read`, `obsidian_unique` | Open or read a random note, optionally within a folder. Create a unique note using the vault's Unique note creator settings (requires that core plugin) |
| `obsidian_properties`, `obsidian_aliases`, `obsidian_property_read` | List vault properties with counts, list aliases and sources, or read one key. Use `{"counts":true,"sort":"count","format":"json"}` for frequencies or `{"name":"status"}` to read the active note's status |
| `obsidian_cli_tags`, `obsidian_tag` | Query the native tag index. To list files with a tag use `{"name":"team/review","verbose":true}` |
| `obsidian_daily_path`, `obsidian_daily_read`, `obsidian_daily` | Get today's expected path, read the note, or open it. A path lookup does not create the file. Reading or opening can create it from the configured template |
| `obsidian_daily_append`, `obsidian_daily_prepend` | Append or prepend `content`. Supports `heading`, `inline`, `open`, and `paneType` |
| `obsidian_tasks` | List tasks for the vault, a file, the active file, or today. Filter by `todo`, `done`, or custom `status`, count, or select a format. Example: `{"daily":true,"todo":true,"format":"json"}` |
| `obsidian_task` | Inspect, complete, reopen, toggle, or set the status of a task by `ref` or a target and line. Example: `{"ref":"Projects/Plan.md:8","done":true}` |
| `obsidian_links`, `obsidian_unresolved` | List outgoing links for a note or unresolved links across the vault. For unresolved counts and sources use `{"counts":true,"verbose":true,"format":"json"}` |
| `obsidian_orphans`, `obsidian_deadends` | List files with no incoming or no outgoing links respectively. Supports the native `all` and `total` flags. File coverage follows the desktop index (1.15.1 also lists .txt files by default) |

**Native templates**　List templates, resolve variables, or insert into the active note.

`obsidian_templates`, `obsidian_template_read`, `obsidian_template_insert`

**Note structure and statistics**　Inspect headings, word and character counts, folder statistics and subfolders.

`obsidian_outline`, `obsidian_wordcount`, `obsidian_folder`, `obsidian_folders`

**Vaults, bookmarks and workspaces**　Inspect or open registered vaults, manage bookmarks, tabs and layouts, list recent files and open URLs in Web viewer.

`obsidian_vault_open`, `obsidian_vault`, `obsidian_vaults`, `obsidian_bookmarks`, `obsidian_bookmark`, `obsidian_workspace`, `obsidian_workspaces`, `obsidian_workspace_save`, `obsidian_workspace_load`, `obsidian_workspace_delete`, `obsidian_tabs`, `obsidian_tab_open`, `obsidian_recents`, `obsidian_web`

**History and recovery**　List, read, compare and restore local or Sync versions. Restoring changes the selected note.

`obsidian_history`, `obsidian_history_list`, `obsidian_history_read`, `obsidian_history_restore`, `obsidian_history_open`, `obsidian_diff`, `obsidian_sync_history`, `obsidian_sync_read`, `obsidian_sync_restore`, `obsidian_sync_open`

**Desktop administration**　Run commands, inspect hotkeys, manage plugins, themes and CSS snippets, reload a vault or restart Obsidian.

`obsidian_commands`, `obsidian_command`, `obsidian_hotkeys`, `obsidian_hotkey`, `obsidian_plugins`, `obsidian_plugins_enabled`, `obsidian_plugin`, `obsidian_plugin_enable`, `obsidian_plugin_disable`, `obsidian_plugin_install`, `obsidian_plugin_uninstall`, `obsidian_plugins_restrict`, `obsidian_themes`, `obsidian_theme`, `obsidian_theme_set`, `obsidian_theme_install`, `obsidian_theme_uninstall`, `obsidian_snippets`, `obsidian_snippets_enabled`, `obsidian_snippet_enable`, `obsidian_snippet_disable`, `obsidian_reload`, `obsidian_restart`

**Plugin development and desktop inspection**　Reload plugins, capture screenshots, inspect DOM/CSS and read logs or errors. Use dev_debug to start or stop capture.

`obsidian_plugin_reload`, `obsidian_dev_debug`, `obsidian_dev_screenshot`, `obsidian_dev_dom`, `obsidian_dev_css`, `obsidian_dev_console`, `obsidian_dev_errors`

**Desktop Sync and Publish**　Pause or resume Sync, inspect status and deleted files, preview Publish changes, publish or withdraw files. Requires the relevant subscription.

`obsidian_sync`, `obsidian_sync_status`, `obsidian_sync_deleted`, `obsidian_publish_site`, `obsidian_publish_status`, `obsidian_publish_list`, `obsidian_publish_add`, `obsidian_publish_remove`, `obsidian_publish_open`

**Headless Sync and Publish**　Install the official `obsidian-headless` CLI, sign in with `ob login` in your terminal and reload the plugin. When `ob` is available, `obsidian_headless_*` works independently of the desktop CLI. Tool names mirror subcommands with hyphens replaced by underscores, e.g. `obsidian_headless_sync_status`, `obsidian_headless_sync`, and `obsidian_headless_publish`. Publishing defaults to a dry run; pass `yes:true` to publish. Complete interactive encrypted-vault setup in your terminal.

**Web extraction**　Install the official `defuddle` CLI and reload. Pass an HTTP(S) `url`, vault HTML `path`, or literal `html` to `obsidian_extract_web`. The default is Markdown; `format:"json"` includes metadata and `property:"title"` reads the title alone.

**Batch templates**　Install the official `knap` CLI and reload. Use `obsidian_knap_validate` for template syntax, `obsidian_knap_render` for a single note and `obsidian_knap_batch` for CSV, JSON arrays, directories of JSON files or inline records. Example: `{"template":"Templates/Book.md","data":"books.csv","outputDir":"Books","filename":"{{ title | safe_name }}.md","dryRun":true}`. Omit `dryRun` to write. Existing files require `overwrite:true`; duplicate names within one batch fail.

All tool path arguments are relative to the vault root (e.g. `Folder/note.md`); paths returned to the agent always use `/`.

## Safety

- **Path containment** — every path argument is resolved and checked to stay inside the vault root; escapes (`../`, Unix/Windows absolute paths, or UNC paths) are rejected.
- **Reversible delete** — `obsidian_delete` only moves notes into the vault's `.trash/`, never permanently deletes.
- **Hands off `.obsidian/`** — search and list exclude `.obsidian/`, `.git/`, and `.trash/` by default.
- **Preserves frontmatter and wikilinks** — reads/writes don't break YAML properties or `[[links]]` (unless the task explicitly asks).

## Requirements

- [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (`dsh`)
- The plugin requires Node.js ≥ 22.12.0. Running dsh v0.2.3-alpha.3 from npm or source requires a Node.js version matching `^24.22.3 || >=26.13.1`. [DSH host upgrade guide](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.3-alpha.3/docs/upgrade-guide/v0.2.3-alpha.1/node-24-22-3/guide.md)

On macOS with Node.js 24.22.3, we verified `dsh-obsidian@0.2.8` against a source build of dsh v0.2.3-alpha.3. The Web configuration page loaded, and all 12 tools registered in the default mode. We wrote, listed, read, and searched notes in a temporary vault. Changes to `vaultPath` and `vaultWorkspaceOnly` took effect immediately. That version passed type checks with both the locked dependencies and the type declarations from this DSH release. The build and all 120 tests passed.

Earlier checks with the npm release of dsh v0.2.2-rc.4 covered tool registration, note reads and writes, and live configuration updates with `dsh-obsidian@0.2.8`. Checks with `dsh-obsidian@0.2.6` on dsh v0.2.2-rc.1 covered tool registration, note reads and writes in a temporary vault, and `vaultWorkspaceOnly` in the Web profile. Checks also covered Web profile loading on dsh v0.2.1-alpha.3 and bundle loading, registration of all 12 tools, and listing and reading notes in a temporary vault on v0.2.0-rc.2. Earlier version checks covered v0.1.7-rc.2, v0.1.5-alpha.1, v0.1.3-alpha.2, v0.1.3-alpha.1, v0.1.2-rc.1, v0.1.2-alpha.5, v0.1.2-alpha.4, v0.1.2-alpha.3, v0.1.2-alpha.2, v0.1.2-alpha.1, v0.1.1-rc.2, and v0.1.0-rc.8.

## Development

```sh
npm install
npm run build      # tsdown → lib/
npm run typecheck  # tsc --noEmit
npm test           # vitest
```

## Changelog

### 0.2.10

- Property updates read the note back to verify the stored value and type. Deletions verify that the key is gone. The tool reports CLI errors even when the process exits with status 0.
- Backlink lookup and renames now recognize table aliases such as `[[Draft\|View]]` and skip links in code examples. CLI moves respect the desktop link-update preference. Choosing **Just once** leaves the prompt enabled for the next rename.
- New `obsidian_base_query` returns a Bases view's filtered, sorted rows and formula columns through the desktop CLI. Writing a `.base` file also checks sort directions and formula references in column and sort lists.
- New `obsidian_canvas_edit` changes fields on an existing node or edge by ID. A missing ID, invalid field, or dangling edge leaves the original canvas intact.

Verified in Obsidian desktop 1.15.1 on macOS. All 131 automated tests, type checks, and the build passed.

### 0.2.9

- List, read, and write Canvas (`.canvas`) and Bases (`.base`) files. Writes check Canvas nodes and edges or the Bases view structure. Both sample files rendered in Obsidian desktop 1.15.1. [b2881ce](https://github.com/mingzeng21/dsh-obsidian/commit/b2881cec6805ff965f5e20db7cd54dd69c8bbae5)
- Support the `agent/created` event type in DSH v0.2.3-alpha.3. Verification covered Web configuration, registration of all 12 tools, and live updates to workspace visibility. [eb606fb](https://github.com/mingzeng21/dsh-obsidian/commit/eb606fb8de1296577fceefb07bfa9685d22bc296)

### 0.2.8

- Add a DSH Web configuration form for the vault path, Obsidian CLI, workspace scope, and excluded directories. Saved settings take effect immediately, and the host log records the resolved vault path. [Issue #5](https://github.com/mingzeng21/dsh-obsidian/issues/5)

### 0.2.7

- Fix slow `obsidian_backlinks` queries in large vaults by indexing note paths once per call. Note moves reuse the same index when updating links. [Issue #4](https://github.com/mingzeng21/dsh-obsidian/issues/4)
- Support cancellation during `obsidian_backlinks`, `obsidian_search`, and `obsidian_tags` scans.

### 0.2.6

- Add the optional `vaultWorkspaceOnly` setting to expose `obsidian_*` tools only to agents whose working directory is inside the vault. It defaults to `false` to preserve cross-workspace access.

To show Obsidian tools only in DSH workspaces inside the vault, set this in the active profile's `cordis.patch.yml`:

```yaml
- id: obsidian
  config:
    vaultPath: /absolute/path/to/ObsidianVault
    vaultWorkspaceOnly: true
```

### 0.2.5

- Fix double quoting of Windows `.cmd` scripts so commands work when script paths or arguments contain spaces or Unicode characters.

### 0.2.4

- Harden Windows compatibility: standardize agent-facing paths on `/`, accept `\\` inputs, and reject drive-letter/UNC absolute path escapes.
- Fix Windows search, backlink, move/delete result paths, and wikilink rewriting; cover CRLF, Unicode, and mixed-case Markdown extensions such as `.MD`.
- Support Windows `.exe`/`.cmd` forms for `ripgrep` and the Obsidian CLI, with automatic fallback to built-in implementations when unavailable or failing.

### 0.2.3

- Fix source typecheck/build compatibility after `dsh` v0.1.2-alpha.2/alpha.3 stopped re-exporting `JsonValue` from `@deepseek-ai/dsh-tools`, while preserving compatibility with older dsh releases.

### 0.2.2

- `obsidian_tags` and inline `#tag` extraction now support CJK and other Unicode characters.
- `obsidian_backlinks` / `obsidian_move` resolve `[[wikilinks]]` uniquely following Obsidian's rules: same-named notes are no longer over-matched, and ambiguous links are no longer mis-rewritten.
- `obsidian_set_property` / `obsidian_delete_property` preserve existing YAML comments, anchors/aliases, and block formatting instead of re-serializing.
- Reliability: atomic writes when `obsidian_move` updates links, fallback for cross-filesystem moves/deletes, and consistent search results with or without ripgrep.

## License

[MIT](LICENSE) © 2026 MingZeng
