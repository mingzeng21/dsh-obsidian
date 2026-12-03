import { detectVaultRootFromAppConfig, resolveVaultRoot } from './vault-path.js'
import { binaryAvailable, run } from './spawn.js'
import { FsAccess } from './fs-access.js'
import { CliAccess } from './cli-access.js'
import type { VaultAccess } from './access.js'

async function obsidianCliAvailable(): Promise<boolean> {
  try {
    const { stdout } = await run('obsidian', ['version'])
    return /^\d+\.\d+\.\d+\b/m.test(stdout.trim())
  } catch {
    return false
  }
}

export interface AccessConfig {
  vaultPath?: string
  useCli: boolean
  excludeDirs: string[]
}

export interface AccessSetup {
  vaultRoot: string
  access: VaultAccess
  companions?: readonly string[]
}

export interface SetupDeps {
  detectVaultRoot: () => Promise<string | null>
  cliAvailable: () => Promise<boolean>
}

export async function setupAccess(
  config: AccessConfig,
  deps: SetupDeps = { detectVaultRoot: detectVaultRootFromAppConfig, cliAvailable: obsidianCliAvailable },
): Promise<AccessSetup> {
  const detected = await deps.detectVaultRoot()
  const vaultRoot = resolveVaultRoot(config.vaultPath, detected)
  const useCli = config.useCli && (await deps.cliAvailable())
  const access = useCli ? new CliAccess(vaultRoot, config.excludeDirs) : new FsAccess(vaultRoot, config.excludeDirs)
  const companions = await Promise.all(['ob', 'defuddle', 'knap'].map(async tool => (await binaryAvailable(tool)) ? tool : undefined))
  return { vaultRoot, access, companions: companions.filter(tool => tool !== undefined) }
}
