import path from 'node:path'
import { lstat, realpath } from 'node:fs/promises'
import { guardPath } from './vault-path.js'

// Output files or their parents may not exist yet. Resolve the closest existing
// ancestor so a symlink inside the vault cannot redirect the external command.
export async function companionPath(root: string, relative: string): Promise<string> {
  const absolute = guardPath(root, relative)
  const base = await realpath(root)
  let ancestor = absolute
  while (ancestor !== root) {
    try { await lstat(ancestor); break } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
    ancestor = path.dirname(ancestor)
  }
  const resolved = await realpath(ancestor)
  const fromRoot = path.relative(base, resolved)
  if (fromRoot === '..' || fromRoot.startsWith('..' + path.sep) || path.isAbsolute(fromRoot)) throw new Error('Path resolves outside the vault')
  return absolute
}
