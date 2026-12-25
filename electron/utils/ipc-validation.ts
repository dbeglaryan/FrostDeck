import type { IpcMainInvokeEvent } from 'electron'

/**
 * Validate that an IPC event originates from a trusted renderer frame.
 * Only file:// (production) and http://localhost: (dev) origins are accepted.
 */
export function isTrustedSender(event: IpcMainInvokeEvent): boolean {
  try {
    const url = event.senderFrame?.url
    if (!url) return false
    return url.startsWith('file://') || url.startsWith('http://localhost:')
  } catch {
    return false
  }
}
