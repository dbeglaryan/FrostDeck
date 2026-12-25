// ---------------------------------------------------------------------------
// FrostDeck — Log Redactor
// ---------------------------------------------------------------------------
// Intercepts log strings and redacts common secret patterns before they are
// written to disk (electron-log) or emitted to the renderer. This prevents
// workflow execution errors from leaking API keys, bearer tokens, and
// webhook secrets into log files that users might share in bug reports.
// ---------------------------------------------------------------------------

/** Patterns that look like secrets. Ordered loosely by frequency in practice. */
const SECRET_PATTERNS: RegExp[] = [
  // Bearer / Authorization headers
  /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi,
  /Authorization:\s*(?:(?:Basic|Token|ApiKey)\s+)?[^\s,}\]"]+/gi,
  // OpenAI
  /sk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9][A-Za-z0-9\-_]{19,}/g,
  // GitHub tokens
  /gh[pousr]_[A-Za-z0-9]{36}/g,
  /github_pat_[A-Za-z0-9_]{82}/g,
  // Slack tokens
  /xox[baprs]-[0-9A-Za-z\-]{10,}/g,
  // AWS keys
  /AKIA[0-9A-Z]{16}/g,
  /[A-Za-z0-9/+=]{40}(?=.*aws|.*secret)/gi,
  // Stripe
  /sk_(?:live|test)_[A-Za-z0-9]{20,}/g,
  /rk_(?:live|test)_[A-Za-z0-9]{20,}/g,
  // Twilio
  /AC[0-9a-f]{32}/g,
  /SK[0-9a-f]{32}/g,
  // SendGrid / Mailgun / generic API keys
  /SG\.[A-Za-z0-9\-_]{22,}\.[A-Za-z0-9\-_]{43}/g,
  // Generic: "apiKey": "...", "api_key": "...", "token": "...", "password": "..."
  /(?:"(?:apiKey|api_key|apikey|token|password|secret|auth|authorization)":\s*")[^"]{8,}(?=")/gi,
  // Query string secrets
  /[?&](?:api_key|apikey|token|secret|password|auth)=[^&\s"']{8,}/gi,
]

const REDACTION_PLACEHOLDER = '***REDACTED***'

/**
 * Redact all known secret patterns from a log string.
 * Returns the sanitised string — the original is never mutated.
 */
export function redactSecrets(input: string): string {
  if (!input || typeof input !== 'string') return input
  let result = input
  for (const pattern of SECRET_PATTERNS) {
    // Reset lastIndex to ensure global regexes work correctly across calls.
    pattern.lastIndex = 0
    result = result.replace(pattern, REDACTION_PLACEHOLDER)
  }
  return result
}

/**
 * Safely redact an unknown value. If it is a string, redact it. If it is an
 * Error, redact its message but return a new Error with the redacted message.
 * Everything else is returned as-is.
 */
export function redactValue(value: unknown): unknown {
  if (typeof value === 'string') return redactSecrets(value)
  if (value instanceof Error) {
    const redacted = new Error(redactSecrets(value.message))
    redacted.name = value.name
    redacted.stack = value.stack ? redactSecrets(value.stack) : value.stack
    return redacted
  }
  return value
}

// ---------------------------------------------------------------------------
// electron-log integration
// ---------------------------------------------------------------------------
//
// electron-log 5.x transform signature (from node_modules/electron-log/src/
// core/transforms/transform.js):
//
//   (ctx: { data: unknown[], logger, message, transport }) => unknown[]
//
// Each transform receives the *current* `data` array and must return the
// *new* `data` array. The return value is threaded into the next transform
// in the chain. Returning the whole `message` object (or anything non-array)
// breaks every downstream transform — that's what addTemplateColors / style
// were complaining about.

interface TransformContext {
  data: unknown[]
  logger: unknown
  message: unknown
  transport: unknown
}

type LogTransform = (ctx: TransformContext) => unknown[]

interface ElectronLogLike {
  transports: Record<
    string,
    { transforms?: LogTransform[]; level?: string | false; [k: string]: unknown }
  >
}

/**
 * Install a redaction transform into every active electron-log transport.
 *
 * Call this once after `log.initialize()` and before any log statements.
 * The transform runs *before* the message is serialised to disk or console,
 * so secrets are never written anywhere.
 */
export function installLogRedactor(logger: ElectronLogLike): void {
  for (const key of Object.keys(logger.transports)) {
    const transport = logger.transports[key]
    if (!transport || transport.level === false) continue

    if (Array.isArray(transport.transforms)) {
      transport.transforms.unshift(({ data }) => {
        if (!Array.isArray(data)) return data as unknown[]
        return data.map(redactValue)
      })
    }
  }
}
