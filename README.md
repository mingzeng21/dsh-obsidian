# dsh-obsidian

在 DeepSeek Harness（DSH）里用自然语言操作本地 Obsidian 笔记库。可以直接整理 Markdown 笔记、更新属性、编辑 Canvas，也可以连接 Obsidian 桌面端，查询 Bases 视图、处理日记和任务。

中文 | [English](README.en.md) · [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) · [Obsidian](https://obsidian.md)

[![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com) [![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE) [![Node: >=22.12.0](https://img.shields.io/badge/Node-%3E%3D22.12.0-339933.svg)](https://nodejs.org) [![DSH: v0.4.1-alpha.1](https://img.shields.io/badge/DSH-v0.4.1--alpha.1-4D6BFE.svg)](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.4.1-alpha.1)

## 快速开始

在运行 agent 的 DSH profile 中安装插件。下面以 `web` 为例，使用终端界面时换成自己的 profile。

```sh
dsh plugin --profile web add dsh-obsidian
```

插件会从 Obsidian 的配置中寻找笔记库。要指定库，打开 **插件 → dsh-obsidian → obsidian 组件 → 配置**，将库的绝对路径填入 `vaultPath`，点击 **保存配置**。DSH 宿主日志会显示实际使用的路径。

安装后，可以在 DSH 对话里试试这条指令。

> 列出库里的 Markdown 笔记，最多 5 篇。选第一篇，读出它的标题和属性。

这一步直接读取本地文件。要操作桌面当前笔记或查询项目看板，请在 Obsidian 中启用 CLI、打开目标库，再在 DSH 插件配置中开启 `useCli`。如果看不到 `obsidian_base_query`，先确认运行 DSH 的环境能执行 `obsidian version`。

## 常用操作

| 想做什么 | 在 DSH 中可以这样说 | 运行条件 |
| --- | --- | --- |
| 更新项目状态 | 把「项目/设计稿.md」的 status 改为「待验收」，再读回来确认。 | 本地笔记库 |
| 编辑流程图 | 在「评审.canvas」里把 ID 为 review 的节点改成「等待验收」，保留现有连线。 | 本地笔记库 |
| 查询项目看板 | 查询「项目看板.base」的「待验收」视图，按视图顺序列出实际返回的行。 | 桌面 CLI |
| 处理日记任务 | 列出我今天日记里未完成的任务，带上行号。 | 桌面 CLI、库中已启用日记 |

## 配置

也可以在当前 profile 的 `cordis.patch.yml` 中设置这些值。

| 配置项 | 默认值 | 作用 |
| --- | --- | --- |
| `vaultPath` | 自动探测 | 指定笔记库的绝对路径。工具操作库内文件时使用相对路径，如 `项目/设计稿.md`。 |
| `useCli` | `false` | 检测到桌面 CLI 后，注册活动笔记、Bases 查询、日记等工具。 |
| `vaultWorkspaceOnly` | `false` | 开启后，仅向工作目录在目标库内的 agent 提供工具。 |
| `excludeDirs` | `[".obsidian", ".git", ".trash"]` | 本地搜索和文件列表跳过的目录。 |

Windows 的 `vaultPath` 支持本地路径和 UNC 路径。库内文件可用正斜杠或反斜杠指定，文件系统工具返回的路径统一使用 `/`。

## 工具参考

### 本地笔记库

| 操作 | 工具 | 行为 |
| --- | --- | --- |
| 查找和读取 | `obsidian_list`、`obsidian_search`、`obsidian_read` | 默认列 Markdown，也可按扩展名列文件。搜索返回匹配行、行号和上下文。 |
| 写入正文 | `obsidian_write`、`obsidian_append` | 写入会创建或覆盖整个文件，追加只在末尾添加正文。写入 Canvas JSON 和 Bases YAML 时会检查结构。 |
| 读写属性 | `obsidian_frontmatter`、`obsidian_set_property`、`obsidian_delete_property` | 读取 YAML 属性，设置或删除单个键后回读核对。 |
| 链接和标签 | `obsidian_backlinks`、`obsidian_tags` | 查找引用目标的双链及来源片段，或按标签统计笔记篇数。 |
| 移动和删除 | `obsidian_move`、`obsidian_delete` | 本地重命名会更新能唯一解析的双链，跳过代码示例。删除会返回文件在库内 `.trash/` 的实际位置。 |
| 编辑 Canvas | `obsidian_canvas_add_node`、`obsidian_canvas_add_edge`、`obsidian_canvas_edit` | 添加节点、按节点 ID 连线或修改已有元素。新增时可以自定 ID，也可使用返回的 ID。 |

#### 2.0 破坏性变更与迁移指南

**直接调用 `obsidian_set_property` 的脚本和工作流需要检查传参。** 已有笔记和插件配置无需迁移。原来传入字符串的调用可以继续使用。

从 2.0 起，`value` 必须是字符串。原来直接传入数字、布尔值、数组、对象或 `null` 的调用会被拒绝。保留 `path` 和 `key`，把原值编码为 JSON 文本，再指定对应的 `valueType`。省略 `valueType` 会原样保存文本，适合版本号和长数字 ID。

| 写入结果 | 1.x 参数片段 | 2.0 参数片段 |
| --- | --- | --- |
| 字符串 | `{"value":"1.10"}` | `{"value":"1.10"}` |
| 数字 | `{"value":5}` | `{"value":"5","valueType":"number"}` |
| 布尔值 | `{"value":true}` | `{"value":"true","valueType":"boolean"}` |
| 数组 | `{"value":["a","b"]}` | `{"value":"[\"a\",\"b\"]","valueType":"array"}` |
| 对象 | `{"value":{"x":1}}` | `{"value":"{\"x\":1}","valueType":"object"}` |
| YAML 空值 | `{"value":null}` | `{"value":"null","valueType":"null"}` |

解析 JSON 时，工具会在写入前拒绝非有限数、负零和超出 JavaScript 安全整数范围的整数，包括嵌套在数组和对象中的这些数值。

### Obsidian 桌面 CLI

桌面工具使用 Obsidian 的活动文件、链接索引和视图设置。例如，`obsidian_base_query` 默认返回 JSON 行，保留视图的排序和公式值；`obsidian_cli_delete` 显式传入 `permanent:true` 会永久删除文件。

<details>
<summary>查看文件、属性、Bases、日记和任务工具及参数示例</summary>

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
| `obsidian_base_query` | 用桌面 CLI 查询指定视图，返回筛选、排序和公式计算后的行。例如 `{"path":"项目.base","view":"待评审"}`。省略 `view` 时查询第一个视图。可用 `{"file":"项目.base"}`、库内路径或活动 Base 查询；默认返回 JSON 行，`format` 还支持 `csv`、`tsv`、`md`、`paths` 文本 |

</details>

<details>
<summary>查看模板、工作区、历史恢复、桌面管理和 Sync / Publish 工具</summary>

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

**插件开发与桌面检查**　重载插件、截图、检查 DOM/CSS、查看日志及错误。使用 `obsidian_dev_debug` 开启或停止捕获。

`obsidian_plugin_reload`, `obsidian_dev_debug`, `obsidian_dev_screenshot`, `obsidian_dev_dom`, `obsidian_dev_css`, `obsidian_dev_console`, `obsidian_dev_errors`

**桌面同步和发布**　暂停或恢复同步、查看状态及删除记录、预览发布变更、发布或撤下文件。需要相应订阅。

`obsidian_sync`, `obsidian_sync_status`, `obsidian_sync_deleted`, `obsidian_publish_site`, `obsidian_publish_status`, `obsidian_publish_list`, `obsidian_publish_add`, `obsidian_publish_remove`, `obsidian_publish_open`

</details>

### 可选命令行工具

DSH 会在加载插件时检测以下可执行文件。安装后重新加载插件即可使用对应工具。

| 命令 | DSH 工具 | 用途 |
| --- | --- | --- |
| `defuddle` | `obsidian_extract_web` | 从网页地址、库内 HTML 文件或 HTML 字符串提取正文。默认返回 Markdown，传 `format:"json"` 可读取元数据。 |
| `knap` | `obsidian_knap_validate`、`obsidian_knap_render`、`obsidian_knap_batch` | 用模板和 CSV / JSON 数据生成笔记。批量生成可用 `dryRun:true` 预览路径，覆盖已有文件需传 `overwrite:true`。 |
| `ob`（`obsidian-headless`） | `obsidian_headless_*` | 在终端运行 `ob login` 后，可在无桌面环境中使用 Sync 和 Publish。发布默认预览，传 `yes:true` 才发布。 |

## 更新与卸载

重新运行安装命令即可更新。用 `dsh plugin --profile web list` 查看已安装版本，用 `dsh plugin --profile web remove dsh-obsidian` 卸载。

## 开发

插件需要 Node.js ≥ 22.12.0。通过 npm 或源码运行 DSH 时，也要满足所用宿主版本的 Node.js 要求。[DSH 宿主升级指南](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.4.1-alpha.1/docs/upgrade-guide/v0.2.3-alpha.1/node-24-22-3/guide.zh.md)

```sh
npm ci
npm run typecheck
npm test
npm run build
```

## 许可证

[MIT](LICENSE) © 2026 MingZeng
