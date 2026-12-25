import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui'
import { AnalyticsSummaryCards } from './AnalyticsSummaryCards'
import {
  ExecutionChart,
  MostUsedWorkflows,
  NodeDistributionChart,
  PerformanceTrendChart,
} from './AnalyticsCharts'
import { ErrorHotspotsTable, RecentErrorsList } from './AnalyticsLists'
import type { AnalyticsDashboardProps } from './types'

export function AnalyticsDashboard({
  summary,
  timeline,
  topTiles,
  topWorkflows,
  recentErrors,
  heatmap,
  loading,
  period,
  onPeriodChange,
}: AnalyticsDashboardProps) {
  return (
    <div className="flex flex-col h-full">
      <div className="px-7 pb-4 pt-[22px] shrink-0 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-hero">
            Analytics
          </h1>
          <p className="text-note text-text-3 mt-0.5">
            Execution metrics and usage insights
          </p>
        </div>

        <Select value={period} onValueChange={onPeriodChange}>
          <SelectTrigger className="w-full sm:w-[160px] h-8 text-note">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7d">Last 7 days</SelectItem>
            <SelectItem value="30d">Last 30 days</SelectItem>
            <SelectItem value="90d">Last 90 days</SelectItem>
            <SelectItem value="all">All time</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex-1 overflow-y-auto px-4 sm:px-7 pb-6">
        {loading ? (
          <div className="flex items-center justify-center h-40 text-text-3">
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 border-2 border-control border-t-control rounded-full animate-spin" />
              Loading analytics...
            </div>
          </div>
        ) : (
          <div className="max-w-none 2xl:max-w-6xl flex flex-col gap-4">
            <AnalyticsSummaryCards summary={summary} />

            <ExecutionChart data={timeline} period={period} />

            <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-4">
              <MostUsedWorkflows tiles={topTiles} workflows={topWorkflows} />
              <NodeDistributionChart tiles={topTiles} />
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <ErrorHotspotsTable errors={recentErrors} />
              <PerformanceTrendChart data={timeline} />
            </div>

            <HourlyHeatmapChart data={heatmap} />
            <RecentErrorsList errors={recentErrors} />
          </div>
        )}
      </div>
    </div>
  )
}

function HourlyHeatmapChart({ data }: { data: { hour: number; count: number }[] }) {
  const maxCount = Math.max(...data.map((d) => d.count), 1)

  return (
    <div className="rounded-panel">
      <div className="bg-transparent">
        <div className="flex items-center gap-2 mb-3">
          <h3 className="text-body font-semibold text-text">
            Execution by hour
          </h3>
        </div>
        <div className="overflow-x-auto">
          <div className="flex gap-0.5 min-w-[520px]">
            {data.map((entry) => {
              const intensity = maxCount > 0 ? entry.count / maxCount : 0
              const bgOpacity = Math.max(0.05, intensity * 0.8)
              return (
                <div key={entry.hour} className="flex-1 flex flex-col items-center gap-1">
                  <div
                    className="w-full aspect-square rounded-check transition-colors"
                    style={{ backgroundColor: `hsl(var(--color-accent) / ${bgOpacity})` }}
                    title={`${entry.hour}:00 - ${entry.count} executions`}
                  />
                  {entry.hour % 3 === 0 && (
                    <span className="text-small text-text-3">
                      {entry.hour}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        </div>
        <div className="flex items-center justify-between mt-2 text-small text-text-3">
          <span>12 AM</span>
          <span>6 AM</span>
          <span>12 PM</span>
          <span>6 PM</span>
          <span>11 PM</span>
        </div>
      </div>
    </div>
  )
}
