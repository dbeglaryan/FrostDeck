/**
 * When FrostDeck is started from PowerShell 7, it inherits a module path that points at the modules
 * of version 7. Windows PowerShell, which FrostDeck uses, cannot run some of those. Without the
 * variable, every version of PowerShell finds its own modules again.
 */
export function dropPowerShell7Modules(env: NodeJS.ProcessEnv): void {
  for (const name of Object.keys(env)) {
    if (name.toLowerCase() === 'psmodulepath' && /[\\/]powershell[\\/]\d/i.test(env[name] ?? '')) delete env[name]
  }
}
dropPowerShell7Modules(process.env)

/**
 * Writes a value as a PowerShell string in single quotes, so that nothing in it runs.
 * PowerShell also reads the curly quotes as quotes, and file names may hold them.
 */
export function psQuote(value: string): string {
  return `'${value.replace(/['\u2018\u2019\u201A\u201B]/g, '$&$&')}'`
}

/** The same for a value inside a pattern of -like or -Path: * and [ are plain characters. */
export function psEscapeWildcards(value: string): string {
  return value.replace(/[`*?[\]]/g, '`$&')
}
