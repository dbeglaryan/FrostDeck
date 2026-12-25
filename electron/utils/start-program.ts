import { spawn } from 'child_process'

/** "a b" c  becomes  ["a b", "c"] without the quotes. */
export function splitArguments(line: string): string[] {
  return (line.match(/(?:[^\s"]+|"[^"]*")+/g) ?? []).map((part) => part.replace(/"/g, ''))
}

/**
 * Starts a program and leaves it running. Waits until Windows has started it,
 * because a missing program is only reported a moment later.
 */
export function startProgram(program: string, args: string[], cwd?: string): Promise<number | undefined> {
  return new Promise((resolve, reject) => {
    const child = spawn(program, args, { cwd: cwd || undefined, detached: true, stdio: 'ignore' })
    child.once('error', (err) => reject(new Error(`Could not start "${program}": ${err.message}`)))
    child.once('spawn', () => {
      child.unref()
      resolve(child.pid)
    })
  })
}
