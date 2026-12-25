// ---------------------------------------------------------------------------
// FrostDeck  -  System Monitor Widget
// ---------------------------------------------------------------------------

import { useState, useEffect } from 'react'
import type { Tile } from '@/types'
import { TILE_SPANS } from '../Tile'

interface SystemInfo {
  cpuUsage: number
  totalMem: number
  freeMem: number
  usedMem: number
}

interface SystemMonitorWidgetProps {
  tile: Tile
}

function barColor(pct: number): string {
  if (pct < 80) return 'var(--fr-accent)'
  if (pct < 95) return 'var(--fr-warn)'
  return 'var(--fr-danger)'
}

function formatBytes(bytes: number): string {
  const gb = bytes / (1024 * 1024 * 1024)
  return `${gb.toFixed(1)} GB`
}

function UsageBar({ label, pct, detail }: { label: string; pct: number; detail?: string }) {
  const color = barColor(pct)
  return (
    <div className="w-full">
      <div className="mb-0.5 flex items-center justify-between text-small text-text-3">
        <span>{label}</span>
        <span>{detail ?? `${Math.round(pct)}%`}</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-rest">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${Math.min(pct, 100)}%`, backgroundColor: color }}
        />
      </div>
    </div>
  )
}

export function SystemMonitorWidget({ tile }: SystemMonitorWidgetProps) {
  const [info, setInfo] = useState<SystemInfo | null>(null)

  useEffect(() => {
    let cancelled = false

    async function fetch() {
      try {
        const data: SystemInfo = await window.api.system.getInfo()
        if (!cancelled) setInfo(data)
      } catch {
        // IPC not available yet
      }
    }

    fetch()
    const id = setInterval(fetch, 5000)
    return () => {
      cancelled = true
      clearInterval(id)
    }
  }, [])

  const [cols, rows] = TILE_SPANS[tile.size]
  const expanded = cols >= 2 && rows >= 2

  if (!info) {
    return (
      <div className="flex h-full w-full items-center justify-center text-small text-text-3">
        Loading...
      </div>
    )
  }

  const memPct = (info.usedMem / info.totalMem) * 100

  return (
    <div className="flex h-full w-full flex-col justify-center gap-2 p-3">
      <UsageBar
        label="CPU"
        pct={info.cpuUsage}
      />
      <UsageBar
        label="RAM"
        pct={memPct}
        detail={expanded ? `${formatBytes(info.usedMem)} / ${formatBytes(info.totalMem)}` : `${Math.round(memPct)}%`}
      />
    </div>
  )
}
