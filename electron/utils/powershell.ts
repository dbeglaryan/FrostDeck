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
