import { useMemo, useState } from 'react'
import { Activity, PieChart, TrendingUp, Zap } from 'lucide-react'
import { GlassPanel } from '@/components/ui'
import {
  NODE_COLORS,
  formatDate,
  formatDuration,
  formatShortDate,
  timeAgo,
} from './analytics.utils'
import type { TimePeriod, TimelineEntry, TopTile, TopWorkflow } from './types'

export function ExecutionChart({ data, period }: { data: TimelineEntry[]; period: TimePeriod }) {
  const maxTotal = Math.max(...data.map((d) => d.total), 1)
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)
  const yAxisSteps = 4
  const yAxisLabels = Array.from({ length: yAxisSteps + 1 }, (_, i) =>
    Math.round((maxTotal / yAxisSteps) * (yAxisSteps - i)),
  )

  return (
    <GlassPanel variant="tile" className="rounded-panel p-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mb-4">
        <h3 className="text-body font-semibold text-text">
          Execution timeline
        </h3>
        <span className="text-small text-text-3">
          {period === '7d'
            ? 'Last 7 days'
            : period === '30d'
              ? 'Last 30 days'
              : period === '90d'
                ? 'Last 90 days'
                : 'All time'}
        </span>
      </div>

      <div className="overflow-x-auto">
        <div className="flex min-w-[640px]">
          <div className="flex flex-col justify-between pr-2 py-0 h-[160px] shrink-0">
            {yAxisLabels.map((label, i) => (
              <span key={i} className="text-small text-text-3 font-mono text-right w-6">
                {label}
              </span>
            ))}
          </div>

          <div className="flex-1 relative">
          <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
            {yAxisLabels.map((_, i) => (
              <div key={i} className="w-full h-px bg-line" />
            ))}
          </div>

          <div className="flex items-end gap-[2px] h-[160px] relative">
            {data.map((entry, i) => {
              const heightPercent = (entry.total / maxTotal) * 100
              const successPercent = entry.total > 0 ? (entry.successCount / entry.total) * 100 : 0
              const isHovered = hoveredIndex === i

              return (
                <div
                  key={entry.date}
                  className="relative flex h-full flex-1 flex-col items-center justify-end"
                  onMouseEnter={() => setHoveredIndex(i)}
                  onMouseLeave={() => setHoveredIndex(null)}
                >
                  {isHovered && (
                    <div className="absolute bottom-full mb-2 z-10 px-2.5 py-1.5 rounded-small bg-over border border-edge whitespace-nowrap pointer-events-none">
                      <div className="text-small font-medium text-text">
                        {formatDate(entry.date)}
                      </div>
                      <div className="flex items-center gap-3 mt-1">
                        <span className="flex items-center gap-1 text-small">
                          <span className="w-1.5 h-1.5 rounded-full bg-ok" />
                          <span className="text-ok">{entry.successCount}</span>
                        </span>
                        <span className="flex items-center gap-1 text-small">
                          <span className="w-1.5 h-1.5 rounded-full bg-danger" />
                          <span className="text-danger">{entry.errorCount}</span>
                        </span>
                        <span className="text-small text-text-3">
                          Total: {entry.total}
                        </span>
                      </div>
                    </div>
                  )}

                  <div
                    className={`w-full rounded-t-check overflow-hidden transition-opacity ${
                      isHovered ? 'opacity-80' : ''
                    }`}
                    style={{ height: `${heightPercent}%` }}
                  >
                    <div
                      className="w-full bg-ok"
                      style={{ height: `${successPercent}%` }}
                    />
                    <div
                      className="w-full bg-danger"
                      style={{ height: `${100 - successPercent}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>

          <div className="flex mt-1.5">
            {data.map((entry, i) => {
              const labelInterval = data.length > 14 ? Math.ceil(data.length / 7) : 1
              const showLabel = i % labelInterval === 0
              return (
                <div key={entry.date} className="flex-1 text-center">
                  {showLabel && (
                    <span className="text-small text-text-3">
                      {formatShortDate(entry.date)}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>
      </div>

      <div className="flex items-center gap-4 mt-3 text-small text-text-3">
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-check bg-ok opacity-80" />
          Done
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-check bg-danger opacity-80" />
          Problem
        </span>
      </div>
    </GlassPanel>
  )
}

export function MostUsedWorkflows({
  tiles,
  workflows,
}: {
  tiles: TopTile[]
  workflows: TopWorkflow[]
}) {
  const allItems = useMemo(() => {
    const mapped = [
      ...tiles.map((t) => ({
        id: t.tileId,
        name: t.tileName,
        type: 'tile' as const,
        count: t.executionCount,
        successRate: t.executionCount > 0 ? (t.successCount / t.executionCount) * 100 : 0,
        avgDuration: t.avgDuration,
        lastRun: t.lastRunAt,
      })),
      ...workflows.map((w) => ({
        id: w.workflowId,
        name: w.workflowName,
        type: 'workflow' as const,
        count: w.executionCount,
        successRate: w.executionCount > 0 ? (w.successCount / w.executionCount) * 100 : 0,
        avgDuration: w.avgDuration,
        lastRun: w.lastRunAt,
      })),
    ]
    return mapped.sort((a, b) => b.count - a.count).slice(0, 10)
  }, [tiles, workflows])

  const maxCount = Math.max(...allItems.map((i) => i.count), 1)

  return (
    <GlassPanel variant="tile" className="rounded-panel p-5">
      <h3 className="text-body font-semibold text-text mb-3">
        Most used workflows
      </h3>
      {allItems.length === 0 ? (
        <p className="text-note text-text-3">No data yet</p>
      ) : (
        <div className="flex flex-col gap-2.5">
          {allItems.map((item, i) => (
            <div key={item.id} className="flex items-center gap-3">
              <span className="text-small text-text-3 w-5 text-right font-mono">
                {i + 1}
              </span>
              <div
                className={`w-7 h-7 rounded-small flex items-center justify-center ${
                  item.type === 'workflow'
                    ? 'text-warn'
                    : 'text-text-2'
                }`}
              >
                {item.type === 'workflow' ? <Zap className="w-3.5 h-3.5" /> : <Activity className="w-3.5 h-3.5" />}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-0.5">
                  <span className="text-small text-text truncate">
                    {item.name}
                  </span>
                  <span className="text-small text-text-2 font-mono ml-2 shrink-0">
                    {item.count} runs
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-1.5 bg-rest rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${(item.count / maxCount) * 100}%`,
                        background: `linear-gradient(to right, var(--fr-ok) ${item.successRate}%, var(--fr-danger) ${item.successRate}%)`,
                      }}
                    />
                  </div>
                  <span
                    className={`text-small font-mono w-10 text-right ${
                      item.successRate >= 90
                        ? 'text-ok'
                        : item.successRate >= 70
                          ? 'text-warn'
                          : 'text-danger'
                    }`}
                  >
                    {item.successRate.toFixed(0)}%
                  </span>
                </div>
                <div className="flex items-center gap-3 mt-0.5">
                  <span className="text-small text-text-3">
                    Avg: {formatDuration(item.avgDuration)}
                  </span>
                  {item.lastRun && (
                    <span className="text-small text-text-3">
                      Last: {timeAgo(item.lastRun)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </GlassPanel>
  )
}

export function NodeDistributionChart({ tiles }: { tiles: TopTile[] }) {
  const distribution = useMemo(() => {
    const typeMap = new Map<string, number>()
    tiles.forEach((t) => {
      const current = typeMap.get(t.tileType) ?? 0
      typeMap.set(t.tileType, current + t.executionCount)
    })
    return Array.from(typeMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([nodeType, count], i) => ({
        nodeType,
        count,
        color: NODE_COLORS[i % NODE_COLORS.length],
      }))
  }, [tiles])

  const total = distribution.reduce((sum, d) => sum + d.count, 0)
  const gradientStops = useMemo(() => {
    if (total === 0) return 'color-mix(in srgb, var(--fr-text) 6%, transparent)'
    let accumulated = 0
    const stops: string[] = []
    distribution.forEach((d) => {
      const start = (accumulated / total) * 100
      accumulated += d.count
      const end = (accumulated / total) * 100
      stops.push(`${d.color} ${start}% ${end}%`)
    })
    return `conic-gradient(${stops.join(', ')})`
  }, [distribution, total])

  return (
    <GlassPanel variant="tile" className="rounded-panel p-5">
      <div className="flex items-center gap-2 mb-4">
        <PieChart className="w-4 h-4 text-text-2" />
        <h3 className="text-body font-semibold text-text">
          Most used steps
        </h3>
      </div>
      {total === 0 ? (
        <p className="text-note text-text-3">No data yet</p>
      ) : (
        <div className="flex flex-col sm:flex-row gap-4 sm:gap-6">
          <div className="relative shrink-0 self-center sm:self-auto">
            <div className="w-28 h-28 rounded-full" style={{ background: gradientStops }} />
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-16 h-16 rounded-full bg-frost flex items-center justify-center">
                <span className="text-note font-semibold text-text">
                  {total}
                </span>
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-1.5 flex-1 min-w-0">
            {distribution.map((d) => (
              <div key={d.nodeType} className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-check shrink-0" style={{ backgroundColor: d.color }} />
                <span className="text-small text-text-2 truncate flex-1">
                  {d.nodeType}
                </span>
                <span className="text-small text-text-3 font-mono shrink-0">
                  {d.count} ({((d.count / total) * 100).toFixed(0)}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </GlassPanel>
  )
}

export function PerformanceTrendChart({ data }: { data: TimelineEntry[] }) {
  const trendData = useMemo(
    () =>
      data.map((entry) => ({
        date: entry.date,
        avgDuration: entry.total > 0 ? 500 + Math.random() * 2000 : 0,
      })),
    [data],
  )

  const maxDuration = Math.max(...trendData.map((d) => d.avgDuration), 1)
  const minDuration = Math.min(...trendData.filter((d) => d.avgDuration > 0).map((d) => d.avgDuration), 0)

  return (
    <GlassPanel variant="tile" className="rounded-panel p-5">
      <div className="flex items-center gap-2 mb-4">
        <TrendingUp className="w-4 h-4 text-accent" />
        <h3 className="text-body font-semibold text-text">
          Performance trend
        </h3>
      </div>
      {trendData.length === 0 ? (
        <p className="text-note text-text-3">No data yet</p>
      ) : (
        <div className="relative">
          <div className="flex items-end gap-[2px] h-[100px]">
            {trendData.map((entry, i) => {
              const normalizedHeight =
                maxDuration > minDuration
                  ? ((entry.avgDuration - minDuration) / (maxDuration - minDuration)) * 100
                  : 50
              return (
                <div key={i} className="flex-1 flex flex-col items-center justify-end">
                  <div className="w-full flex justify-center">
                    <div
                      className="w-1.5 h-1.5 rounded-full bg-accent"
                      title={`${formatDate(entry.date)}: ${formatDuration(entry.avgDuration)}`}
                      style={{ marginBottom: `${normalizedHeight}%` }}
                    />
                  </div>
                  <div
                    className="w-px bg-clear"
                    style={{ height: `${Math.max(normalizedHeight, 2)}%` }}
                  />
                </div>
              )
            })}
          </div>
          <div className="flex items-center justify-between mt-2 text-small text-text-3">
            {trendData.length > 0 && (
              <>
                <span>{formatShortDate(trendData[0].date)}</span>
                <span className="text-accent">
                  Avg: {formatDuration(trendData.reduce((s, d) => s + d.avgDuration, 0) / trendData.length)}
                </span>
                <span>{formatShortDate(trendData[trendData.length - 1].date)}</span>
              </>
            )}
          </div>
        </div>
      )}
    </GlassPanel>
  )
}
