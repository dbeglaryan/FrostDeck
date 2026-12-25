// ---------------------------------------------------------------------------
// FrostDeck  -  Bootstrap IPC
// ---------------------------------------------------------------------------
// Returns all data needed by the renderer's 7 startup stores in a single
// IPC round-trip. The SQLite queries run synchronously (better-sqlite3) so
// they complete in a single event-loop tick with no await overhead.
// ---------------------------------------------------------------------------

import { ipcMain } from 'electron'
import { isTrustedSender } from '../utils/ipc-validation'
import * as pagesRepo from '../db/repositories/pages.repo'
import * as tilesRepo from '../db/repositories/tiles.repo'
import * as settingsRepo from '../db/repositories/settings.repo'
import * as snippetsRepo from '../db/repositories/snippets.repo'
import * as variablesRepo from '../db/repositories/variables.repo'
import * as webhooksRepo from '../db/repositories/webhooks.repo'
import * as schedulesRepo from '../db/repositories/schedules.repo'
import { listSecrets } from '../services/secrets-vault'

export interface BootstrapPayload {
  pages: ReturnType<typeof pagesRepo.getAllPages>
  tiles: ReturnType<typeof tilesRepo.getAllTiles>
  settings: ReturnType<typeof settingsRepo.getAllSettings>
  snippets: ReturnType<typeof snippetsRepo.getAllSnippets>
  variables: ReturnType<typeof variablesRepo.getAllVariables>
  webhooks: ReturnType<typeof webhooksRepo.getAllWebhooks>
  scheduledTasks: ReturnType<typeof schedulesRepo.getAllScheduledTasks>
  secretKeys: string[]
}

export function registerBootstrapIPC(): void {
  ipcMain.handle('app:bootstrap', (event): BootstrapPayload => {
    if (!isTrustedSender(event)) throw new Error('Untrusted sender')

    // All better-sqlite3 calls are synchronous — no await needed.
    // They complete in a single event-loop tick, effectively batching
    // all startup queries together.
    return {
      pages: pagesRepo.getAllPages(),
      tiles: tilesRepo.getAllTiles(),
      settings: settingsRepo.getAllSettings(),
      snippets: snippetsRepo.getAllSnippets(),
      variables: variablesRepo.getAllVariables(),
      webhooks: webhooksRepo.getAllWebhooks(),
      scheduledTasks: schedulesRepo.getAllScheduledTasks(),
      secretKeys: listSecrets(),
    }
  })
}
