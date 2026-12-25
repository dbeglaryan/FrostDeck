// ---------------------------------------------------------------------------
// FrostDeck  -  Native Windows input add-on
// ---------------------------------------------------------------------------
// The one place that loads native/winput. The path is relative to the built
// main file (out/main/index.js), so it must not be repeated in modules that
// the build puts into out/main/chunks.
// ---------------------------------------------------------------------------

type WinputModule = { available?: boolean; native?: unknown }

/** The add-on, or null when it is missing or does not load. */
export function loadWinput(): WinputModule | null {
  try {
    return require('../../native/winput') as WinputModule
  } catch {
    return null
  }
}
