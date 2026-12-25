import type { TimePeriod } from './types'

export const PERIOD_LABELS: Record<TimePeriod, string> = {
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  '90d': 'Last 90 days',
  all: 'All time',
}

export const PERIOD_DAYS: Record<TimePeriod, number> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
  all: 365,
}

export const NODE_COLORS = [
  'var(--fr-accent)',
  'var(--fr-text-2)',
  'var(--fr-control)',
  'color-mix(in srgb, var(--fr-accent) 55%, var(--fr-clear))',
  'color-mix(in srgb, var(--fr-text-2) 45%, var(--fr-clear))',
  'color-mix(in srgb, var(--fr-accent) 30%, var(--fr-clear))',
]

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`
  const minutes = Math.floor(ms / 60_000)
  const seconds = Math.round((ms % 60_000) / 1000)
  return `${minutes}m ${seconds}s`
}

export function formatTimeSaved(ms: number): string {
  const hours = ms / 3_600_000
  if (hours >= 1) return `${hours.toFixed(1)}h`
  const minutes = ms / 60_000
  if (minutes >= 1) return `${minutes.toFixed(0)}m`
  return `${(ms / 1000).toFixed(0)}s`
}

export function formatDate(dateStr: string): string {
  const d = new Date(dateStr)
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}

export function formatShortDate(dateStr: string): string {
  const d = new Date(dateStr)
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime()
  const minutes = Math.floor(diff / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

export function getTrendPercent(current: number, previous: number): number {
  if (previous === 0) return current > 0 ? 100 : 0
  return ((current - previous) / previous) * 100
}
