// ---------------------------------------------------------------------------
// FrostDeck  -  Persistent PowerShell Host
// ---------------------------------------------------------------------------
// Windows PowerShell cold-starts in ~300–600ms. We pay that cost per node
// execution every time we spawn a fresh `powershell.exe` — a volume-control
// sequence of 3 actions is ~1.8s of startup overhead before any real work.
//
// This module keeps a long-lived PowerShell process alive with stdin
// streaming. Scripts run inside that one process, guarded by unique
// sentinels so we can detect end-of-output reliably. Start-up cost is paid
// once; every subsequent script runs in the tens of milliseconds.
//
// Safety:
//   - Windows only (exits with a clear error elsewhere).
//   - Auto-restart on crash; dead host is transparently replaced.
//   - Per-script timeout with forced host restart if it hangs.
//   - Output and error are returned to the caller (no console noise).
// ---------------------------------------------------------------------------

import { spawn, type ChildProcessWithoutNullStreams } from 'child_process'
import { randomUUID } from 'crypto'

export interface PowerShellResult {
  stdout: string
  stderr: string
  exitCode: number
  durationMs: number
}

interface PendingJob {
  id: string
  resolve: (r: PowerShellResult) => void
  reject: (err: Error) => void
  timer: NodeJS.Timeout
  startedAt: number
  stdout: string
  stderr: string
  beginSeen: boolean
}

const BEGIN_MARKER = (id: string) => `__LD_BEGIN_${id}__`
const END_MARKER = (id: string) => `__LD_END_${id}__`
const EXIT_RE = /^__LD_EXIT_([A-Za-z0-9-]+)_(\d+)__$/

class PowerShellHost {
  private proc: ChildProcessWithoutNullStreams | null = null
  private queue: Array<{
    script: string
    timeoutMs: number
    resolve: (r: PowerShellResult) => void
    reject: (err: Error) => void
  }> = []
  private pending: PendingJob | null = null
  private starting: Promise<void> | null = null
  private stdoutBuf = ''
  private stderrBuf = ''
  private consecutiveFailures = 0

  private async ensureStarted(): Promise<void> {
    if (this.proc && !this.proc.killed) return
    if (this.starting) return this.starting
    this.starting = this.startProcess().finally(() => { this.starting = null })
    return this.starting
  }

  private startProcess(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        const proc = spawn('powershell.exe', [
          '-NoProfile',
          '-NonInteractive',
          '-ExecutionPolicy', 'Bypass',
          '-Command', '-', // read from stdin
        ], { windowsHide: true })

        proc.stdin.setDefaultEncoding('utf8')

        proc.stdout.on('data', (chunk: Buffer) => {
          this.stdoutBuf += chunk.toString('utf8')
          this.flushStdout()
        })

        proc.stderr.on('data', (chunk: Buffer) => {
          this.stderrBuf += chunk.toString('utf8')
          this.flushStderr()
        })

        proc.on('exit', () => {
          // Fail the in-flight job if any, and schedule restart on next call.
          if (this.pending) {
            const p = this.pending
            this.pending = null
            clearTimeout(p.timer)
            p.reject(new Error('PowerShell host exited unexpectedly'))
          }
          this.proc = null
        })

        // Prime the pipeline: hide host output buffering & tell it we're ready.
        // `$OutputEncoding` + `[Console]::OutputEncoding` ensure UTF-8 on stdin/out.
        proc.stdin.write(
          "$ErrorActionPreference = 'Stop'; " +
          "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; " +
          "$OutputEncoding = [System.Text.Encoding]::UTF8\n",
        )

        this.proc = proc
        resolve()
      } catch (err) {
        reject(err instanceof Error ? err : new Error(String(err)))
      }
    })
  }

  private flushStdout(): void {
    if (!this.pending) return
    const p = this.pending
    const begin = BEGIN_MARKER(p.id)
    const end = END_MARKER(p.id)

    // Seek BEGIN first so we don't accidentally collect startup noise.
    if (!p.beginSeen) {
      const beginIdx = this.stdoutBuf.indexOf(begin)
      if (beginIdx === -1) {
        // Keep buffering — throw away anything before plausible marker start
        // to bound memory.
        if (this.stdoutBuf.length > 1024 * 64) {
          this.stdoutBuf = this.stdoutBuf.slice(-1024 * 64)
        }
        return
      }
      // Drop everything up to and including the begin marker + newline
      const afterBegin = beginIdx + begin.length
      // Swallow the trailing newline after the marker if present
      const nlSkip = this.stdoutBuf[afterBegin] === '\r' ? 2 : this.stdoutBuf[afterBegin] === '\n' ? 1 : 0
      this.stdoutBuf = this.stdoutBuf.slice(afterBegin + nlSkip)
      p.beginSeen = true
    }

    // Look for EXIT sentinel (end of job).
    const lines = this.stdoutBuf.split(/\r?\n/)
    let kept = ''
    let finished = false
    let exitCode = 0
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      const endIdx = line.indexOf(end)
      if (endIdx !== -1) {
        // Content before the end marker stays as output; content after is for
        // future jobs.
        p.stdout += line.slice(0, endIdx)
        const remainder = lines.slice(i + 1).join('\n')
        // The exit code line follows the end marker on its own line
        const exitMatch = remainder.match(EXIT_RE)
        if (exitMatch && exitMatch[1] === p.id) {
          exitCode = Number(exitMatch[2]) | 0
          // Strip the exit line from the buffer for later jobs
          const afterExit = remainder.replace(/^[^\n]*\n?/, '')
          this.stdoutBuf = afterExit
        } else {
          this.stdoutBuf = remainder
        }
        finished = true
        break
      }
      if (i === lines.length - 1) {
        // Last chunk — may be a partial line; keep it in the buffer.
        kept = line
      } else {
        p.stdout += line + '\n'
      }
    }
    if (!finished) {
      this.stdoutBuf = kept
      return
    }

    this.pending = null
    clearTimeout(p.timer)
    this.consecutiveFailures = 0
    const durationMs = Date.now() - p.startedAt
    p.resolve({
      stdout: p.stdout.replace(/\r?\n$/, ''),
      stderr: p.stderr.replace(/\r?\n$/, ''),
      exitCode,
      durationMs,
    })
    // Dispatch the next queued job, if any.
    setImmediate(() => this.dispatchNext())
  }

  private flushStderr(): void {
    if (!this.pending) return
    // stderr doesn't have markers — we collect everything since the job
    // started and ship it back at the end. To avoid bleed-over, we drain
    // pending.stderr when stdout finishes.
    this.pending.stderr += this.stderrBuf
    this.stderrBuf = ''
  }

  private dispatchNext(): void {
    if (this.pending || this.queue.length === 0) return
    const next = this.queue.shift()
    if (!next) return
    void this.runInternal(next.script, next.timeoutMs).then(next.resolve, next.reject)
  }

  private async runInternal(script: string, timeoutMs: number): Promise<PowerShellResult> {
    await this.ensureStarted()
    const proc = this.proc
    if (!proc) throw new Error('PowerShell host not available')

    const id = randomUUID()
    // Stitch the user's script with BEGIN/END markers + exit code reporter.
    // `$LASTEXITCODE` reflects native exit; we OR with 0 to coerce undefined to 0.
    const wrapped =
      `Write-Host '${BEGIN_MARKER(id)}'\n` +
      `try {\n${script}\n} catch { Write-Error $_; }\n` +
      `Write-Host '${END_MARKER(id)}'\n` +
      `Write-Host ("__LD_EXIT_${id}_" + ($LASTEXITCODE -bor 0) + "__")\n`

    return new Promise<PowerShellResult>((resolve, reject) => {
      const timer = setTimeout(() => {
        // Kill + mark dead. Next call will reboot the host. This is the
        // safest recovery for a hung script.
        if (this.pending && this.pending.id === id) {
          this.pending = null
          this.consecutiveFailures++
          try { this.proc?.kill() } catch { /* ignore */ }
          this.proc = null
          reject(new Error(`PowerShell script timed out after ${timeoutMs}ms`))
        }
      }, timeoutMs)

      this.pending = {
        id,
        resolve,
        reject,
        timer,
        startedAt: Date.now(),
        stdout: '',
        stderr: '',
        beginSeen: false,
      }
      try {
        proc.stdin.write(wrapped)
      } catch (err) {
        clearTimeout(timer)
        this.pending = null
        this.consecutiveFailures++
        this.proc = null
        reject(err instanceof Error ? err : new Error(String(err)))
      }
    })
  }

  /**
   * Queue a PowerShell script for execution on the shared host. If another
   * script is in flight, waits its turn. Auto-recovers from host crashes.
   */
  public run(script: string, timeoutMs = 15000): Promise<PowerShellResult> {
    if (process.platform !== 'win32') {
      return Promise.reject(new Error('PowerShell host is Windows-only'))
    }
    if (this.consecutiveFailures >= 5) {
      // Cool-off on repeated failures to avoid thrash. Fail fast; the next
      // call attempts a fresh start.
      this.consecutiveFailures = 0
      this.proc = null
    }
    if (this.pending) {
      return new Promise((resolve, reject) => {
        this.queue.push({ script, timeoutMs, resolve, reject })
      })
    }
    return this.runInternal(script, timeoutMs)
  }

  /**
   * Shut down the host cleanly — used by main.ts on app quit.
   */
  public shutdown(): void {
    try { this.proc?.stdin.end() } catch { /* ignore */ }
    try { this.proc?.kill() } catch { /* ignore */ }
    this.proc = null
  }
}

export const powershellHost = new PowerShellHost()
