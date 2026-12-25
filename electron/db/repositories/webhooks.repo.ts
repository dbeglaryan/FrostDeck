// ---------------------------------------------------------------------------
// FrostDeck  -  Webhooks Repository
// ---------------------------------------------------------------------------

import { getDatabase, saveDatabase } from '../database'
import { setSecret, getSecret, deleteSecret } from '../../services/secrets-vault'
import type { Webhook } from '@shared/index'
import { safeJsonParse } from '../../utils/safe-json'

// ---------------------------------------------------------------------------
// Row ↔ Model mapping
// ---------------------------------------------------------------------------

interface WebhookRow {
  id: string
  name: string
  method: string
  url: string
  headers: string
  body: string | null
  auth_type: string
  auth_config: string
  last_tested_at: string | null
  last_status: number | null
  created_at: string
  updated_at: string
}

/** Resolve a secrets vault reference like {{secrets.WEBHOOK_AUTH_xyz}} */
function resolveSecretRef(ref: string | undefined): string | undefined {
  if (!ref) return undefined
  const match = ref.match(/^\{\{secrets\.(.+)\}\}$/)
  if (match) {
    try {
      return getSecret(match[1]) ?? undefined
    } catch {
      // Encryption unavailable - return undefined rather than leaking the ref
      return undefined
    }
  }
  // Legacy: if the value is not a secret reference, return it as-is
  // (for backwards compat with existing data before migration)
  return ref
}

function rowToWebhook(row: WebhookRow): Webhook {
  const authConfig = safeJsonParse<Record<string, unknown>>(row.auth_config, {})
  const rawAuthValue = (authConfig.value as string) ?? undefined
  return {
    id: row.id,
    name: row.name,
    method: row.method as Webhook['method'],
    url: row.url,
    headers: safeJsonParse<Record<string, string>>(row.headers, {}),
    body: row.body ?? undefined,
    authType: row.auth_type as Webhook['authType'],
    // SECURITY: never resolve the credential to plaintext on the read path —
    // this object is returned to the renderer (webhooks:get-all, app:bootstrap,
    // exports). Advertise only WHETHER a credential is stored. The plaintext is
    // resolved in the main process, at fire time, by resolveWebhookForTest().
    // hasAuth reflects the stored reference, so it is correct even when the OS
    // vault is unavailable (it would fail to decrypt but a credential IS set).
    hasAuth: !!rawAuthValue,
    lastTestedAt: row.last_tested_at ?? undefined,
    lastStatus: row.last_status ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

/**
 * Build the request headers for firing a webhook, applying the auth credential
 * per authType. Pure and main-only (it receives an already-resolved credential
 * from resolveWebhookForTest). Extracted so the credential→header mapping is
 * unit-testable without the IPC harness.
 */
export function buildWebhookAuthHeaders(wh: {
  authType: Webhook['authType']
  authValue?: string
  headers: Record<string, string>
}): Record<string, string> {
  const headers: Record<string, string> = { ...wh.headers }
  if (wh.authType === 'bearer' && wh.authValue) headers['Authorization'] = `Bearer ${wh.authValue}`
  else if (wh.authType === 'basic' && wh.authValue) headers['Authorization'] = `Basic ${wh.authValue}`
  else if (wh.authType === 'api-key' && wh.authValue) headers['X-API-Key'] = wh.authValue
  return headers
}

/**
 * MAIN-PROCESS ONLY. Resolve a webhook's full request definition WITH its
 * decrypted credential, for firing the test request in the main process. This
 * must never be exposed over an IPC that returns to the renderer — it is the
 * one place the plaintext credential is materialised.
 */
export function resolveWebhookForTest(id: string):
  | { url: string; method: string; headers: Record<string, string>; body?: string; authType: Webhook['authType']; authValue?: string }
  | undefined {
  const db = getDatabase()
  const row = db.prepare('SELECT * FROM webhooks WHERE id = ?').get(id) as WebhookRow | undefined
  if (!row) return undefined
  const authConfig = safeJsonParse<Record<string, unknown>>(row.auth_config, {})
  const rawAuthValue = (authConfig.value as string) ?? undefined
  return {
    url: row.url,
    method: row.method,
    headers: safeJsonParse<Record<string, string>>(row.headers, {}),
    body: row.body ?? undefined,
    authType: row.auth_type as Webhook['authType'],
    authValue: resolveSecretRef(rawAuthValue),
  }
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function getAllWebhooks(): Webhook[] {
  const db = getDatabase()
  const rows = db.prepare('SELECT * FROM webhooks ORDER BY created_at DESC').all() as WebhookRow[]
  return rows.map(rowToWebhook)
}

export function createWebhook(webhook: Webhook): void {
  const db = getDatabase()

  // Store auth credential in secrets vault, save only a reference in DB
  let authConfigValue: string | null = null
  if (webhook.authValue) {
    const secretKey = `WEBHOOK_AUTH_${webhook.id}`
    setSecret(secretKey, webhook.authValue)
    authConfigValue = `{{secrets.${secretKey}}}`
  }

  db.prepare(
    `INSERT INTO webhooks
       (id, name, method, url, headers, body, auth_type, auth_config,
        last_tested_at, last_status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    webhook.id,
    webhook.name,
    webhook.method,
    webhook.url,
    JSON.stringify(webhook.headers),
    webhook.body ?? null,
    webhook.authType,
    JSON.stringify({ value: authConfigValue }),
    webhook.lastTestedAt ?? null,
    webhook.lastStatus ?? null,
    webhook.createdAt,
    webhook.updatedAt,
  )
  saveDatabase()
}

export function updateWebhook(id: string, updates: Partial<Webhook>): void {
  const db = getDatabase()

  const fields: string[] = []
  const values: unknown[] = []

  if (updates.name !== undefined) { fields.push('name = ?'); values.push(updates.name) }
  if (updates.method !== undefined) { fields.push('method = ?'); values.push(updates.method) }
  if (updates.url !== undefined) { fields.push('url = ?'); values.push(updates.url) }
  if (updates.headers !== undefined) { fields.push('headers = ?'); values.push(JSON.stringify(updates.headers)) }
  if (updates.body !== undefined) { fields.push('body = ?'); values.push(updates.body ?? null) }
  if (updates.authType !== undefined) { fields.push('auth_type = ?'); values.push(updates.authType) }
  // Credential handling. The renderer NEVER receives the stored plaintext
  // (rowToWebhook masks it), so the edit form starts blank and a blank field
  // must mean "keep the existing secret" — never overwrite it with a blank.
  //   - authType 'none'                  → clear the secret + reference
  //   - a new non-empty authValue        → replace the secret
  //   - blank authValue, SAME authType   → keep the existing secret
  //   - blank authValue, CHANGED authType→ clear it: an old bearer token must
  //       not be silently reused under a new 'basic'/'api-key' scheme.
  {
    const secretKey = `WEBHOOK_AUTH_${id}`
    const newAuth = typeof updates.authValue === 'string' && updates.authValue.length > 0
      ? updates.authValue
      : undefined
    if (updates.authType === 'none') {
      try { deleteSecret(secretKey) } catch { /* ignore */ }
      fields.push('auth_config = ?'); values.push(JSON.stringify({ value: null }))
    } else if (newAuth !== undefined) {
      setSecret(secretKey, newAuth)
      fields.push('auth_config = ?'); values.push(JSON.stringify({ value: `{{secrets.${secretKey}}}` }))
    } else if (updates.authType !== undefined) {
      // Non-none type, no new value: keep only if the type is unchanged.
      const existing = db.prepare('SELECT auth_type FROM webhooks WHERE id = ?').get(id) as
        | { auth_type: string }
        | undefined
      if (existing && existing.auth_type !== updates.authType) {
        try { deleteSecret(secretKey) } catch { /* ignore */ }
        fields.push('auth_config = ?'); values.push(JSON.stringify({ value: null }))
      }
      // same type → leave auth_config untouched (keep existing secret)
    }
    // authType & authValue both absent → leave auth_config untouched
  }
  if (updates.lastTestedAt !== undefined) { fields.push('last_tested_at = ?'); values.push(updates.lastTestedAt ?? null) }
  if (updates.lastStatus !== undefined) { fields.push('last_status = ?'); values.push(updates.lastStatus ?? null) }

  fields.push('updated_at = ?')
  values.push(updates.updatedAt ?? new Date().toISOString())

  if (fields.length === 0) return

  values.push(id)
  db.prepare(`UPDATE webhooks SET ${fields.join(', ')} WHERE id = ?`).run(...values)
  saveDatabase()
}

export function deleteWebhook(id: string): void {
  const db = getDatabase()
  // Clean up the associated secret from the vault
  try {
    deleteSecret(`WEBHOOK_AUTH_${id}`)
  } catch {
    // Ignore - secret may not exist or encryption unavailable
  }
  db.prepare('DELETE FROM webhooks WHERE id = ?').run(id)
  saveDatabase()
}
