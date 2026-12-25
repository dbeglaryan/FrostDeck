// ---------------------------------------------------------------------------
// Webhooks repository — credential-leak (#13) & keep/clear/switch semantics
// ---------------------------------------------------------------------------
// The read path (getAllWebhooks / rowToWebhook, feeding webhooks:get-all and
// app:bootstrap) must NEVER carry the resolved plaintext credential — only a
// `hasAuth` boolean. The plaintext is materialised only by the main-only
// resolveWebhookForTest. The write path must never overwrite a stored secret
// with a blank when the form is left blank.
// ---------------------------------------------------------------------------

import Database from 'better-sqlite3'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Webhook } from '@shared/index'

const dbHolder: { current: Database.Database | null } = { current: null }

vi.mock('../database', () => ({
  getDatabase: (): Database.Database => {
    if (!dbHolder.current) throw new Error('Test DB not initialized')
    return dbHolder.current
  },
  saveDatabase: vi.fn(),
}))

// In-memory vault so setSecret/getSecret/deleteSecret round-trip deterministically.
const vault = new Map<string, string>()
vi.mock('../../services/secrets-vault', () => ({
  setSecret: (k: string, v: string) => { vault.set(k, v) },
  getSecret: (k: string) => (vault.has(k) ? vault.get(k)! : null),
  deleteSecret: (k: string) => vault.delete(k),
}))

import {
  getAllWebhooks,
  createWebhook,
  updateWebhook,
  deleteWebhook,
  resolveWebhookForTest,
  buildWebhookAuthHeaders,
} from './webhooks.repo'

function makeDb(): Database.Database {
  const db = new Database(':memory:')
  db.exec(`
    CREATE TABLE webhooks (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, method TEXT NOT NULL DEFAULT 'GET',
      url TEXT NOT NULL DEFAULT '', headers TEXT NOT NULL DEFAULT '{}', body TEXT,
      auth_type TEXT NOT NULL DEFAULT 'none', auth_config TEXT NOT NULL DEFAULT '{}',
      last_tested_at TEXT, last_status INTEGER, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    )
  `)
  return db
}

function baseWebhook(over: Partial<Webhook> = {}): Webhook {
  return {
    id: 'wh-1', name: 'Deploy hook', method: 'POST', url: 'https://api.example.com/hook',
    headers: {}, authType: 'bearer', authValue: 'super-secret-token',
    createdAt: '2026-09-10T00:00:00.000Z', updatedAt: '2026-09-10T00:00:00.000Z', ...over,
  }
}

beforeEach(() => { dbHolder.current = makeDb(); vault.clear() })
afterEach(() => { dbHolder.current?.close(); dbHolder.current = null })

describe('webhooks.repo read path never leaks plaintext', () => {
  it('getAllWebhooks returns hasAuth:true and NO authValue for a credentialled webhook', () => {
    createWebhook(baseWebhook())
    const [wh] = getAllWebhooks()
    expect(wh.hasAuth).toBe(true)
    expect(wh.authValue).toBeUndefined()          // the core leak assertion
    // The DB stores only a reference, never the plaintext.
    expect(vault.get('WEBHOOK_AUTH_wh-1')).toBe('super-secret-token')
  })

  it('hasAuth:false when authType is none', () => {
    createWebhook(baseWebhook({ authType: 'none', authValue: undefined }))
    expect(getAllWebhooks()[0].hasAuth).toBe(false)
  })

  it('resolveWebhookForTest (main-only) DOES return the decrypted credential', () => {
    createWebhook(baseWebhook())
    const fire = resolveWebhookForTest('wh-1')
    expect(fire?.authType).toBe('bearer')
    expect(fire?.authValue).toBe('super-secret-token')
    expect(resolveWebhookForTest('nope')).toBeUndefined()
  })

  it('reports hasAuth for a legacy literal row and fires with the literal', () => {
    // Pre-vault row: auth_config holds a literal, not a {{secrets.*}} ref.
    dbHolder.current!.prepare(
      `INSERT INTO webhooks (id,name,method,url,headers,body,auth_type,auth_config,created_at,updated_at)
       VALUES ('legacy','L','GET','https://x.test','{}',NULL,'bearer',?, 't','t')`,
    ).run(JSON.stringify({ value: 'literal-token' }))
    expect(getAllWebhooks()[0].hasAuth).toBe(true)
    expect(getAllWebhooks()[0].authValue).toBeUndefined()
    expect(resolveWebhookForTest('legacy')?.authValue).toBe('literal-token')
  })
})

describe('webhooks.repo write path keeps/clears/replaces correctly', () => {
  it('editing another field with a blank credential KEEPS the stored secret', () => {
    createWebhook(baseWebhook())
    updateWebhook('wh-1', { name: 'Renamed', authType: 'bearer' }) // no authValue → blank
    expect(vault.get('WEBHOOK_AUTH_wh-1')).toBe('super-secret-token') // unchanged
    expect(resolveWebhookForTest('wh-1')?.authValue).toBe('super-secret-token')
  })

  it('a new non-empty authValue REPLACES the secret', () => {
    createWebhook(baseWebhook())
    updateWebhook('wh-1', { authType: 'bearer', authValue: 'rotated-token' })
    expect(vault.get('WEBHOOK_AUTH_wh-1')).toBe('rotated-token')
  })

  it('switching authType to none CLEARS the secret and the reference', () => {
    createWebhook(baseWebhook())
    updateWebhook('wh-1', { authType: 'none' })
    expect(vault.has('WEBHOOK_AUTH_wh-1')).toBe(false)
    expect(getAllWebhooks()[0].hasAuth).toBe(false)
    expect(resolveWebhookForTest('wh-1')?.authValue).toBeUndefined()
  })

  it('switching to a DIFFERENT non-none type with a blank field CLEARS the stale secret', () => {
    createWebhook(baseWebhook({ authType: 'bearer' }))
    // bearer → basic, no new value: the old bearer token must not be reused as basic.
    updateWebhook('wh-1', { authType: 'basic' })
    expect(vault.has('WEBHOOK_AUTH_wh-1')).toBe(false)
    expect(getAllWebhooks()[0].hasAuth).toBe(false)
  })

  it('deleteWebhook removes the vault secret', () => {
    createWebhook(baseWebhook())
    deleteWebhook('wh-1')
    expect(vault.has('WEBHOOK_AUTH_wh-1')).toBe(false)
    expect(getAllWebhooks()).toHaveLength(0)
  })

  it('a masked round-trip (get-all → update) cannot write hasAuth as the secret', () => {
    createWebhook(baseWebhook())
    const [masked] = getAllWebhooks()           // { hasAuth:true, authValue:undefined }
    updateWebhook('wh-1', masked)               // echo the read object straight back
    expect(vault.get('WEBHOOK_AUTH_wh-1')).toBe('super-secret-token') // still intact
  })
})

describe('buildWebhookAuthHeaders (main-only credential → header mapping)', () => {
  it('maps bearer / basic / api-key to the right header', () => {
    expect(buildWebhookAuthHeaders({ authType: 'bearer', authValue: 'T', headers: {} }))
      .toEqual({ Authorization: 'Bearer T' })
    expect(buildWebhookAuthHeaders({ authType: 'basic', authValue: 'u:p', headers: {} }))
      .toEqual({ Authorization: 'Basic u:p' })
    expect(buildWebhookAuthHeaders({ authType: 'api-key', authValue: 'K', headers: {} }))
      .toEqual({ 'X-API-Key': 'K' })
  })

  it('preserves base headers and adds no auth header when none/absent', () => {
    expect(buildWebhookAuthHeaders({ authType: 'none', headers: { 'X-Custom': '1' } }))
      .toEqual({ 'X-Custom': '1' })
    expect(buildWebhookAuthHeaders({ authType: 'bearer', authValue: undefined, headers: { A: 'b' } }))
      .toEqual({ A: 'b' })
  })
})
