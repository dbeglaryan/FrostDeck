// ---------------------------------------------------------------------------
// FrostDeck CLI — stdout guard
// ---------------------------------------------------------------------------
// MUST be the FIRST import in electron/main.ts. In `--cli` mode, the process
// stdout is a machine-readable channel (the dispatcher writes JSON there via
// process.stdout.write). Various modules log diagnostics with console.log at
// import time — e.g. the input-simulator addon loader — which would corrupt
// that JSON. Because ES module imports run top-to-bottom, importing this first
// lets its side effect route every console.log/info/debug/warn to STDERR before
// any noisy module loads. console.error is already on stderr and is untouched.
// ---------------------------------------------------------------------------

// Both the CLI (JSON on stdout) and the MCP server (JSON-RPC on stdout) need a
// clean stdout channel.
if (process.argv.includes('--cli') || process.argv.includes('--mcp')) {
  const toStderr = (...args: unknown[]): void => {
    process.stderr.write(args.map((a) => (typeof a === 'string' ? a : String(a))).join(' ') + '\n')
  }
  console.log = toStderr
  console.info = toStderr
  console.debug = toStderr
  console.warn = toStderr
}

export {}
