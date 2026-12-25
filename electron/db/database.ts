// ---------------------------------------------------------------------------
// FrostDeck  -  better-sqlite3 Database Initialization & Persistence
// ---------------------------------------------------------------------------

import { existsSync, mkdirSync, copyFileSync, readdirSync, unlinkSync, renameSync } from 'fs'
import Database from 'better-sqlite3'
import { app } from 'electron'
import { dirname, join } from 'path'
import { runMigrations } from './migrations/001-initial'

let db: Database.Database | null = null

/**
 * Initialise the better-sqlite3 database.
 * - Opens the existing file from `userData/frostdeck.db` or creates it.
 * - Runs migrations to ensure the schema is up to date.
 */
export function initDatabase(): Database.Database {
  // One-time rename of the legacy DB file inside the (already-migrated) userData
  // dir. The userdata-migration utility renames the *directory* from LaunchDeck
  // to FrostDeck; this renames the file *inside* it from launchdeck.db to
  // frostdeck.db. Safe: only runs if the legacy file exists and the new one
  // doesn't. Failures are swallowed so a corrupt rename can't brick boot.
  try {
    const userDataDir = app.getPath('userData')
    const legacyDbPath = join(userDataDir, 'launchdeck.db')
    const newDbPath = join(userDataDir, 'frostdeck.db')
    if (existsSync(legacyDbPath) && !existsSync(newDbPath)) {
      renameSync(legacyDbPath, newDbPath)
    }
  } catch (err) {
    console.error('[FrostDeck] Legacy DB filename rename failed (continuing):', err)
  }

  const dbPath = getDbPath()

  const dir = dirname(dbPath)
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }

  // Back up the existing DB before running migrations (once per day)
  if (existsSync(dbPath)) {
    try {
      const backupDir = join(app.getPath('userData'), 'backups')
      if (shouldBackupToday(backupDir)) {
        backupDatabase(dbPath)
      }
    } catch (err) {
      console.error('[FrostDeck] Database backup failed (continuing):', err)
    }
  }

  db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('busy_timeout = 5000')
  db.pragma('foreign_keys = ON')

  runMigrations(db)

  return db
}

/** Returns true if no backup exists from today (local date). */
function shouldBackupToday(backupDir: string): boolean {
  const today = new Date().toISOString().slice(0, 10) // YYYY-MM-DD
  if (!existsSync(backupDir)) return true
  // Match both legacy 'launchdeck-' and new 'frostdeck-' backup prefixes so
  // existing backups still count toward today's "already-backed-up" check.
  const backups = readdirSync(backupDir).filter(
    (f) => (f.startsWith('frostdeck-') || f.startsWith('launchdeck-')) && f.endsWith('.db'),
  )
  return !backups.some((f) => f.includes(today))
}

/**
 * Copy the current DB to userData/backups/ with a timestamped name.
 * Keeps only the 5 most recent backups.
 */
function backupDatabase(dbPath: string): void {
  const backupDir = join(app.getPath('userData'), 'backups')
  if (!existsSync(backupDir)) {
    mkdirSync(backupDir, { recursive: true })
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backupPath = join(backupDir, `frostdeck-${timestamp}.db`)
  copyFileSync(dbPath, backupPath)

  // Prune: keep only the 5 most recent backups. Match both legacy 'launchdeck-'
  // and new 'frostdeck-' prefixes so old backups still get rotated out.
  const backups = readdirSync(backupDir)
    .filter((f) => (f.startsWith('frostdeck-') || f.startsWith('launchdeck-')) && f.endsWith('.db'))
    .sort()

  while (backups.length > 5) {
    const oldest = backups.shift()!
    try { unlinkSync(join(backupDir, oldest)) } catch { /* ignore */ }
  }
}

/**
 * Return the active database instance.
 * Throws if `initDatabase()` has not been called yet.
 */
export function getDatabase(): Database.Database {
  if (!db) throw new Error('Database not initialized - call initDatabase() first')
  return db
}

/**
 * No-op: better-sqlite3 writes directly to disk.
 * Kept for backwards compatibility so existing repo code
 * does not need to remove saveDatabase() calls immediately.
 */
export function saveDatabase(): void {
  // No-op: better-sqlite3 auto-persists to disk
}

/**
 * Close the database cleanly (called on app quit).
 */
export function closeDatabase(): void {
  if (!db) return
  db.close()
  db = null
}

function getDbPath(): string {
  return join(app.getPath('userData'), 'frostdeck.db')
}
