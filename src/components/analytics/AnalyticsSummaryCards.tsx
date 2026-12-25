import { Activity, CheckCircle, Clock, Timer, TrendingDown, TrendingUp } from 'lucide-react'
import type { ComponentType } from 'react'
import { GlassPanel } from '@/components/ui'
import { formatDuration, formatTimeSaved, getTrendPercent } from './analytics.utils'
import type { AnalyticsSummary } from './types'

function TrendArrow({ value, invertColor }: { value: number; invertColor?: boolean }) {
  const isPositive = value >= 0
  const color = invertColor
    ? isPositive
      ? 'text-danger'
      : 'text-ok'
    : isPositive
      ? 'text-ok'
      : 'text-danger'

  return (
    <span className={`inline-flex items-center gap-0.5 text-small font-medium ${color}`}>
      {isPositive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
      {Math.abs(value).toFixed(1)}%
    </span>
  )
}

function StatCard({
  icon: Icon,
  label,
  value,
  subValue,
  trend,
  invertTrendColor,
}: {
  icon: ComponentType<{ className?: string }>
  label: string
  value: string
  subValue?: string
  trend?: number
  invertTrendColor?: boolean
}) {
  return (
    <GlassPanel variant="tile" className="rounded-panel p-4 h-full min-w-0">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Icon className="fr-icon fr-icon-small text-text-2" />
          <span className="text-small text-text-3 font-medium">
            {label}
          </span>
        </div>
        {trend !== undefined && <TrendArrow value={trend} invertColor={invertTrendColor} />}
      </div>
      <div className="text-large font-semibold text-text">
        {value}
      </div>
      {subValue && (
        <div className="text-small text-text-3 mt-0.5">
          {subValue}
        </div>
      )}
    </GlassPanel>
  )
}

export function AnalyticsSummaryCards({ summary }: { summary: AnalyticsSummary | null }) {
  const execTrend = summary?.prevTotalExecutions !== undefined
    ? getTrendPercent(summary.totalExecutions, summary.prevTotalExecutions)
    : undefined
  const successTrend = summary?.prevSuccessRate !== undefined
    ? getTrendPercent(summary.successRate, summary.prevSuccessRate)
    : undefined
  const durationTrend = summary?.prevAverageDuration !== undefined
    ? getTrendPercent(summary.averageDuration, summary.prevAverageDuration)
    : undefined
  const savedTrend = summary?.prevTimeSaved !== undefined
    ? getTrendPercent(summary.timeSavedEstimate, summary.prevTimeSaved)
    : undefined

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-3">
      <StatCard
        icon={Activity}
        label="Total executions"
        value={summary?.totalExecutions?.toLocaleString() ?? '0'}
        subValue={`${summary?.totalWorkflowExecutions ?? 0} workflows`}
        trend={execTrend}
      />
      <StatCard
        icon={CheckCircle}
        label="Success rate"
        value={`${(summary?.successRate ?? 0).toFixed(1)}%`}
        subValue={`${summary?.successCount ?? 0} succeeded, ${summary?.errorCount ?? 0} failed`}
        trend={successTrend}
      />
      <StatCard
        icon={Clock}
        label="Average duration"
        value={formatDuration(summary?.averageDuration ?? 0)}
        subValue="vs previous period"
        trend={durationTrend}
        invertTrendColor
      />
      <StatCard
        icon={Timer}
        label="Time saved"
        value={formatTimeSaved(summary?.timeSavedEstimate ?? 0)}
        subValue="Estimated vs manual"
        trend={savedTrend}
      />
    </div>
  )
}
