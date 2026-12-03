import { describe, it, expect, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { registerHeadless } from '../src/headless.js'
import { run } from '../src/spawn.js'

vi.mock('../src/spawn.js', () => ({ run: vi.fn(async () => ({ stdout: 'ok', stderr: '' })) }))
describe('headless tools', () => {
  const registered = new Map()
  registerHeadless({ tools: { register: (tool: any) => registered.set(tool.name, tool) } } as unknown as Context, '/vault')
  const signal = new AbortController().signal
  it.each([[{}, '--dry-run'], [{yes: false}, '--dry-run'], [{yes: true}, '--yes']])('maps publish options %j', async (args, flag) => {
    await registered.get('obsidian_headless_publish').execute(args, { signal })
    expect(run).toHaveBeenLastCalledWith('ob', ['publish', '--path', '/vault', flag], { cwd: '/vault', signal })
  })
  it('does not accept an overriding vault path', async () => {
    await expect(registered.get('obsidian_headless_sync').execute({ path: '/other' }, {signal})).rejects.toThrow()
  })
})
