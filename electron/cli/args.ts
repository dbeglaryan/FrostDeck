// ---------------------------------------------------------------------------
// FrostDeck CLI — argument parsing (pure, no Electron)
// ---------------------------------------------------------------------------

export interface ParsedArgs {
  command: string
  positionals: string[]
  flags: Record<string, string | boolean>
}

/**
 * Parse the CLI argument vector. Everything up to and including the `--cli`
 * marker (inserted by bin/frostdeck.mjs) is ignored. Supports `--flag`,
 * `--flag value`, `--flag=value`, and short `-f value` / `-j` forms; a bare
 * `-` is treated as a positional (stdin sentinel), not a flag.
 */
export function parseCliArgs(rawArgv: string[]): ParsedArgs {
  const markerIdx = rawArgv.indexOf('--cli')
  const args = markerIdx >= 0 ? rawArgv.slice(markerIdx + 1) : rawArgv.slice()

  const positionals: string[] = []
  const flags: Record<string, string | boolean> = {}
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === '--') { positionals.push(...args.slice(i + 1)); break }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=')
      if (eq >= 0) { flags[a.slice(2, eq)] = a.slice(eq + 1); continue }
      const key = a.slice(2)
      const next = args[i + 1]
      if (next !== undefined && !next.startsWith('-')) { flags[key] = next; i++ } else { flags[key] = true }
    } else if (a.startsWith('-') && a.length > 1 && a !== '-') {
      const key = a.slice(1)
      const next = args[i + 1]
      if (next !== undefined && !next.startsWith('-')) { flags[key] = next; i++ } else { flags[key] = true }
    } else {
      positionals.push(a)
    }
  }
  const command = positionals.shift() ?? (flags.version || flags.v ? 'version' : flags.help || flags.h ? 'help' : 'help')
  return { command, positionals, flags }
}
