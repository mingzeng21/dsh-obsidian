# dsh-obsidian

把 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（`dsh`）连接到本地 [Obsidian](https://obsidian.md) vault。因为一个 Obsidian vault 本质上就是磁盘上的一堆 Markdown 文件，所以你的 `dsh` agent 可以直接搜索、读取、写入、移动和删除（移入回收站）笔记——**不需要 MCP server，也不需要 OAuth**。

[![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com) [![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE) [![Node: >=22.12.0](https://img.shields.io/badge/Node-%3E%3D22.12.0-339933.svg)](https://nodejs.org) [![dsh: v0.2.3-alpha.3 verified](https://img.shields.io/badge/dsh-v0.2.3--alpha.3%20verified-2ea44f.svg)](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.2.3-alpha.3)

中文 | [English](README.en.md)

## 它能帮你做什么

插件启动时会找到配置的 vault，或从 Obsidian 自动探测。默认提供 15 个工具，用于笔记读写、搜索、反链查询和 Canvas 编辑。启用可用的 Obsidian CLI 后，可操作桌面当前笔记、原生搜索和正文、查询属性与标签，也可使用 Bases、日记、任务和链接分析。

## 特性

- **Canvas 局部编辑**　可以让 agent 把评审流程画成 `.canvas`，再按 ID 修改某个节点的文字或某条连线的标签。保存前会校验节点和连线，保留其余内容和图层顺序。
- **Bases 视图查询**　可以让 agent 创建项目表，再问“哪些项目待评审？”。启用 `useCli` 并在 Obsidian 桌面端打开对应的 vault 后，agent 可以按视图名查询，返回行的顺序和公式值由 Obsidian 计算。
- **零依赖服务器** —— 直接读写 vault 文件系统，无需 Local REST API 社区插件，也无需常驻 MCP server。
- **默认安全** —— 删除只把笔记移入 `.trash/`（可逆）、路径无法越出 vault 根目录、绝不触碰 `.obsidian/`。

## 工作原理

```text
dsh agent 调用 obsidian_* 工具
   │
   ▼
VaultAccess 接口
   ├─ FsAccess（默认）—— vault 文件、笔记属性和 Markdown 链接
   └─ CliAccess（启用 CLI 时）—— 桌面笔记与搜索、属性与标签、移动、Bases、日记、任务和链接分析
```

插件优先使用显式配置的 `vaultPath`，否则从 `obsidian.json` 探测。启用 `useCli` 后，插件核对桌面端所选 vault 的路径，将属性修改和笔记移动交给可用的 CLI，并可使用桌面上下文、搜索、属性与标签索引、Bases、日记、任务和链接分析。文件系统模式也支持属性修改和链接更新。属性操作会回读文件核对结果。

## 安装

```sh
dsh plugin --profile web add dsh-obsidian
```

把 `web` 换成你运行 agent 所用的 profile（`web`、`headless`、`tui` 等）。

## 更新

重跑 `add` 即会拉取最新版（`latest`）：

```sh
dsh plugin --profile web add dsh-obsidian
```

或锁定具体版本：

```sh
dsh plugin --profile web add dsh-obsidian@0.2.10
```

更新后重启 harness（`dsh web`）或刷新 Web UI；用 `dsh plugin --profile web list` 确认版本。

## 卸载

```sh
dsh plugin --profile web remove dsh-obsidian
```

## 配置

在 DSH v0.2.3-alpha.3 的 Web 界面中，打开 **插件 → dsh-obsidian → obsidian 组件 → 配置**，修改后点击 **保存配置**。留空 `vaultPath` 会自动探测 vault，DSH 宿主日志会记录实际使用的路径。也可以在 profile 的 `cordis.patch.yml` 中配置。

| 键 | 默认值 | 说明 |
| --- | --- | --- |
| `vaultPath` | （自动探测） | vault 的绝对路径；留空则按平台从 `obsidian.json` 自动探测当前打开的 vault |
| `useCli` | `false` | 启用桌面 CLI 工具，包括活动笔记、原生搜索、正文编辑和全库属性与标签查询 |
| `vaultWorkspaceOnly` | `false` | 仅向工作目录位于 vault 内的 agent 提供 `obsidian_*` 工具；没有工作目录的 agent 不会获得工具 |
| `excludeDirs` | `[".obsidian", ".git", ".trash"]` | 搜索/列出时排除的目录 |

### 路径与 Windows 兼容性

- 工具返回的路径始终是相对于 vault 根目录、使用 `/` 的路径；输入可以使用 `/` 或 `\\`。
- 工具路径参数必须是相对路径。Unix 绝对路径、Windows 盘符路径和 UNC 绝对路径都会被拒绝；配置中的 `vaultPath` 可以是 Windows 本地路径或 UNC vault 根目录。
- Windows 上笔记路径按大小写不敏感处理，并识别 `.md`、`.MD` 等大小写变体；Unix 保持大小写敏感与 `.md` 语义。
- 搜索会去除 CRLF 的 `\\r`，保留 Unicode 路径和正文；`ripgrep` 只是可选加速器，不可用或执行失败时自动使用内置扫描。
- vault 自动探测优先使用当前平台的 `obsidian.json` 位置（Windows `%APPDATA%`、macOS `Library/Application Support`、Linux `.config`），再尝试其他已知位置。CLI 支持 `.exe`/`.cmd` 形式，不可用时自动回退文件系统实现。

## 工具

| 工具 | 作用 |
| --- | --- |
| `obsidian_list` | 按扩展名列出文件（如 `{"ext":"canvas"}` 或 `{"ext":"base"}`），默认列出 Markdown 笔记。支持子目录和条数限制 |
| `obsidian_search` | 全文检索，返回匹配行 + 上下文（大小写不敏感；Windows 识别 `.md` 大小写变体） |
| `obsidian_read` | 按路径读取 Markdown 笔记、Canvas JSON 或 Bases YAML，并返回笔记的 frontmatter（如有） |
| `obsidian_frontmatter` | 只读笔记的 YAML 属性 |
| `obsidian_backlinks` | 找出链接到某篇笔记的笔记（`[[wikilink]]`） |
| `obsidian_write` | 用完整内容创建或覆盖 Markdown、Canvas 或 Bases 文件，自动创建父目录 |
| `obsidian_canvas_add_node` | 按 `path` 和 `item` 增加文字、文件、链接或分组节点。例如 `{"type":"text","x":0,"y":0,"width":200,"height":80,"text":"评审"}`。省略 `item.id` 时返回自动生成的 ID。 |
| `obsidian_canvas_add_edge` | 按节点 ID 新增连线。例如 `{"path":"评审.canvas","item":{"fromNode":"draft","toNode":"review","label":"送审","toEnd":"arrow"}}`。 |
| `obsidian_canvas_edit` | 按 ID 修改现有节点或连线的指定字段，例如 `{"path":"评审.canvas","id":"review","changes":{"text":"等待验收"}}` |
| `obsidian_base_query` | 用桌面 CLI 查询指定视图，返回筛选、排序和公式计算后的行。例如 `{"path":"项目.base","view":"待评审"}`。省略 `view` 时查询第一个视图。可用 `{"file":"项目.base"}`、库内路径或活动 Base 查询；默认返回 JSON 行，`format` 还支持 `csv`、`tsv`、`md`、`paths` 文本 |
| `obsidian_append` | 向笔记末尾追加内容 |
| `obsidian_move` | 移动或重命名笔记。文件系统模式保留表格别名并跳过代码示例，CLI 模式遵循桌面端的链接更新设置 |
| `obsidian_delete` | 把笔记移入 `.trash/`（可逆，绝不永久删除） |
| `obsidian_set_property` | 设置或更新笔记的单个 frontmatter 属性（YAML） |
| `obsidian_delete_property` | 删除笔记的某个 frontmatter 属性 |
| `obsidian_tags` | 列出 vault 中所有标签及使用次数 |

以下工具仅在启用并成功探测到桌面 CLI 时注册。结果保留原生命令的文本输出，包括空结果提示。日记遵循目标库的 Daily Notes 设置，任务行号从 1 开始。

| 工具 | 作用 |
| --- | --- |
| `obsidian_files` | 按桌面索引列出文件，可用 `folder`、`ext` 过滤，`total:true` 返回总数。 |
| `obsidian_bases` | 列出当前库的所有 `.base` 文件。 |
| `obsidian_cli_backlinks` | 查询指定或活动文件的原生反链索引，支持 `counts`、`total` 和 JSON、TSV、CSV 输出。 |
| `obsidian_property_set` | 按笔记名、路径或活动笔记写属性。`type` 支持 `text`、`list`、`number`、`checkbox`、`date`、`datetime`，`value` 传 CLI 字符串。 |
| `obsidian_property_remove` | 从指定或活动笔记移除一个属性。 |
| `obsidian_cli_move` | 按文件名、路径或活动文件移动，`to` 可传目标目录或新文件路径，链接随桌面设置更新。 |
| `obsidian_rename` | 在原目录重命名指定或活动文件，由桌面端处理扩展名及链接。 |
| `obsidian_cli_delete` | 交给桌面 CLI 移入回收站，返回原生命令的状态消息。显式传 `permanent:true` 会跳过回收站。 |
| `obsidian_base_views` | 列出桌面当前打开的 Base 的视图。 |
| `obsidian_base_create` | 在指定 Base 视图中新建一条笔记，可传 `name`、`content`，用 `open` 和 `newtab` 打开。 |
| `obsidian_file`、`obsidian_cli_read` | 查看桌面文件信息或读取正文；省略目标使用该库的活动笔记，也可传 `file` 或 `path` |
| `obsidian_open`、`obsidian_create` | 打开文件或创建笔记。新标签页打开用 `{"path":"项目/方案.md","newtab":true}`；创建后打开需加 `open:true` |
| `obsidian_cli_search`、`obsidian_search_context`、`obsidian_search_open` | 原生搜索返回文件、返回带行号的匹配，或打开搜索面板。前两项支持目录、大小写和文件数限制，例如 `{"query":"TokenBlue","path":"项目","case":true,"format":"json"}` |
| `obsidian_cli_append`、`obsidian_prepend` | 在活动或指定笔记追加、前插正文，支持 `heading` 和 `inline`；未指定标题时，前插位置在 YAML 属性之后 |
| `obsidian_random`、`obsidian_random_read`、`obsidian_unique` | 按可选目录随机打开或读取笔记；按库的「唯一笔记创建器」设置创建笔记（需启用该核心插件） |
| `obsidian_properties`、`obsidian_aliases`、`obsidian_property_read` | 列全库属性及频次、列别名及来源、按键读单个值。统计用 `{"counts":true,"sort":"count","format":"json"}`；读取活动笔记属性用 `{"name":"status"}` |
| `obsidian_cli_tags`、`obsidian_tag` | 查询原生标签索引；按标签列文件用 `{"name":"team/review","verbose":true}` |
| `obsidian_daily_path`、`obsidian_daily_read`、`obsidian_daily` | 分别获取当天的预期路径、读取、打开日记。只查路径不会创建文件；读取或打开时 Obsidian 可以按模板创建日记 |
| `obsidian_daily_append`、`obsidian_daily_prepend` | 追加或前插 `content`，支持 `heading`、`inline`、`open`、`paneType` |
| `obsidian_tasks` | 列出全库、单篇、活动笔记或今日日记中的任务。支持 `todo`、`done`、自定义 `status`、计数和格式。例如 `{"daily":true,"todo":true,"format":"json"}` |
| `obsidian_task` | 用 `ref` 或目标笔记和行号读取、勾选、取消、切换或设置自定义状态。例如 `{"ref":"项目/计划.md:8","done":true}` |
| `obsidian_links`、`obsidian_unresolved` | 查单篇笔记的出链或全库未解析链接。未解析链接支持次数和来源，例如 `{"counts":true,"verbose":true,"format":"json"}` |
| `obsidian_orphans`、`obsidian_deadends` | 分别列出无入链、无出链文件。支持原生 `all` 和 `total` 选项，文件范围以桌面索引为准（1.15.1 默认也会列出 .txt 文件） |

**原生模板**　列出模板，读取并展开日期、时间和标题变量，向活动笔记插入模板。

`obsidian_templates`, `obsidian_template_read`, `obsidian_template_insert`

**笔记结构和统计**　查询标题大纲、字数与字符数、目录信息和子目录。

`obsidian_outline`, `obsidian_wordcount`, `obsidian_folder`, `obsidian_folders`

**库、书签和工作区**　查看或打开已注册的库，列出或添加书签、操作标签页和布局、查看最近文件，使用网页查看器打开 URL。

`obsidian_vault_open`, `obsidian_vault`, `obsidian_vaults`, `obsidian_bookmarks`, `obsidian_bookmark`, `obsidian_workspace`, `obsidian_workspaces`, `obsidian_workspace_save`, `obsidian_workspace_load`, `obsidian_workspace_delete`, `obsidian_tabs`, `obsidian_tab_open`, `obsidian_recents`, `obsidian_web`

**历史与恢复**　列出、读取、比较和恢复本地或 Sync 版本。还原操作会改写所选笔记。

`obsidian_history`, `obsidian_history_list`, `obsidian_history_read`, `obsidian_history_restore`, `obsidian_history_open`, `obsidian_diff`, `obsidian_sync_history`, `obsidian_sync_read`, `obsidian_sync_restore`, `obsidian_sync_open`

**桌面应用管理**　执行命令、查询快捷键、管理插件、主题和 CSS 片段，以及重载库和重启应用。

`obsidian_commands`, `obsidian_command`, `obsidian_hotkeys`, `obsidian_hotkey`, `obsidian_plugins`, `obsidian_plugins_enabled`, `obsidian_plugin`, `obsidian_plugin_enable`, `obsidian_plugin_disable`, `obsidian_plugin_install`, `obsidian_plugin_uninstall`, `obsidian_plugins_restrict`, `obsidian_themes`, `obsidian_theme`, `obsidian_theme_set`, `obsidian_theme_install`, `obsidian_theme_uninstall`, `obsidian_snippets`, `obsidian_snippets_enabled`, `obsidian_snippet_enable`, `obsidian_snippet_disable`, `obsidian_reload`, `obsidian_restart`

**插件开发与桌面检查**　重载插件、截图、检查 DOM/CSS、查看日志及错误。使用 dev_debug 开启或停止捕获。

`obsidian_plugin_reload`, `obsidian_dev_debug`, `obsidian_dev_screenshot`, `obsidian_dev_dom`, `obsidian_dev_css`, `obsidian_dev_console`, `obsidian_dev_errors`

**桌面同步和发布**　暂停或恢复同步、查看状态及删除记录、预览发布变更、发布或撤下文件。需要相应订阅。

`obsidian_sync`, `obsidian_sync_status`, `obsidian_sync_deleted`, `obsidian_publish_site`, `obsidian_publish_status`, `obsidian_publish_list`, `obsidian_publish_add`, `obsidian_publish_remove`, `obsidian_publish_open`

**无桌面 Sync 与 Publish**　安装官方 `obsidian-headless`，在自己的终端用 `ob login` 登录，再加载插件。检测到 `ob` 后即可使用 `obsidian_headless_*`，无需桌面 CLI。工具名对应 `ob` 子命令，将连字符换为下划线。例：`obsidian_headless_sync_status`、`obsidian_headless_sync`、`obsidian_headless_publish`。发布默认预览，传 `yes:true` 才实际发布。加密库如需输入密码，请在终端完成首次绑定。

**网页正文**　安装官方 `defuddle` CLI 后重新加载插件。`obsidian_extract_web` 接收 `url`、库内 HTML 文件 `path` 或 `html` 字符串，默认返回 Markdown。`format:"json"` 包含元数据；`property:"title"` 单独读取标题。

**模板批处理**　安装官方 `knap` CLI 后重新加载插件。`obsidian_knap_validate` 检查模板，`obsidian_knap_render` 渲染单篇，`obsidian_knap_batch` 接收 CSV、JSON 数组、JSON 文件目录或内联记录。例：`{"template":"模板/书.md","data":"书单.csv","outputDir":"读书","filename":"{{ title | safe_name }}.md","dryRun":true}`。去掉 `dryRun` 写入；已有文件需显式 `overwrite:true`，同一批内重名会报错。

所有工具的路径参数都相对于 vault 根目录（例如 `Folder/Note.md`）；返回给 agent 的路径统一使用 `/`。

## 安全性

- **路径越界防护** —— 所有路径参数都会解析并校验必须落在 vault 根目录内，越界（`../`、Unix/Windows 绝对路径或 UNC 路径）一律拒绝。
- **删除可逆** —— `obsidian_delete` 只把笔记移入 vault 的 `.trash/`，绝不永久删除。
- **不碰 `.obsidian/`** —— 搜索与列出默认排除 `.obsidian/`、`.git/`、`.trash/`。
- **保护 frontmatter 与 wikilink** —— 读取/写入不会破坏 YAML 属性和 `[[链接]]`（除非任务明确要求改）。

## 环境要求

- [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（`dsh`）
- 插件需要 Node.js ≥ 22.12.0。通过 npm 或源码启动 dsh v0.2.3-alpha.3 时，宿主需要满足 `^24.22.3 || >=26.13.1` 的 Node.js 版本。[DSH 宿主升级指南](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.3-alpha.3/docs/upgrade-guide/v0.2.3-alpha.1/node-24-22-3/guide.zh.md)

已在 macOS 和 Node.js 24.22.3 上，使用 dsh v0.2.3-alpha.3 的源码构建验证 `dsh-obsidian@0.2.8`。Web 配置页正常加载，默认模式下成功注册了 12 个工具。在临时 vault 中通过了笔记写入、列出、读取和搜索验证。保存 `vaultPath` 和 `vaultWorkspaceOnly` 后，工具立即切换到新的 vault 和可见范围。该版本使用项目锁定依赖和该版本 DSH 的类型声明均通过类型检查，构建和 120 项测试也均通过。

此前已使用 npm 发布的 dsh v0.2.2-rc.4 验证过 `dsh-obsidian@0.2.8` 的工具注册、笔记读写和配置热更新。在 dsh v0.2.2-rc.1 上验证过 `dsh-obsidian@0.2.6` 的工具注册、临时 vault 读写和 Web profile 的 `vaultWorkspaceOnly`。在 dsh v0.2.1-alpha.3 上验证过 Web profile 加载，在 v0.2.0-rc.2 上验证过 bundle 加载、12 个工具注册和临时 vault 的列出与读取。更早的验证覆盖 v0.1.7-rc.2、v0.1.5-alpha.1、v0.1.3-alpha.2、v0.1.3-alpha.1、v0.1.2-rc.1、v0.1.2-alpha.5、v0.1.2-alpha.4、v0.1.2-alpha.3、v0.1.2-alpha.2、v0.1.2-alpha.1、v0.1.1-rc.2 与 v0.1.0-rc.8。

## 开发

```sh
npm install
npm run build      # tsdown → lib/
npm run typecheck  # tsc --noEmit
npm test           # vitest
```

## 更新日志

### 0.2.10

- 属性写入和删除后会回读笔记，核对值、类型或字段是否已移除。即使 CLI 以退出码 0 返回错误，工具也会报告失败。
- 修复表格别名链接（如 `[[初稿\|查看]]`）在反链查询和重命名时被漏掉、代码示例被误改的问题。CLI 模式遵循桌面端的链接更新设置。选择“仅此一次”后，下次重命名仍会询问。
- 新增 `obsidian_base_query`，通过桌面 CLI 返回 Bases 视图筛选、排序后的行和公式列。写入 `.base` 时也会检查排序方向，以及列和排序引用的公式是否已定义。
- 新增 `obsidian_canvas_edit`，按 ID 编辑现有节点或连线。找不到 ID、字段无效或连线指向不存在的节点时，工具会保留原画布。

以上功能已在 macOS 的 Obsidian 1.15.1 桌面端验证，131 个自动化测试、类型检查和构建均通过。

### 0.2.9

- 支持列出、读取和写入 Canvas（`.canvas`）与 Bases（`.base`）文件。写入前校验画布节点、连线及 Bases 视图结构。两个样例已在 Obsidian 桌面端 1.15.1 验证渲染。[b2881ce](https://github.com/mingzeng21/dsh-obsidian/commit/b2881cec6805ff965f5e20db7cd54dd69c8bbae5)
- 适配 DSH v0.2.3-alpha.3 的 `agent/created` 事件类型。已验证 Web 配置、12 个工具的注册和工作区可见范围随配置生效。[eb606fb](https://github.com/mingzeng21/dsh-obsidian/commit/eb606fb8de1296577fceefb07bfa9685d22bc296)

### 0.2.8

- 在 DSH Web 的 Obsidian 组件页添加配置表单，可编辑 vault 路径、CLI 开关、工作区限制和排除目录。保存后配置即时生效，宿主日志会记录实际使用的 vault 路径。 [Issue #5](https://github.com/mingzeng21/dsh-obsidian/issues/5)

### 0.2.7

- 修复 `obsidian_backlinks` 在大 vault 上耗时过长的问题。每次调用只构建一次笔记路径索引，移动笔记时的链接更新也复用这个索引。[Issue #4](https://github.com/mingzeng21/dsh-obsidian/issues/4)
- `obsidian_backlinks`、`obsidian_search` 和 `obsidian_tags` 支持取消运行中的扫描。

### 0.2.6

- 新增 `vaultWorkspaceOnly` 配置：可选择只向工作目录位于 vault 内的 agent 提供 `obsidian_*` 工具；默认关闭，保持现有跨工作区用法。

如果只想让 vault 内的 DSH 工作区看到 Obsidian 工具，在所用 profile 的 `cordis.patch.yml` 中设置：

```yaml
- id: obsidian
  config:
    vaultPath: /你的/ObsidianVault/绝对路径
    vaultWorkspaceOnly: true
```

### 0.2.5

- 修复 Windows 下 `.cmd` 命令脚本被重复加引号的问题，路径或参数包含空格、Unicode 字符时也能正确调用。

### 0.2.4

- 全面加固 Windows 兼容性：agent-facing 路径统一使用 `/`，同时接受 `\\` 输入，并拒绝盘符/UNC 绝对路径越界。
- 修复 Windows 下搜索、反链、移动/删除返回路径与 wikilink 重写；覆盖 CRLF、Unicode 和 `.MD` 等大小写扩展名。
- 支持 Windows `.exe`/`.cmd` 形式的 `ripgrep` 与 Obsidian CLI；外部命令不可用或失败时自动回退到内置实现。

### 0.2.3

- 修复 `dsh` v0.1.2-alpha.2/alpha.3 移除 `@deepseek-ai/dsh-tools` 的 `JsonValue` 转出后，插件源码无法 typecheck/build 的兼容性问题；保留对旧版 dsh 的兼容。

### 0.2.2

- `obsidian_tags` 与内联 `#标签` 提取支持中文等 Unicode 字符。
- `obsidian_backlinks` / `obsidian_move` 按 Obsidian 规则唯一解析 `[[链接]]`：同名笔记不再被误判，歧义链接不再被误改。
- `obsidian_set_property` / `obsidian_delete_property` 编辑属性时保留原有 YAML 注释、锚点/别名与多行格式，不再整块重写。
- 稳定性：`obsidian_move` 链接更新改为原子写；跨文件系统移动/删除自动回退；搜索在有/无 ripgrep 时结果一致。

## 许可证

[MIT](LICENSE) © 2026 MingZeng
