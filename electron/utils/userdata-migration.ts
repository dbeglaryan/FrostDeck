// ---------------------------------------------------------------------------
// FrostDeck  -  One-time userData migration (LaunchDeck → FrostDeck)
// ---------------------------------------------------------------------------
//
// When the product was renamed in 2026-05-14, Electron's `app.getPath('userData')`
// started returning `<APPDATA>/FrostDeck/` instead of `<APPDATA>/LaunchDeck/`.
// That meant every existing install would appear empty after upgrading — same
// data on disk, just at the old name.
//
// This module runs ONCE during boot, before `initDatabase()`. If the old path
// exists and the new path doesn't, it renames the directory in place. Safe and
// non-destructive:
//
//   • If the new userData dir already exists (fresh install or already-migrated),
//     this is a no-op.
//   • If the old dir doesn't exist (fresh install on a clean machine), no-op.
//   • If the rename fails (cross-filesystem, permission), we log and continue —
//     the app boots with empty data rather than crashing. Worst case the user
//     re-imports their .frostdeck export.
//
// This file can be deleted in a future release (target: 6 months out) once we
// assume no one is still upgrading from a LaunchDeck-era install.
// ---------------------------------------------------------------------------

import { app } from 'electron'
import { existsSync, renameSync } from 'fs'
import { join } from 'path'

// Two possible legacy paths depending on how the user ran the old app:
//   • Production install (electron-builder used productName=LaunchDeck) → `LaunchDeck/`
//   • Dev / `npm run dev` (package.json name was `launchdeck` with no productName) → `launchdeck/`
// On case-insensitive filesystems (Windows, default macOS) only one of these
// would have existed; we try both in priority order.
const OLD_PRODUCT_NAMES = ['LaunchDeck', 'launchdeck'] as const

export interface UserDataMigrationResult {
  migrated: boolean
  from?: string
  to?: string
  reason?: string
}

/**
 * Move the LaunchDeck userData directory to the FrostDeck path if needed.
 * Call this BEFORE any other code that reads `app.getPath('userData')` —
 * specifically before `initDatabase()`, `installLogRedactor()`, or any
 * code that writes to userData.
 */
export function migrateLegacyUserData(): UserDataMigrationResult {
  const newUserData = app.getPath('userData')

  // If the new directory already exists, we've either already migrated or
  // this is a fresh FrostDeck install. Either way, don't touch the old dir.
  if (existsSync(newUserData)) {
    return { migrated: false, reason: 'new userData already exists' }
  }

  // Find which legacy directory exists.
  const appDataRoot = app.getPath('appData')
  let oldUserData: string | null = null
  for (const candidate of OLD_PRODUCT_NAMES) {
    const path = join(appDataRoot, candidate)
    if (existsSync(path)) {
      oldUserData = path
      break
    }
  }

  if (!oldUserData) {
    return { migrated: false, reason: 'no legacy LaunchDeck directory to migrate' }
  }

  try {
    renameSync(oldUserData, newUserData)
    return { migrated: true, from: oldUserData, to: newUserData }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return {
      migrated: false,
      from: oldUserData,
      to: newUserData,
      reason: `rename failed: ${msg}`,
    }
  }
}
