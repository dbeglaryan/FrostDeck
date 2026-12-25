// ---------------------------------------------------------------------------
// FrostDeck  -  cURL → structured-request parser
// ---------------------------------------------------------------------------
//
// Small, dependency-free parser for the subset of cURL that developers
// actually paste into HTTP nodes: URL, method, headers, data/body, bearer
// auth, basic auth, query parameters. Handles the Chrome/Firefox "Copy as
// cURL" output including single-quoted strings and backslash line
// continuations.
//
// Returns a normalized { method, url, headers, body } shape ready to drop
// into the http-request node config. Never throws — on malformed input it
// returns whatever it could parse.
// ---------------------------------------------------------------------------

export interface ParsedCurlRequest {
  method: string
  url: string
  headers: Record<string, string>
  body: string
  queryParams: Record<string, string>
}

/**
 * Tokenize a cURL command, respecting single and double quotes and the
 * backslash continuation used by "Copy as cURL" browser output.
 */
function tokenize(input: string): string[] {
  // Join line continuations first: `\` + newline → single space.
  const normalized = input.replace(/\\\r?\n/g, ' ').trim()
  const tokens: string[] = []
  let i = 0
  while (i < normalized.length) {
    const c = normalized[i]
    if (c === ' ' || c === '\t' || c === '\n') {
      i++
      continue
    }
    if (c === "'" || c === '"') {
      const quote = c
      i++
      let buf = ''
      while (i < normalized.length && normalized[i] !== quote) {
        if (normalized[i] === '\\' && i + 1 < normalized.length) {
          buf += normalized[i + 1]
          i += 2
          continue
        }
        buf += normalized[i]
        i++
      }
      i++ // skip closing quote
      tokens.push(buf)
      continue
    }
    // Unquoted word
    let buf = ''
    while (
      i < normalized.length &&
      normalized[i] !== ' ' &&
      normalized[i] !== '\t' &&
      normalized[i] !== '\n'
    ) {
      buf += normalized[i]
      i++
    }
    tokens.push(buf)
  }
  return tokens
}

export function parseCurl(curl: string): ParsedCurlRequest {
  const result: ParsedCurlRequest = {
    method: 'GET',
    url: '',
    headers: {},
    body: '',
    queryParams: {},
  }

  // Accept input with or without the leading "curl" word.
  const trimmed = curl.trim().replace(/^\$\s*/, '')
  const tokens = tokenize(trimmed)
  let i = tokens[0]?.toLowerCase() === 'curl' ? 1 : 0

  const dataBuffer: string[] = []
  let sawData = false

  while (i < tokens.length) {
    const tok = tokens[i]

    // Flags with immediate values
    if (tok === '-X' || tok === '--request') {
      result.method = (tokens[++i] ?? 'GET').toUpperCase()
      i++
      continue
    }
    if (tok === '-H' || tok === '--header') {
      const raw = tokens[++i] ?? ''
      const colonIdx = raw.indexOf(':')
      if (colonIdx > 0) {
        const name = raw.slice(0, colonIdx).trim()
        const value = raw.slice(colonIdx + 1).trim()
        if (name) result.headers[name] = value
      }
      i++
      continue
    }
    if (
      tok === '-d' || tok === '--data' || tok === '--data-raw' ||
      tok === '--data-binary' || tok === '--data-ascii'
    ) {
      const raw = tokens[++i] ?? ''
      dataBuffer.push(raw)
      sawData = true
      if (!tokens.some((t) => t === '-X' || t === '--request')) {
        // cURL implicitly sets POST when -d is present.
        result.method = 'POST'
      }
      i++
      continue
    }
    if (tok === '--data-urlencode') {
      const raw = tokens[++i] ?? ''
      dataBuffer.push(raw)
      sawData = true
      if (!tokens.some((t) => t === '-X' || t === '--request')) {
        result.method = 'POST'
      }
      i++
      continue
    }
    if (tok === '-u' || tok === '--user') {
      const credentials = tokens[++i] ?? ''
      if (credentials) {
        result.headers['Authorization'] = 'Basic ' + toBase64(credentials)
      }
      i++
      continue
    }
    if (tok === '-A' || tok === '--user-agent') {
      result.headers['User-Agent'] = tokens[++i] ?? ''
      i++
      continue
    }
    if (tok === '-e' || tok === '--referer') {
      result.headers['Referer'] = tokens[++i] ?? ''
      i++
      continue
    }
    if (tok === '-b' || tok === '--cookie') {
      result.headers['Cookie'] = tokens[++i] ?? ''
      i++
      continue
    }

    // Flags to silently ignore (common Chrome "Copy as cURL" noise)
    if (tok === '--compressed' || tok === '-k' || tok === '--insecure' ||
        tok === '-L' || tok === '--location' || tok === '-s' || tok === '--silent' ||
        tok === '-i' || tok === '--include' || tok === '-v' || tok === '--verbose') {
      i++
      continue
    }
    // Unknown flag with a value we don't parse — skip the value too
    if (tok.startsWith('--') || (tok.startsWith('-') && tok.length === 2)) {
      i++
      // Peek ahead — if next token doesn't look like another flag, skip it
      if (i < tokens.length && !tokens[i].startsWith('-')) i++
      continue
    }

    // First bare token is the URL.
    if (!result.url) {
      result.url = tok
    }
    i++
  }

  // Strip query params OUT of the URL into queryParams (so users can edit
  // them in the node config UI as structured data).
  try {
    const u = new URL(result.url)
    u.searchParams.forEach((v, k) => { result.queryParams[k] = v })
    result.url = u.origin + u.pathname
  } catch {
    // Leave URL as-is on parse failure
  }

  // Join body data. Multiple -d flags are joined with '&'.
  if (sawData) result.body = dataBuffer.join('&')

  return result
}

/** Browser-safe base64 encoder (handles Unicode correctly). */
function toBase64(s: string): string {
  try {
    // Node / Electron main: Buffer is available

    const B = (globalThis as any).Buffer
    if (B) return B.from(s, 'utf8').toString('base64')
  } catch { /* noop */ }
  try {
    // Browser
    return btoa(unescape(encodeURIComponent(s)))
  } catch {
    return ''
  }
}
