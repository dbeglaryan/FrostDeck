import { useEffect, useMemo, useState } from 'react'
import { Clock, CheckCircle2, Timer } from 'lucide-react'
import type { WorkflowNode, WorkflowNodeStatus } from '@/types/workflow.types'
import { formatElapsedTime } from './workflow-canvas.helpers'

interface ExecutionProgressOverlayProps {
  nodeStatuses: Record<string, WorkflowNodeStatus>
  currentNodeId: string | null
  totalNodes: number
  executionState: string
  executionLog: { duration: number; nodeLabel: string }[]
  nodes: WorkflowNode[]
}

export function ExecutionProgressOverlay({
  nodeStatuses,
  currentNodeId,
  totalNodes,
  executionState,
  executionLog,
  nodes,
}: ExecutionProgressOverlayProps) {
  const [elapsedMs, setElapsedMs] = useState(0)
  const [startTime] = useState(() => Date.now())

  useEffect(() => {
    if (executionState !== 'running' && executionState !== 'paused' && executionState !== 'debugging') {
      return
    }

    const interval = setInterval(() => {
      setElapsedMs(Date.now() - startTime)
    }, 100)

    return () => clearInterval(interval)
  }, [executionState, startTime])

  const completedCount = Object.values(nodeStatuses).filter(
    (status) => status === 'success' || status === 'error' || status === 'skipped',
  ).length
  const progressPct = totalNodes > 0 ? (completedCount / totalNodes) * 100 : 0

  const currentNodeLabel = currentNodeId
    ? nodes.find((node) => node.id === currentNodeId)?.label ?? 'Unknown'
    : '--'

  const avgNodeDuration = useMemo(() => {
    const completed = executionLog.filter((entry) => entry.duration > 0)
    if (completed.length === 0) return 0
    return completed.reduce((sum, entry) => sum + entry.duration, 0) / completed.length
  }, [executionLog])

  const remainingNodes = totalNodes - completedCount
  const estimatedRemaining = avgNodeDuration > 0 ? Math.round(avgNodeDuration * remainingNodes) : 0

  const radius = 18
  const circumference = 2 * Math.PI * radius
  const strokeDashoffset = circumference - (progressPct / 100) * circumference

  if (executionState === 'idle') return null

  return (
    <div
      className="absolute right-3 top-3 z-[5] flex items-center gap-3 rounded-control border border-edge bg-over px-3 py-2"
    >
      <div className="relative w-[44px] h-[44px] shrink-0">
        <svg className="w-full h-full -rotate-90" viewBox="0 0 44 44">
          <circle
            cx="22"
            cy="22"
            r={radius}
            fill="none"
            stroke="var(--fr-rest)"
            strokeWidth="3"
          />
          <circle
            cx="22"
            cy="22"
            r={radius}
            fill="none"
            stroke="var(--fr-accent)"
            strokeWidth="3"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            style={{ transition: 'stroke-dashoffset 150ms linear' }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center text-small font-medium">
          {Math.round(progressPct)}%
        </div>
      </div>

      <div className="min-w-0">
        <div className="flex items-center gap-1.5 text-small font-medium text-text">
          <Clock className="w-3.5 h-3.5 text-text-2" />
          {formatElapsedTime(elapsedMs)}
          <span className="text-text-2">/</span>
          <span className="text-text-2">
            {estimatedRemaining > 0 ? `~${formatElapsedTime(estimatedRemaining)} left` : '--'}
          </span>
        </div>
        <div className="mt-0.5 flex items-center gap-1.5 text-small text-text-2">
          <CheckCircle2 className="w-3.5 h-3.5" />
          {completedCount} of {totalNodes} steps
          <span className="mx-1">•</span>
          <Timer className="w-3.5 h-3.5" />
          {currentNodeLabel}
        </div>
      </div>
    </div>
  )
}
