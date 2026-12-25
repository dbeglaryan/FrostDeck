// ---------------------------------------------------------------------------
// useSystemTelemetry — lightweight CPU/RAM polling for the status bar.
// ---------------------------------------------------------------------------
// Polls `window.api.system.getInfo()` every 3 seconds while the app is
// foregrounded. Pauses while the document is hidden to avoid useless work
// when the user has tabbed away.
//
// Returns the latest sample plus a `loading` flag for the very first read.
// All numbers are pre-rounded for display so consumers don't sprinkle
// `.toFixed()` calls everywhere.
// ---------------------------------------------------------------------------

import { useEffect, useState } from 'react'

export interface SystemTelemetry {
  /** CPU usage as an integer percent (0-100) */
  cpuPct: number
  /** RAM in use, gigabytes, 1 decimal place */
  ramUsedGb: number
  /** Total RAM, gigabytes, integer */
  ramTotalGb: number
  /** RAM used as integer percent */
  ramPct: number
}

const POLL_MS = 3_000

export function useSystemTelemetry(): SystemTelemetry | null {
  const [sample, setSample] = useState<SystemTelemetry | null>(null)

  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null

    const poll = async (): Promise<void> => {
      try {
        const info = await window.api?.system?.getInfo?.()
        if (cancelled || !info) return
        const totalGb = info.totalMem / 1024 / 1024 / 1024
        const usedGb = info.usedMem / 1024 / 1024 / 1024
        setSample({
          cpuPct: Math.max(0, Math.min(100, Math.round(info.cpuUsage))),
          ramUsedGb: Math.round(usedGb * 10) / 10,
          ramTotalGb: Math.round(totalGb),
          ramPct: Math.round((info.usedMem / info.totalMem) * 100),
        })
      } catch {
        // System info IPC is best-effort. Swallow failures so the status
        // bar doesn't show a noisy error for a cosmetic readout.
      }
      if (!cancelled) {
        timer = setTimeout(poll, POLL_MS)
      }
    }

    const start = (): void => {
      if (timer === null) poll()
    }
    const stop = (): void => {
      if (timer !== null) {
        clearTimeout(timer)
        timer = null
      }
    }

    if (typeof document === 'undefined' || document.visibilityState === 'visible') {
      start()
    }
    const onVis = (): void => {
      if (document.visibilityState === 'visible') start()
      else stop()
    }
    document.addEventListener('visibilitychange', onVis)

    return () => {
      cancelled = true
      stop()
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])

  return sample
}
