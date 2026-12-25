export interface AnalyticsSummary {
  totalExecutions: number
  successCount: number
  errorCount: number
  successRate: number
  averageDuration: number
  timeSavedEstimate: number
  totalWorkflowExecutions: number
  workflowSuccessCount: number
  workflowErrorCount: number
  prevTotalExecutions?: number
  prevSuccessRate?: number
  prevAverageDuration?: number
  prevTimeSaved?: number
}

export interface TimelineEntry {
  date: string
  successCount: number
  errorCount: number
  total: number
}

export interface TopTile {
  tileId: string
  tileName: string
  tileType: string
  executionCount: number
  successCount: number
  errorCount: number
  avgDuration: number
  lastRunAt?: string
}

export interface TopWorkflow {
  workflowId: string
  workflowName: string
  executionCount: number
  successCount: number
  errorCount: number
  avgDuration: number
  lastRunAt?: string
}

export interface RecentError {
  id: string
  name: string
  type: 'tile' | 'workflow'
  error: string
  startedAt: string
  duration: number
}

export interface HourlyHeatmap {
  hour: number
  count: number
}

export type TimePeriod = '7d' | '30d' | '90d' | 'all'

export interface AnalyticsDashboardProps {
  summary: AnalyticsSummary | null
  timeline: TimelineEntry[]
  topTiles: TopTile[]
  topWorkflows: TopWorkflow[]
  recentErrors: RecentError[]
  heatmap: HourlyHeatmap[]
  loading: boolean
  period: TimePeriod
  onPeriodChange: (value: string) => void
}
