// ---------------------------------------------------------------------------
// FrostDeck  -  Countdown Widget
// ---------------------------------------------------------------------------

import { useState, useEffect } from 'react'
import type { Tile } from '@/types'

interface CountdownWidgetProps {
  tile: Tile
}

interface TimeLeft {
  days: number
  hours: number
  minutes: number
}

function computeTimeLeft(target: Date): TimeLeft | null {
  const diff = target.getTime() - Date.now()
  if (diff <= 0) return null
  const minutes = Math.floor(diff / 60_000) % 60
  const hours = Math.floor(diff / 3_600_000) % 24
  const days = Math.floor(diff / 86_400_000)
  return { days, hours, minutes }
}

export function CountdownWidget({ tile }: CountdownWidgetProps) {
  const targetDate = tile.config.targetDate as string | undefined
  const [timeLeft, setTimeLeft] = useState<TimeLeft | null>(() =>
    targetDate ? computeTimeLeft(new Date(targetDate)) : null
  )

  useEffect(() => {
    if (!targetDate) return
    const target = new Date(targetDate)

    function tick() {
      setTimeLeft(computeTimeLeft(target))
    }

    tick()
    const id = setInterval(tick, 60_000)
    return () => clearInterval(id)
  }, [targetDate])

  if (!targetDate) {
    return (
      <div className="flex h-full w-full items-center justify-center p-3 text-center text-small text-text-3">
        Set target date in tile settings
      </div>
    )
  }

  if (!timeLeft) {
    return (
      <div className="flex h-full w-full items-center justify-center p-3">
        <span className="text-note font-semibold" style={{ color: 'var(--fr-text)' }}>
          Completed!
        </span>
      </div>
    )
  }

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-2">
      <span
        className="font-mono font-semibold leading-none text-text"
        style={{ fontSize: 'clamp(0.85rem, 3vw, 1.5rem)' }}
      >
        {timeLeft.days}d {timeLeft.hours}h {timeLeft.minutes}m
      </span>
      <span className="text-small text-text-3">remaining</span>
    </div>
  )
}
