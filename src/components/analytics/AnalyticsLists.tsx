import { Fragment, useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle, ChevronRight } from 'lucide-react'
import { Badge, GlassPanel } from '@/components/ui'
import { cn } from '@/lib/utils'
import { formatDuration, timeAgo } from './analytics.utils'
import type { RecentError } from './types'

export function ErrorHotspotsTable({ errors }: { errors: RecentError[] }) {
  const hotspots = useMemo(() => {
    const map = new Map<string, { nodeType: string; errorMessage: string; count: number; workflows: string[] }>()
    errors.forEach((err) => {
      const key = `${err.type}:${err.error}`
      const existing = map.get(key)
      if (existing) {
        existing.count++
        if (!existing.workflows.includes(err.name)) {
          existing.workflows.push(err.name)
        }
      } else {
        map.set(key, {
          nodeType: err.type,
          errorMessage: err.error,
          count: 1,
          workflows: [err.name],
        })
      }
    })
    return Array.from(map.values()).sort((a, b) => b.count - a.count)
  }, [errors])

  const [expandedRow, setExpandedRow] = useState<number | null>(null)

  return (
    <GlassPanel variant="tile" className="rounded-panel p-5">
      <div className="flex items-center gap-2 mb-3">
        <AlertTriangle className="w-4 h-4 text-danger" />
        <h3 className="text-body font-semibold text-text">
          Error hotspots
        </h3>
      </div>

      {hotspots.length === 0 ? (
        <div className="flex items-center gap-2 py-4">
          <CheckCircle className="w-4 h-4 text-ok" />
          <p className="text-note text-text-3">
            No errors recorded, all clear!
          </p>
        </div>
      ) : (
        <>
          <div className="md:hidden flex flex-col gap-2">
            {hotspots.map((spot, i) => (
              <button
                key={i}
                type="button"
                className="text-left rounded-control border border-edge p-3 bg-frost"
                onClick={() => setExpandedRow(expandedRow === i ? null : i)}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <Badge variant="default">
                        {spot.nodeType}
                      </Badge>
                      <span className="text-small font-mono text-text-3">
                        {spot.count}x
                      </span>
                    </div>
                    <p className="text-small text-danger break-words">
                      {spot.errorMessage}
                    </p>
                  </div>
                  <ChevronRight className={cn('w-3.5 h-3.5 shrink-0 text-text-3 transition-transform', expandedRow === i && 'rotate-90')} />
                </div>
                {expandedRow === i && (
                  <div className="mt-3 flex flex-col gap-1">
                    <span className="text-small text-text-3 font-medium">
                      Affected workflows:
                    </span>
                    {spot.workflows.map((w, j) => (
                      <span
                        key={j}
                        className="text-small text-text-2 flex items-center gap-1"
                      >
                        <ChevronRight className="w-2.5 h-2.5 text-text-3" />
                        {w}
                      </span>
                    ))}
                  </div>
                )}
              </button>
            ))}
          </div>
          <div className="hidden md:block overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-line">
                <th className="text-left text-small font-semibold text-text-3 pb-2 pr-3">
                  Type
                </th>
                <th className="text-left text-small font-semibold text-text-3 pb-2 pr-3">
                  Error message
                </th>
                <th className="text-right text-small font-semibold text-text-3 pb-2">
                  Count
                </th>
              </tr>
            </thead>
            <tbody>
              {hotspots.map((spot, i) => (
                <Fragment key={i}>
                  <tr
                    className="border-b border-line cursor-pointer hover:bg-hover transition-colors"
                    onClick={() => setExpandedRow(expandedRow === i ? null : i)}
                  >
                    <td className="py-2 pr-3">
                      <Badge variant="default">
                        {spot.nodeType}
                      </Badge>
                    </td>
                    <td className="py-2 pr-3">
                      <span className="text-small text-danger truncate block max-w-[300px]">
                        {spot.errorMessage}
                      </span>
                    </td>
                    <td className="py-2 text-right">
                      <span className="text-small font-mono text-text-2">
                        {spot.count}x
                      </span>
                    </td>
                  </tr>
                  {expandedRow === i && (
                    <tr>
                      <td colSpan={3} className="py-2 pb-3">
                        <div className="pl-4 flex flex-col gap-1">
                          <span className="text-small text-text-3 font-medium">
                            Affected workflows:
                          </span>
                          {spot.workflows.map((w, j) => (
                            <span
                              key={j}
                              className="text-small text-text-2 flex items-center gap-1"
                            >
                              <ChevronRight className="w-2.5 h-2.5 text-text-3" />
                              {w}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
          </div>
        </>
      )}
    </GlassPanel>
  )
}

export function RecentErrorsList({ errors }: { errors: RecentError[] }) {
  return (
    <GlassPanel variant="tile" className="rounded-panel p-5">
      <h3 className="text-body font-semibold text-text mb-3">
        Recent errors
      </h3>
      {errors.length === 0 ? (
        <p className="text-note text-text-3">
          No errors recorded
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {errors.map((err) => (
            <div
              key={err.id}
              className="flex items-start gap-2 p-2 rounded-small border border-danger"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-danger shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-small font-medium text-text truncate">
                    {err.name}
                  </span>
                  <Badge variant="default">
                    {err.type}
                  </Badge>
                  <span className="text-small text-text-3 shrink-0">
                    {timeAgo(err.startedAt)}
                  </span>
                </div>
                <p className="text-small text-danger truncate mt-0.5">
                  {err.error}
                </p>
                <span className="text-small text-text-3">
                  Duration: {formatDuration(err.duration)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </GlassPanel>
  )
}
