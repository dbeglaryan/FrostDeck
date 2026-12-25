// ---------------------------------------------------------------------------
// FrostDeck  -  Clock Widget
// ---------------------------------------------------------------------------

import { useState, useEffect } from 'react'
import type { Tile } from '@/types'

interface ClockWidgetProps {
  tile: Tile
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

function formatDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

export function ClockWidget({ tile: _tile }: ClockWidgetProps) {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-2">
      <span
        className="font-mono font-semibold leading-none text-text"
        style={{ fontSize: 'clamp(1.25rem, 4vw, 2.5rem)' }}
      >
        {formatTime(now)}
      </span>
      <span
        className="text-center text-text-3"
        style={{ fontSize: 'clamp(0.6rem, 1.5vw, 0.8rem)' }}
      >
        {formatDate(now)}
      </span>
    </div>
  )
}
