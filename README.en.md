# dsh-obsidian

Work with a local Obsidian vault from DeepSeek Harness (DSH). Ask your agent to organize Markdown notes, update properties, or edit a Canvas. Connect the Obsidian desktop CLI to query Bases views and work with daily notes and tasks.

[中文](README.md) | English · [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) · [Obsidian](https://obsidian.md)

[![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com) [![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE) [![Node: >=22.12.0](https://img.shields.io/badge/Node-%3E%3D22.12.0-339933.svg)](https://nodejs.org) [![DSH: v0.4.1-alpha.1](https://img.shields.io/badge/DSH-v0.4.1--alpha.1-4D6BFE.svg)](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.4.1-alpha.1)

## Quick start

Install the plugin in the DSH profile where your agent runs. This example uses `web`. Substitute your own profile if you use a terminal interface.

```sh
dsh plugin --profile web add dsh-obsidian
```

The plugin looks for a vault in Obsidian’s configuration. To choose one explicitly, open **Plugins → dsh-obsidian → obsidian component → Configure**, enter its absolute path in `vaultPath`, and select **Save configuration**. The DSH host log shows which vault it selected.

Try this request in a DSH chat.

> List up to five Markdown notes in my vault. Read the first one and show me its title and properties.

This reads local files directly. To work with the active note or query a project board, enable the CLI in Obsidian, open the target vault, and turn on `useCli` in the DSH plugin settings. If `obsidian_base_query` is missing, check that `obsidian version` works in the environment running DSH.

## Common tasks

| Task | Try asking DSH | Requires |
| --- | --- | --- |
| Update a project | Set the status of “Projects/Design.md” to “In review” and read it back. | Local vault |
| Edit a diagram | In “Review.canvas”, change the text of node review to “Awaiting approval” and keep its connections. | Local vault |
| Query a board | Query the “In review” view of “Projects.base” and show the returned rows in view order. | Desktop CLI |
| Review daily tasks | List unfinished tasks in today’s daily note with their line numbers. | Desktop CLI and Daily Notes enabled in the vault |

## Configuration

You can also set these values in the profile’s `cordis.patch.yml`.

| Setting | Default | Effect |
| --- | --- | --- |
| `vaultPath` | Auto-detect | Absolute path to the vault. Use vault-relative paths such as `Projects/Design.md` for note operations. |
| `useCli` | `false` | Register active-note, Bases query, daily note and other desktop tools when the CLI is available. |
| `vaultWorkspaceOnly` | `false` | Expose tools only to agents whose working directory is inside the selected vault. |
| `excludeDirs` | `[".obsidian", ".git", ".trash"]` | Directories skipped by local searches and file listings. |

On Windows, `vaultPath` accepts local and UNC paths. Vault-relative file paths accept either slash direction. Filesystem tools return paths with `/`.

## Tool reference

### Local vault

| Operation | Tools | Behavior |
| --- | --- | --- |
| Find and read | `obsidian_list`, `obsidian_search`, `obsidian_read` | List Markdown by default or filter by extension. Search returns matching lines with line numbers and context. |
| Write content | `obsidian_write`, `obsidian_append` | Write creates or replaces a whole file. Append adds text at the end. Writes validate the structure of Canvas JSON and Bases YAML. |
| Edit properties | `obsidian_frontmatter`, `obsidian_set_property`, `obsidian_delete_property` | Read YAML properties, or set or remove one key and verify the change by reading it back. |
| Inspect links and tags | `obsidian_backlinks`, `obsidian_tags` | Find source notes and snippets for incoming wikilinks, or count notes containing each tag. |
| Move and delete | `obsidian_move`, `obsidian_delete` | Local renames update unambiguous wikilinks and skip code examples. Deletion returns the file’s actual location in the vault’s `.trash/`. |
| Edit a Canvas | `obsidian_canvas_add_node`, `obsidian_canvas_add_edge`, `obsidian_canvas_edit` | Add nodes, connect node IDs, or edit an existing element. Supply an ID when adding an element or use the generated ID from the result. |

#### Breaking change and migration guide for 2.0

**Check scripts and workflows that call `obsidian_set_property` directly.** Existing notes, plugin settings and calls that pass strings need no changes.

Starting in 2.0, `value` must be a string. Passing a native number, boolean, array, object or `null` will fail validation. Keep `path` and `key` unchanged, encode the value as JSON text and specify the matching `valueType`. Omit `valueType` to preserve literal text such as version numbers and long numeric IDs.

| Stored value | 1.x argument excerpt | 2.0 argument excerpt |
| --- | --- | --- |
| String | `{"value":"1.10"}` | `{"value":"1.10"}` |
| Number | `{"value":5}` | `{"value":"5","valueType":"number"}` |
| Boolean | `{"value":true}` | `{"value":"true","valueType":"boolean"}` |
| Array | `{"value":["a","b"]}` | `{"value":"[\"a\",\"b\"]","valueType":"array"}` |
| Object | `{"value":{"x":1}}` | `{"value":"{\"x\":1}","valueType":"object"}` |
| YAML null | `{"value":null}` | `{"value":"null","valueType":"null"}` |

When parsing JSON, the tool rejects non-finite numbers, negative zero, and integers outside JavaScript’s safe integer range before writing. This also applies to numbers nested in arrays and objects.

### Obsidian desktop CLI

Desktop tools use Obsidian’s active file, link index and view settings. For example, `obsidian_base_query` returns JSON rows in view order with computed formula values by default. Passing `permanent:true` to `obsidian_cli_delete` permanently deletes the file.

<details>
<summary>Files, properties, Bases, daily notes and tasks, with parameter examples</summary>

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
| `obsidian_base_query` | Query filtered, sorted rows and computed columns through the desktop CLI, e.g. `{"path":"Projects.base","view":"In review"}`. Omit `view` for the first view. Select by `{"file":"Projects.base"}`, vault path or active Base. Get JSON rows by default or request native `csv`, `tsv`, `md` or `paths` text |

</details>

<details>
<summary>Templates, workspaces, history, desktop administration, Sync and Publish</summary>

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

**Plugin development and desktop inspection**　Reload plugins, capture screenshots, inspect DOM/CSS and read logs or errors. Use `obsidian_dev_debug` to start or stop capture.

`obsidian_plugin_reload`, `obsidian_dev_debug`, `obsidian_dev_screenshot`, `obsidian_dev_dom`, `obsidian_dev_css`, `obsidian_dev_console`, `obsidian_dev_errors`

**Desktop Sync and Publish**　Pause or resume Sync, inspect status and deleted files, preview Publish changes, publish or withdraw files. Requires the relevant subscription.

`obsidian_sync`, `obsidian_sync_status`, `obsidian_sync_deleted`, `obsidian_publish_site`, `obsidian_publish_status`, `obsidian_publish_list`, `obsidian_publish_add`, `obsidian_publish_remove`, `obsidian_publish_open`

</details>

### Optional command-line tools

DSH checks for these executables when it loads the plugin. Reload the plugin after installing one to register its tools.

| Command | DSH tools | Purpose |
| --- | --- | --- |
| `defuddle` | `obsidian_extract_web` | Extract an article from a URL, a vault HTML file or an HTML string. The default output is Markdown. Use `format:"json"` to include metadata. |
| `knap` | `obsidian_knap_validate`, `obsidian_knap_render`, `obsidian_knap_batch` | Generate notes from templates and CSV or JSON. Preview paths with `dryRun:true`. Replacing existing files requires `overwrite:true`. |
| `ob` (`obsidian-headless`) | `obsidian_headless_*` | Run `ob login` in your terminal to use Sync and Publish without the desktop app. Publishing defaults to a preview. Pass `yes:true` to publish. |

## Update or uninstall

Run the install command again to update. Use `dsh plugin --profile web list` to check the installed version and `dsh plugin --profile web remove dsh-obsidian` to uninstall.

## Development

The plugin requires Node.js ≥ 22.12.0. When running DSH from npm or source, use a Node.js version supported by your DSH host as well. [DSH host upgrade guide](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.4.1-alpha.1/docs/upgrade-guide/v0.2.3-alpha.1/node-24-22-3/guide.md)

```sh
npm ci
npm run typecheck
npm test
npm run build
```

## License

[MIT](LICENSE) © 2026 MingZeng
