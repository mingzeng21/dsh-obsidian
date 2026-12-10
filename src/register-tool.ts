import type { Context } from '@deepseek-ai/cordis'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'

/**
 * The host registry throws when a tool name is already present in the same
 * scope. Loader entries start concurrently, so another plugin can own a name
 * such as `obsidian_search` before this one registers it. That throw leaves
 * the plugin fiber failed. Skip the colliding tool and keep the rest.
 *
 * The check is the register call itself. A prior lookup can race: both
 * plugins can observe a free name, then one insert wins and the other throws.
 */
export function isDuplicateToolRegistration(error: unknown, name: string): error is Error {
  return error instanceof Error && error.message.startsWith(`tool "${name}" is already registered`)
}

/** Register one tool. A name another plugin already owns is skipped. */
export function registerTool(ctx: Context, tool: ToolDefinition): () => void {
  try {
    return ctx.tools.register(tool)
  } catch (error) {
    if (!isDuplicateToolRegistration(error, tool.name)) throw error
    ctx.logger.warn('skipping tool %s because it is already registered: %s', tool.name, error.message)
    return () => {}
  }
}
