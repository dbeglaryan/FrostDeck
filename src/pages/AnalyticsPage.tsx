// ---------------------------------------------------------------------------
// FrostDeck  -  Execution Analytics Dashboard
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { pageTransition } from '@/design-system/animations'
import { AnalyticsDashboard } from '@/components/analytics/AnalyticsDashboard'
import type {
  AnalyticsSummary,
  HourlyHeatmap,
  RecentError,
  TimePeriod,
  TimelineEntry,
  TopTile,
  TopWorkflow,
} from '@/components/analytics/types'
import { PERIOD_DAYS } from '@/components/analytics/analytics.utils'

export default function AnalyticsPage() {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null)
  const [timeline, setTimeline] = useState<TimelineEntry[]>([])
  const [topTiles, setTopTiles] = useState<TopTile[]>([])
  const [topWorkflows, setTopWorkflows] = useState<TopWorkflow[]>([])
  const [recentErrors, setRecentErrors] = useState<RecentError[]>([])
  const [heatmap, setHeatmap] = useState<HourlyHeatmap[]>([])
  const [loading, setLoading] = useState(true)
  const [period, setPeriod] = useState<TimePeriod>('30d')

  const loadData = useCallback(async (selectedPeriod: TimePeriod) => {
    setLoading(true)
    try {
      const days = PERIOD_DAYS[selectedPeriod]
      const [s, t, tt, tw, re, hm] = await Promise.all([
        window.api.analytics.getSummary(),
        window.api.analytics.getTimeline(days),
        window.api.analytics.getTopTiles(10),
        window.api.analytics.getTopWorkflows(10),
        window.api.analytics.getRecentErrors(10),
        window.api.analytics.getHourlyHeatmap(),
      ])
      setSummary(s as unknown as AnalyticsSummary)
      setTimeline(t as unknown as TimelineEntry[])
      setTopTiles(tt as unknown as TopTile[])
      setTopWorkflows(tw as unknown as TopWorkflow[])
      setRecentErrors(re as unknown as RecentError[])
      setHeatmap(hm as unknown as HourlyHeatmap[])
    } catch (err) {
      console.error('Failed to load analytics:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData(period)
  }, [period, loadData])

  return (
    <motion.div
      variants={pageTransition}
      initial="initial"
      animate="animate"
      exit="exit"
      className="flex flex-col h-full"
    >
      <AnalyticsDashboard
        summary={summary}
        timeline={timeline}
        topTiles={topTiles}
        topWorkflows={topWorkflows}
        recentErrors={recentErrors}
        heatmap={heatmap}
        loading={loading}
        period={period}
        onPeriodChange={(value) => setPeriod(value as unknown as TimePeriod)}
      />
    </motion.div>
  )
}
