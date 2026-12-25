// ---------------------------------------------------------------------------
// FrostDeck  -  Secrets Vault
// ---------------------------------------------------------------------------
//
// Stores encrypted secrets using Electron's safeStorage API.
// Secrets are stored in a JSON file in the userData directory.
// Uses an in-memory cache to avoid blocking sync I/O on every access.
//

import { safeStorage, app } from 'electron'
import { join } from 'path'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs'
import { dirname } from 'path'
import { z } from 'zod'
import { defineHandler, sId } from '../ipc/_handler'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SecretsStore {
  secrets: Record<string, string> // key -> base64-encoded encrypted value
}

// ---------------------------------------------------------------------------
// In-memory cache
// ---------------------------------------------------------------------------

let cachedStore: SecretsStore | null = null

// ---------------------------------------------------------------------------
// File I/O
// ---------------------------------------------------------------------------

function getSecretsPath(): string {
  return join(app.getPath('userData'), 'secrets.encrypted')
}

function loadStore(): SecretsStore {
  if (cachedStore) return cachedStore

  const filePath = getSecretsPath()
  if (!existsSync(filePath)) {
    cachedStore = { secrets: {} }
    return cachedStore
  }

  try {
    const data = readFileSync(filePath, 'utf-8')
    cachedStore = JSON.parse(data) as SecretsStore
    return cachedStore
  } catch {
    cachedStore = { secrets: {} }
    return cachedStore
  }
}

function saveStore(store: SecretsStore): void {
  cachedStore = store

  const filePath = getSecretsPath()
  const dir = dirname(filePath)

  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }

  writeFileSync(filePath, JSON.stringify(store, null, 2), 'utf-8')
}

// ---------------------------------------------------------------------------
// Vault API
// ---------------------------------------------------------------------------

export function setSecret(key: string, value: string): void {
  if (!safeStorage.isEncryptionAvailable()) {
    console.warn('[FrostDeck] SECURITY WARNING: OS-level encryption unavailable. Secrets will NOT be stored.')
    throw new Error('Secure storage is not available on this system. Please enable OS-level credential storage.')
  }

  const store = loadStore()
  const encrypted = safeStorage.encryptString(value)
  store.secrets[key] = encrypted.toString('base64')
  saveStore(store)
}

export function getSecret(key: string): string | null {
  if (!safeStorage.isEncryptionAvailable()) {
    console.warn('[FrostDeck] SECURITY WARNING: OS-level encryption unavailable. Cannot retrieve secrets.')
    throw new Error('Secure storage is not available on this system. Please enable OS-level credential storage.')
  }

  const store = loadStore()
  const encoded = store.secrets[key]

  if (!encoded) return null

  try {
    const buffer = Buffer.from(encoded, 'base64')
    return safeStorage.decryptString(buffer)
  } catch (err) {
    console.error(`[SecretsVault] Failed to decrypt secret "${key}":`, err)
    return null
  }
}

export function listSecrets(): string[] {
  const store = loadStore()
  return Object.keys(store.secrets)
}

export function deleteSecret(key: string): boolean {
  const store = loadStore()
  if (!(key in store.secrets)) return false

  delete store.secrets[key]
  saveStore(store)
  return true
}

// ---------------------------------------------------------------------------
// IPC Registration
// ---------------------------------------------------------------------------

export function registerSecretsIPC(): void {
  // All secrets channels are validated through defineHandler which:
  // 1. Checks isTrustedSender (file:// or localhost origin only)
  // 2. Zod-parses args before calling the handler

  defineHandler(
    'secrets:set',
    z.tuple([sId, z.string().min(1)]),
    (_event, key, value) => {
      setSecret(key, value)
      return { success: true }
    },
  )

  defineHandler(
    'secrets:get',
    z.tuple([sId]),
    (_event, key) => getSecret(key),
  )

  defineHandler(
    'secrets:list',
    z.tuple([]),
    () => listSecrets(),
  )

  defineHandler(
    'secrets:delete',
    z.tuple([sId]),
    (_event, key) => deleteSecret(key),
  )
}
