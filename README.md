# dsh-obsidian

把 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（`dsh`）连接到本地 [Obsidian](https://obsidian.md) vault。因为一个 Obsidian vault 本质上就是磁盘上的一堆 Markdown 文件，所以你的 `dsh` agent 可以直接搜索、读取、写入、移动和删除（移入回收站）笔记——**不需要 MCP server，也不需要 OAuth**。

[![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com) [![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE) [![Node: >=22.12.0](https://img.shields.io/badge/Node-%3E%3D22.12.0-339933.svg)](https://nodejs.org) [![dsh: v0.2.3-alpha.3 verified](https://img.shields.io/badge/dsh-v0.2.3--alpha.3%20verified-2ea44f.svg)](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.2.3-alpha.3)

中文 | [English](README.en.md)

## 它能帮你做什么

装上 `dsh-obsidian` 后，你的 `dsh` agent 就能直接读写本地 Obsidian vault。插件会在启动时自动探测你的 vault（或读取你显式配置的路径），然后把 12 个 `obsidian_*` 工具挂载给 agent，覆盖搜索、读取、写入、追加、移动、删除和反链查询等日常操作。

## 特性

- **Canvas 和 Bases**：可以让 agent 把评审流程画成 `.canvas`，或创建 `.base` 表格来展示笔记的状态属性。`obsidian_write` 保存前会检查 Canvas 的节点和连线，以及 Bases 的 YAML 和视图结构。校验失败时会保留原文件。
- **零依赖服务器** —— 直接读写 vault 文件系统，无需 Local REST API 社区插件，也无需常驻 MCP server。
- **默认安全** —— 删除只把笔记移入 `.trash/`（可逆）、路径无法越出 vault 根目录、绝不触碰 `.obsidian/`。

## 工作原理

```text
dsh agent 调用 obsidian_* 工具
   │
   ▼
VaultAccess 接口
   └─ FsAccess —— node:fs + 自研 frontmatter/wikilink 解析（默认，纯文件系统）
```

启动时插件按「显式 `vaultPath` 优先，否则从 `obsidian.json` 自动探测」解析 vault 根目录；`useCli` 开启且检测到 CLI 时，`property:set`/`property:remove` 委托给 CLI，其余操作始终走 `FsAccess`，任何 CLI 失败都会静默回退到 `FsAccess`。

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
dsh plugin --profile web add dsh-obsidian@0.2.9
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
| `useCli` | `false` | 可用时把 `property:set`/`property:remove` 委托给 `obsidian` CLI |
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
| `obsidian_append` | 向笔记末尾追加内容 |
| `obsidian_move` | 移动/重命名笔记（纯文件系统同步更新 `[[链接]]`） |
| `obsidian_delete` | 把笔记移入 `.trash/`（可逆，绝不永久删除） |
| `obsidian_set_property` | 设置或更新笔记的单个 frontmatter 属性（YAML） |
| `obsidian_delete_property` | 删除笔记的某个 frontmatter 属性 |
| `obsidian_tags` | 列出 vault 中所有标签及使用次数 |

所有工具的路径参数都相对于 vault 根目录（例如 `Folder/Note.md`）；返回给 agent 的路径统一使用 `/`。

## 安全性

- **路径越界防护** —— 所有路径参数都会解析并校验必须落在 vault 根目录内，越界（`../`、Unix/Windows 绝对路径或 UNC 路径）一律拒绝。
- **删除可逆** —— `obsidian_delete` 只把笔记移入 vault 的 `.trash/`，绝不永久删除。
- **不碰 `.obsidian/`** —— 搜索与列出默认排除 `.obsidian/`、`.git/`、`.trash/`。
- **保护 frontmatter 与 wikilink** —— 读取/写入不会破坏 YAML 属性和 `[[链接]]`（除非任务明确要求改）。

## 环境要求

- [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（`dsh`）
- 插件需要 Node.js ≥ 22.12.0。通过 npm 或源码启动 dsh v0.2.3-alpha.3 时，宿主需要满足 `^24.22.3 || >=26.13.1` 的 Node.js 版本。[DSH 宿主升级指南](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.3-alpha.3/docs/upgrade-guide/v0.2.3-alpha.1/node-24-22-3/guide.zh.md)

已在 macOS 和 Node.js 24.22.3 上，使用 dsh v0.2.3-alpha.3 的源码构建验证 `dsh-obsidian@0.2.8`。Web 配置页正常加载，默认模式下成功注册了 12 个工具。在临时 vault 中通过了笔记写入、列出、读取和搜索验证。保存 `vaultPath` 和 `vaultWorkspaceOnly` 后，工具立即切换到新的 vault 和可见范围。当前源码使用项目锁定依赖和该版本 DSH 的类型声明均通过类型检查，构建和 120 项测试也均通过。

此前已使用 npm 发布的 dsh v0.2.2-rc.4 验证过 `dsh-obsidian@0.2.8` 的工具注册、笔记读写和配置热更新。在 dsh v0.2.2-rc.1 上验证过 `dsh-obsidian@0.2.6` 的工具注册、临时 vault 读写和 Web profile 的 `vaultWorkspaceOnly`。在 dsh v0.2.1-alpha.3 上验证过 Web profile 加载，在 v0.2.0-rc.2 上验证过 bundle 加载、12 个工具注册和临时 vault 的列出与读取。更早的验证覆盖 v0.1.7-rc.2、v0.1.5-alpha.1、v0.1.3-alpha.2、v0.1.3-alpha.1、v0.1.2-rc.1、v0.1.2-alpha.5、v0.1.2-alpha.4、v0.1.2-alpha.3、v0.1.2-alpha.2、v0.1.2-alpha.1、v0.1.1-rc.2 与 v0.1.0-rc.8。

## 开发

```sh
npm install
npm run build      # tsdown → lib/
npm run typecheck  # tsc --noEmit
npm test           # vitest
```

## 更新日志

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
