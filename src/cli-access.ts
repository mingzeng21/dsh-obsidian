import { workflowArgs, type Workflow, type WorkflowArgs } from './cli-workflows.js'
import path from 'node:path'
import { mkdir, readFile, realpath, stat } from 'node:fs/promises'
import { FsAccess } from './fs-access.js'
import { run } from './spawn.js'
import { guardPath, normalizeVaultPath } from './vault-path.js'
import type { BaseQueryTarget, FrontmatterData, MoveResult } from './access.js'
import type { JsonValue } from './json-value.js'

function cliError(output: string): string | undefined {
  return output.split(/\r?\n/).find(line => /^(?:Error\b|Command .+ not found\b)/i.test(line.trim()))
}

export class CliAccess extends FsAccess {
  private async command(args: string[], signal?: AbortSignal): Promise<string> {
    const { stdout, stderr } = await this.invoke(args, signal)
    const error = cliError(stdout) ?? cliError(stderr)
    if (error) throw new Error(error)
    return stdout.trim()
  }

  private invoke(args: string[], signal?: AbortSignal) {
    return run('obsidian', [`vault=${path.basename(this.vaultRoot)}`, ...args], { cwd: this.vaultRoot, signal })
  }

  // An unregistered cwd can make the CLI fall back to a different, active vault.
  private async checkVault(signal?: AbortSignal): Promise<void> {
    const selected = await this.command(['vault', 'info=path'], signal)
    if (!path.isAbsolute(selected) || path.relative(await realpath(this.vaultRoot), await realpath(selected)) !== '') {
      throw new Error('Obsidian CLI did not select the configured vault')
    }
  }

  async workflow(command: Workflow, args: WorkflowArgs, signal?: AbortSignal): Promise<string> {
    const argv = workflowArgs(this.vaultRoot, command, args)
    await this.checkVault(signal)
    if (command === 'vault:open') {
      // vault:open is TUI-only. The documented open URI also focuses an already-open vault.
      const uri = 'obsidian://open?vault=' + encodeURIComponent(String(args.name))
      if (process.platform === 'win32') await run('rundll32.exe', ['url.dll,FileProtocolHandler', uri], { signal })
      else await run(process.platform === 'darwin' ? 'open' : 'xdg-open', [uri], { signal })
      return 'Requested desktop vault: ' + args.name
    }
    const { stdout, stderr } = await this.invoke(argv, signal)
    const response = stdout.trimEnd()
    const stderrError = cliError(stderr)
    if (stderrError) throw new Error(stderrError)
    if (/^(?:Error: |Command .+ not found\b)/i.test(response)) {
      // The CLI uses stdout and exit code zero both for errors and for literal note/property text.
      if (!(await this.isLiteralRead(command, args, stdout, signal))) throw new Error(response)
    }
    return stdout
  }

  private async isLiteralRead(command: Workflow, args: WorkflowArgs, stdout: string, signal?: AbortSignal): Promise<boolean> {
    if (command !== 'read' && command !== 'daily:read' && command !== 'property:read') return false
    const targetArgs = workflowArgs(this.vaultRoot, 'file', { path: args.path, file: args.file }).slice(1)
    const matches = (value: unknown) => typeof value === 'string' &&
      (stdout === value || stdout === value + '\n' || stdout === value + '\r\n')

    if (command === 'property:read') {
      const { stdout: json } = await this.invoke(['properties', ...(targetArgs.length ? targetArgs : ['active']), 'format=json'], signal)
      if (!json.trimStart().startsWith('{')) return false
      const properties = JSON.parse(json)
      return Object.hasOwn(properties, String(args.name)) && matches(properties[String(args.name)])
    }
    const file = command === 'daily:read'
      ? (await this.invoke(['daily:path'], signal)).stdout.trimEnd()
      : /^path\t([^\r\n]+)/m.exec((await this.invoke(['file', ...targetArgs], signal)).stdout)?.[1]
    if (!file) return false
    const content = await readFile(guardPath(this.vaultRoot, file), 'utf8').catch(() => undefined)
    return matches(content)
  }

  private async changeProperty(notePath: string, key: string, value?: JsonValue): Promise<FrontmatterData> {
    const file = normalizeVaultPath(notePath)
    guardPath(this.vaultRoot, file)
    // YAML preserves nested values and lists without the CLI interpreting separators.
    if (typeof value === 'object' || (typeof value === 'string' && /^\[.*\]$/s.test(value))) return super.setProperty(file, key, value)
    try {
      await this.checkVault()
    } catch {
      return value === undefined ? super.deleteProperty(file, key) : super.setProperty(file, key, value)
    }
    const args = value === undefined ? ['property:remove'] : ['property:set', `value=${value}`]
    if (typeof value === 'number') args.push('type=number')
    if (typeof value === 'boolean') args.push('type=checkbox')
    await this.command([...args, `name=${key}`, `path=${file}`])
    return this.verifiedProperty(file, key, value)
  }

  async move(from: string, to: string, signal?: AbortSignal): Promise<MoveResult> {
    const source = guardPath(this.vaultRoot, from)
    const destination = guardPath(this.vaultRoot, to)
    const oldPath = normalizeVaultPath(path.relative(this.vaultRoot, source))
    const newPath = normalizeVaultPath(path.relative(this.vaultRoot, destination))
    try {
      await this.checkVault(signal)
    } catch {
      signal?.throwIfAborted()
      return super.move(from, to)
    }
    // The native move command interprets extensionless destinations as directories.
    if (!path.extname(newPath)) return super.move(from, to)
    const references = await this.command(['backlinks', `path=${oldPath}`, 'format=json'], signal)
    const rows: { file: string }[] = references === 'No backlinks found.' ? [] : JSON.parse(references)
    const originals = new Map<string, Buffer>()
    for (const { file } of rows) originals.set(file, await readFile(guardPath(this.vaultRoot, file)))
    await mkdir(path.dirname(destination), { recursive: true })
    const timeout = AbortSignal.timeout(30_000)
    try {
      await this.command(['move', `path=${oldPath}`, `to=${newPath}`], signal ? AbortSignal.any([signal, timeout]) : timeout)
    } catch (error) {
      if (timeout.aborted) throw new Error('Check the link-update confirmation in Obsidian and the destination before retrying the move', { cause: error })
      throw error
    }
    await stat(destination)
    let linksUpdated = false
    for (const [file, original] of originals) {
      const current = await readFile(file === oldPath ? destination : guardPath(this.vaultRoot, file))
      if (!current.equals(original)) { linksUpdated = true; break }
    }
    return { from: oldPath, to: newPath, linksUpdated }
  }

  async queryBase(target: string | BaseQueryTarget, view?: string, signal?: AbortSignal): Promise<JsonValue[] | string> {
    const { path: basePath, file, format = 'json' } = typeof target === 'string' ? { path: target } : target
    const [, ...selection] = workflowArgs(this.vaultRoot, 'file', { path: basePath, file })
    if (basePath && path.extname(basePath).toLowerCase() !== '.base') throw new Error('Expected a .base file')
    await this.checkVault(signal)
    const args = ['base:query', ...selection, `format=${format}`]
    if (view !== undefined) args.push(`view=${view}`)
    const { stdout, stderr } = await this.invoke(args, signal)
    const error = cliError(stderr) ?? /^(?:Error: |Command .+ not found\b)[^\r\n]*/i.exec(stdout)?.[0]
    if (error) throw new Error(error)
    if (format !== 'json') return stdout
    const output = stdout.trim()
    if (!output.startsWith('[')) throw new Error(`Obsidian base:query: ${output || 'empty response'}`)
    const rows: unknown = JSON.parse(output)
    if (!Array.isArray(rows) || !rows.every(row => row !== null && typeof row === 'object' && !Array.isArray(row))) {
      throw new Error('Expected Obsidian base:query to return an array of rows')
    }
    return rows
  }

  setProperty(notePath: string, key: string, value: JsonValue): Promise<FrontmatterData> {
    return this.changeProperty(notePath, key, value)
  }

  deleteProperty(notePath: string, key: string): Promise<FrontmatterData> {
    return this.changeProperty(notePath, key)
  }
}
