import { spawn, type ChildProcess, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { access } from 'node:fs/promises'
import path from 'node:path'

export interface RunResult { stdout: string; stderr: string }
interface RunOptions { cwd?: string; signal?: AbortSignal; input?: string }

export async function run(cmd: string, args: string[], opts: RunOptions = {}): Promise<RunResult> {
  let executable = await resolveCommand(cmd, opts.signal)
  // npm exposes its JS CLIs as .cmd shims on Windows. Calling the documented
  // entry point with Node keeps template filters and URLs as literal argv.
  if (process.platform === 'win32' && /\.cmd$/i.test(executable)) {
    const entry = await companionEntry(executable)
    if (entry) {
      executable = process.execPath
      args = [entry, ...args]
    }
  }
  opts.signal?.throwIfAborted()
  return new Promise((resolve, reject) => {
    const child = spawnCommand(executable, args, opts, 'pipe')
    let stdout = ''
    let stderr = ''
    child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk })
    child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk })
    child.stdin.on('error', (error: NodeJS.ErrnoException) => { if (error.code !== 'EPIPE') reject(error) })
    child.stdin.end(opts.input)
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolve({ stdout, stderr })
      else reject(new Error(`${cmd} exited with code ${code}: ${stderr.trim()}`))
    })
  })
}

const companionBins = new Map([
  ['knap', ['knap', 'dist/cli.js']],
  ['defuddle', ['defuddle', 'dist/cli.js']],
  ['ob', ['obsidian-headless', 'cli.js']],
])

async function companionEntry(shim: string): Promise<string | undefined> {
  const parts = companionBins.get(path.win32.basename(shim, '.cmd').toLowerCase())
  if (!parts) return undefined
  const binDir = path.dirname(shim)
  const modules = path.basename(binDir) === '.bin' ? path.dirname(binDir) : path.join(binDir, 'node_modules')
  const candidate = path.join(modules, ...parts)
  try { await access(candidate); return candidate } catch { return undefined }
}

const availabilityCache = new Map<string, boolean>()

export async function binaryAvailable(cmd: string, signal?: AbortSignal): Promise<boolean> {
  signal?.throwIfAborted()
  const cached = availabilityCache.get(cmd)
  if (cached !== undefined) return cached
  const executable = await resolveCommand(cmd, signal)
  signal?.throwIfAborted()
  let available = false
  try {
    available = await new Promise<boolean>((resolve) => {
      const child = spawnCommand(executable, ['--version'], { signal }, 'ignore')
      child.on('error', () => resolve(false))
      child.on('exit', (code) => resolve(code === 0))
    })
  } catch {
    available = false
  }
  signal?.throwIfAborted()
  availabilityCache.set(cmd, available)
  return available
}

async function resolveCommand(cmd: string, signal?: AbortSignal): Promise<string> {
  if (process.platform !== 'win32') return cmd
  const hasPath = cmd.includes('\\') || cmd.includes('/') || path.win32.isAbsolute(cmd)
  const hasExecutableExtension = /\.(?:com|exe|bat|cmd)$/i.test(cmd)
  const suffixes = hasExecutableExtension ? [''] : windowsPathExtensions()
  const names = [...new Set(suffixes.map((suffix) => `${cmd}${suffix}`))]
  const candidates = hasPath
    ? names
    : (process.env.PATH ?? '').split(path.delimiter).filter(Boolean).flatMap((dir) =>
        names.map((name) => path.win32.join(dir.replace(/^"|"$/g, ''), name)))
  for (const candidate of candidates) {
    signal?.throwIfAborted()
    try {
      await access(candidate)
      return candidate
    } catch {
      // Try the next PATHEXT candidate.
    }
  }
  return cmd
}

function windowsPathExtensions(): string[] {
  return (process.env.PATHEXT ?? '.COM;.EXE;.BAT;.CMD')
    .split(';')
    .filter(Boolean)
    .map((ext) => ext.toLowerCase())
}

function spawnCommand(cmd: string, args: string[], opts: RunOptions, stdio: 'pipe'): ChildProcessWithoutNullStreams
function spawnCommand(cmd: string, args: string[], opts: RunOptions, stdio: 'ignore'): ChildProcess
function spawnCommand(cmd: string, args: string[], opts: RunOptions, stdio: 'pipe' | 'ignore') {
  const isWindowsScript = process.platform === 'win32' && /\.(?:bat|cmd)$/i.test(cmd)
  if (!isWindowsScript) {
    return stdio === 'pipe'
      ? spawn(cmd, args, { ...opts, stdio: 'pipe' })
      : spawn(cmd, args, { ...opts, stdio: 'ignore' })
  }
  if ([cmd, ...args].some((value) => /[%!&|<>^"();\r\n]/.test(value))) {
    throw new Error('refusing unsafe arguments for a Windows command script')
  }
  const comspec = process.env.ComSpec ?? process.env.COMSPEC ?? 'cmd.exe'
  const commandLine = [quoteWindowsArg(cmd), ...args.map(quoteWindowsArg)].join(' ')
  const shellCommand = commandLine.startsWith('"') ? `"${commandLine}"` : commandLine
  return spawn(comspec, ['/d', '/s', '/c', shellCommand], {
    ...opts,
    stdio: stdio,
    windowsVerbatimArguments: true,
  })
}

function quoteWindowsArg(value: string): string {
  if (value !== '' && !/\s/.test(value)) return value
  return `"${value.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\*)$/, '$1$1')}"`
}
