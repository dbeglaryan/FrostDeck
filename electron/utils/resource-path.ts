// ---------------------------------------------------------------------------
// FrostDeck  -  Files that ship beside the code (icons)
// ---------------------------------------------------------------------------

import { app } from 'electron'
import { join } from 'node:path'

/** A file in the folder `resources`, in development and in the installed program. */
export function resourcePath(name: string): string {
  // The installer unpacks this folder, because Windows cannot read an icon inside the archive.
  return join(app.getAppPath().replace(/app\.asar$/, 'app.asar.unpacked'), 'resources', name)
}
