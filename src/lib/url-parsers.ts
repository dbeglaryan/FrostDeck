// ---------------------------------------------------------------------------
// FrostDeck — URL parsers
// ---------------------------------------------------------------------------
// Pure functions that turn pasted URLs into structured IDs. No network calls.
// Each parser returns null when no pattern matches. Every parser also accepts
// already-structured input as pass-through so callers can use the same field
// for URLs or for raw IDs.
// ---------------------------------------------------------------------------

export interface GithubUrlParts {
  owner: string
  repo: string
  issueNumber?: number
  prNumber?: number
}

/**
 * Accepts:
 *   - https://github.com/owner/repo
 *   - https://github.com/owner/repo/issues/42
 *   - https://github.com/owner/repo/pull/99
 *   - owner/repo                             (pass-through)
 *   - git@github.com:owner/repo.git          (SSH)
 *   - https://github.com/owner/repo.git      (HTTPS git)
 */
export function parseGithubUrl(input: string): GithubUrlParts | null {
  if (typeof input !== 'string') return null
  const raw = input.trim()
  if (!raw) return null

  // SSH: git@github.com:owner/repo(.git)?
  const sshMatch = /^git@github\.com:([\w.-]+)\/([\w.-]+?)(?:\.git)?$/.exec(raw)
  if (sshMatch) return { owner: sshMatch[1], repo: sshMatch[2] }

  // HTTP(S) URL form
  const httpMatch = /^https?:\/\/(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/(?:issues|pull)\/(\d+))?\/?(?:[?#].*)?$/i.exec(raw)
  if (httpMatch) {
    const owner = httpMatch[1]
    const repo = httpMatch[2]
    const result: GithubUrlParts = { owner, repo }
    if (httpMatch[3]) {
      const n = Number(httpMatch[3])
      if (Number.isFinite(n)) {
        if (/\/issues\//i.test(raw)) result.issueNumber = n
        else if (/\/pull\//i.test(raw)) result.prNumber = n
      }
    }
    return result
  }

  // Pass-through for "owner/repo"
  const shortMatch = /^([\w.-]+)\/([\w.-]+)$/.exec(raw)
  if (shortMatch) return { owner: shortMatch[1], repo: shortMatch[2] }

  return null
}

export interface NotionUrlParts {
  pageId?: string
  databaseId?: string
}

/**
 * Accepts:
 *   - https://notion.so/Page-Title-<32hex-uuid>
 *   - https://www.notion.so/<workspace>/<uuid>?v=<uuid>      (view → databaseId)
 *   - Raw 32-char hex string (pass-through → pageId)
 */
export function parseNotionUrl(input: string): NotionUrlParts | null {
  if (typeof input !== 'string') return null
  const raw = input.trim()
  if (!raw) return null

  // Pass-through for a 32-char hex (with or without dashes)
  const bareMatch = /^[0-9a-f]{32}$/i.exec(raw.replace(/-/g, ''))
  if (bareMatch && /^[0-9a-f-]+$/i.test(raw) && raw.length >= 32) {
    return { pageId: raw.replace(/-/g, '').toLowerCase() }
  }

  if (!/notion\.(so|site)/i.test(raw)) return null

  // Pull the final hex id from the pathname (last 32 hex chars).
  // Handles "Page-Title-<32hex>" and "<workspace>/<uuid>" shapes.
  const hexMatch = raw.match(/([0-9a-f]{32})(?:\?|$|#|\/)/i)
  if (!hexMatch) return null

  const id = hexMatch[1].toLowerCase()
  // A "?v=" query indicates a database view — the id belongs to a database.
  if (/[?&]v=/.test(raw)) return { databaseId: id }
  return { pageId: id }
}

export interface S3UrlParts {
  bucket: string
  key: string
  region?: string
}

/**
 * Accepts:
 *   - s3://bucket/key/path
 *   - https://bucket.s3.amazonaws.com/key
 *   - https://bucket.s3.us-east-1.amazonaws.com/key
 *   - https://s3.amazonaws.com/bucket/key
 *   - https://s3.us-east-1.amazonaws.com/bucket/key
 *   - bucket/key (pass-through; requires a "/" and a non-URL input)
 */
export function parseS3Url(input: string): S3UrlParts | null {
  if (typeof input !== 'string') return null
  const raw = input.trim()
  if (!raw) return null

  // s3:// scheme
  const s3Match = /^s3:\/\/([a-z0-9.\-]+)\/(.+)$/i.exec(raw)
  if (s3Match) return { bucket: s3Match[1], key: s3Match[2] }

  // Virtual-hosted style: https://<bucket>.s3[.region].amazonaws.com/<key>
  const virtualMatch = /^https?:\/\/([a-z0-9.\-]+)\.s3(?:[.-]([a-z0-9-]+))?\.amazonaws\.com\/(.+?)(?:[?#].*)?$/i.exec(raw)
  if (virtualMatch) {
    const region = virtualMatch[2] && virtualMatch[2] !== 'amazonaws' ? virtualMatch[2] : undefined
    return {
      bucket: virtualMatch[1],
      key: virtualMatch[3],
      ...(region ? { region } : {}),
    }
  }

  // Path-style: https://s3[.region].amazonaws.com/<bucket>/<key>
  const pathMatch = /^https?:\/\/s3(?:[.-]([a-z0-9-]+))?\.amazonaws\.com\/([a-z0-9.\-]+)\/(.+?)(?:[?#].*)?$/i.exec(raw)
  if (pathMatch) {
    const region = pathMatch[1] || undefined
    return {
      bucket: pathMatch[2],
      key: pathMatch[3],
      ...(region ? { region } : {}),
    }
  }

  // Pass-through: "bucket/key" — but only when it doesn't look like a URL.
  if (!/^[a-z]+:\/\//i.test(raw)) {
    const plain = /^([a-z0-9.\-]{3,63})\/(.+)$/i.exec(raw)
    if (plain) return { bucket: plain[1], key: plain[2] }
  }

  return null
}

export interface GDriveUrlParts {
  fileId?: string
  folderId?: string
}

/**
 * Accepts:
 *   - https://drive.google.com/file/d/<id>/view
 *   - https://drive.google.com/drive/folders/<id>
 *   - https://docs.google.com/document/d/<id>/edit
 *   - https://docs.google.com/spreadsheets/d/<id>/edit
 *   - Bare id (pass-through → fileId when it looks like a Google ID)
 */
export function parseGDriveUrl(input: string): GDriveUrlParts | null {
  if (typeof input !== 'string') return null
  const raw = input.trim()
  if (!raw) return null

  // Folder
  const folderMatch = /drive\.google\.com\/drive\/folders\/([a-zA-Z0-9_-]+)/.exec(raw)
  if (folderMatch) return { folderId: folderMatch[1] }

  // File / document / sheet — any "/d/<id>"
  const fileMatch = /(?:drive|docs)\.google\.com\/(?:[a-z]+\/)?(?:file\/)?d\/([a-zA-Z0-9_-]+)/.exec(raw)
  if (fileMatch) return { fileId: fileMatch[1] }

  // Pass-through: bare Google-ID-looking strings (25+ chars, only [A-Za-z0-9_-])
  if (!/^[a-z]+:\/\//i.test(raw) && /^[a-zA-Z0-9_-]{25,}$/.test(raw)) {
    return { fileId: raw }
  }

  return null
}

export interface DiscordWebhookParts {
  id: string
  token: string
}

/**
 * Accepts:
 *   - https://discord.com/api/webhooks/<id>/<token>
 *   - https://discordapp.com/api/webhooks/<id>/<token>
 */
export function parseDiscordWebhook(input: string): DiscordWebhookParts | null {
  if (typeof input !== 'string') return null
  const raw = input.trim()
  if (!raw) return null

  const match = /^https?:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/api\/webhooks\/(\d+)\/([A-Za-z0-9_-]+)\/?(?:[?#].*)?$/.exec(raw)
  if (match) return { id: match[1], token: match[2] }
  return null
}

export interface WikipediaUrlParts {
  language: string
  title: string
}

/**
 * Accepts:
 *   - https://en.wikipedia.org/wiki/Foo_Bar       →  { language: 'en', title: 'Foo Bar' }
 *   - https://fr.wikipedia.org/wiki/Paris
 *   - en:Foo Bar                                  (pass-through)
 */
export function parseWikipediaUrl(input: string): WikipediaUrlParts | null {
  if (typeof input !== 'string') return null
  const raw = input.trim()
  if (!raw) return null

  const urlMatch = /^https?:\/\/([a-z-]{2,10})\.wikipedia\.org\/wiki\/([^?#]+?)\/?(?:[?#].*)?$/i.exec(raw)
  if (urlMatch) {
    let title: string
    try {
      title = decodeURIComponent(urlMatch[2]).replace(/_/g, ' ')
    } catch {
      title = urlMatch[2].replace(/_/g, ' ')
    }
    return { language: urlMatch[1].toLowerCase(), title }
  }

  // Pass-through: "en:Foo Bar" shorthand. Reject anything that looks like a
  // URL (value begins with //) so "https://example.com/..." doesn't parse as
  // language "https" with title "//example.com/...".
  const shortMatch = /^([a-z]{2,10}):(?!\/\/)(.+)$/i.exec(raw)
  if (shortMatch) {
    return { language: shortMatch[1].toLowerCase(), title: shortMatch[2].replace(/_/g, ' ') }
  }

  return null
}

/**
 * Reduce any URL-looking input to its bare hostname (no port, no path, no
 * query, no fragment). Used by dns-query and similar "just-the-domain" nodes.
 * Returns null when the input doesn't look like a URL or domain.
 */
export function stripToDomain(input: string): string | null {
  if (typeof input !== 'string') return null
  const raw = input.trim()
  if (!raw) return null

  // Try full URL first — add scheme if missing.
  const candidate = /^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`
  try {
    const url = new URL(candidate)
    if (!url.hostname) return null
    // Validate hostname — at least one dot or a single-label hostname.
    if (!/^[a-z0-9.-]+$/i.test(url.hostname)) return null
    return url.hostname.toLowerCase()
  } catch {
    return null
  }
}
