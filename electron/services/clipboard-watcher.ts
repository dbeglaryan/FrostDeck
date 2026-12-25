// ---------------------------------------------------------------------------
// FrostDeck  -  Clipboard Watcher
// ---------------------------------------------------------------------------
// Polls `clipboard.readText()` every 500ms and fires a callback when the
// content changes. Used by the clipboard-change trigger dispatcher; starts
// polling only while at least one subscribed workflow is active, stops
// when there are none.
// ---------------------------------------------------------------------------

import { clipboard } from 'electron'

let timer: NodeJS.Timeout | null = null
let lastSeen = ''
let listeners: Array<(text: string) => void> = []
const POLL_INTERVAL_MS = 500

function tick(): void {
  try {
    const current = clipboard.readText()
    // Treat empty as a no-op so "clear clipboard" doesn't thrash subscribers.
    if (current === lastSeen || current === '') return
    lastSeen = current
    for (const l of listeners) {
      try { l(current) } catch (err) { console.error('[ClipboardWatcher] Listener error:', err) }
    }
  } catch (err) {
    // clipboard can momentarily fail on platform edge cases — don't crash
    // the interval.
    console.warn('[ClipboardWatcher] tick failed:', err)
  }
}

export function startClipboardWatcher(onChange: (text: string) => void): () => void {
  listeners.push(onChange)
  if (!timer) {
    // Prime `lastSeen` so the first real change triggers; the current
    // clipboard state is not a "change event".
    try { lastSeen = clipboard.readText() } catch { lastSeen = '' }
    timer = setInterval(tick, POLL_INTERVAL_MS)
  }
  // Return an unsubscribe fn; stop the poll when the last listener leaves.
  return () => {
    listeners = listeners.filter((l) => l !== onChange)
    if (listeners.length === 0 && timer) {
      clearInterval(timer)
      timer = null
    }
  }
}

export function isClipboardWatcherActive(): boolean {
  return timer !== null
}

export function stopClipboardWatcher(): void {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
  listeners = []
}
