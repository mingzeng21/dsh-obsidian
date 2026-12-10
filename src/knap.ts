import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { registerTool } from './register-tool.js'
import { companionPath } from './companion-path.js'
import { run } from './spawn.js'

const template = { type: 'string', required: true, description: 'Vault-relative Markdown template file.' } as const
const data = { type: 'string', description: 'Vault-relative JSON file; batch also accepts CSV files and JSON directories.' } as const
const output = { schema: { type: 'string' }, render: (_args: unknown, text: string) => [{ type: 'text' as const, text }] } as const

export function registerKnap(ctx: Context, root: string): (() => void)[] {
  async function render(
    mode: 'render' | 'batch', templatePath: string, dataPath: string | undefined,
    variables: unknown, flags: string[], signal: AbortSignal,
  ) {
    if (dataPath !== undefined && variables !== undefined) throw new Error('Choose one data source')
    if (mode === 'batch' && dataPath === undefined && variables === undefined) throw new Error('Batch requires CSV or JSON data')
    const argv = [mode, await companionPath(root, templatePath), ...flags]
    let input: string | undefined
    if (dataPath !== undefined) argv.push('--data', await companionPath(root, dataPath))
    if (variables !== undefined) {
      argv.push('--data', '-')
      input = JSON.stringify(variables)
    }
    const result = await run('knap', argv, { cwd: root, signal, input })
    return result.stdout || result.stderr
  }

  return [
    registerTool(ctx, defineTool({
      name: 'obsidian_knap_validate', description: 'Validate Knap template syntax before rendering.', parameters: { template }, output,
      execute: async (args, execution) => {
        const result = await run('knap', ['validate', await companionPath(root, args.template)], { cwd: root, signal: execution.signal })
        return result.stdout || result.stderr
      },
    })),
    registerTool(ctx, defineTool({
      name: 'obsidian_knap_render', description: 'Render Markdown with Knap from a JSON object or data file.',
      parameters: { template, data, variables: { type: 'object', additionalProperties: true, description: 'Inline JSON variables.' },
        output: { type: 'string', description: 'Optional vault-relative output file. Replaces existing contents.' } }, output,
      execute: async (args, execution) => {
        const flags = args.output === undefined ? [] : ['--output', await companionPath(root, args.output)]
        return render('render', args.template, args.data, args.variables, flags, execution.signal)
      },
    })),
    registerTool(ctx, defineTool({
      name: 'obsidian_knap_batch', description: 'Render one note per CSV row or JSON object. Knap detects duplicate filenames and can preview paths.',
      parameters: { template, data, rows: { type: 'array', items: { type: 'object', additionalProperties: true }, description: 'Inline JSON records.' },
        outputDir: { type: 'string', required: true, description: 'Vault-relative output directory.' },
        filename: { type: 'string', description: 'Filename template, e.g. {{ title | safe_name }}.md' },
        dryRun: { type: 'boolean', description: 'Preview paths without writing.' }, overwrite: { type: 'boolean', description: 'Replace existing output files.' } }, output,
      execute: async (args, execution) => {
        const flags = ['--output-dir', await companionPath(root, args.outputDir)]
        if (args.filename !== undefined) flags.push('--filename', args.filename)
        if (args.dryRun) flags.push('--dry-run')
        if (args.overwrite) flags.push('--overwrite')
        return render('batch', args.template, args.data, args.rows, flags, execution.signal)
      },
    })),
  ]
}
