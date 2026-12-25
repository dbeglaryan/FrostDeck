// ---------------------------------------------------------------------------
// FrostDeck  -  BatchRunPanel
// Slide-in panel for running a workflow once per item in an input array,
// with configurable concurrency, progress tracking, and pause/cancel.
// ---------------------------------------------------------------------------

import { useEffect, useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Play, Pause, RotateCcw, Square, ListTodo, CheckCircle2, XCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button, IconButton } from '@/components/ui'
import { transitions } from '@/design-system/animations'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type BatchStatus = 'idle' | 'running' | 'paused' | 'done'

interface BatchProgress {
  completed: number
  total: number
  successes: number
  failures: number
}

interface BatchItemResult {
  index: number
  item: unknown
  success: boolean
  error?: string
  duration: number
}

interface BatchCompleteData {
  total?: number
  successes?: number
  failures?: number
  results?: BatchItemResult[]
  error?: string
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface BatchRunPanelProps {
  workflowId: string
  onClose: () => void
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function BatchRunPanel({ workflowId, onClose }: BatchRunPanelProps) {
  const [rawInput, setRawInput] = useState('')
  const [items, setItems] = useState<unknown[] | null>(null)
  const [parseError, setParseError] = useState<string | null>(null)
  const [concurrency, setConcurrency] = useState(3)
  const [status, setStatus] = useState<BatchStatus>('idle')
  const [progress, setProgress] = useState<BatchProgress>({ completed: 0, total: 0, successes: 0, failures: 0 })
  const [results, setResults] = useState<BatchItemResult[]>([])
  const [batchError, setBatchError] = useState<string | null>(null)

  // -------------------------------------------------------------------------
  // Register IPC listeners
  // -------------------------------------------------------------------------

  useEffect(() => {
    window.api?.batch?.onProgress?.((data) => {
      setProgress(data)
    })

    window.api?.batch?.onComplete?.((data) => {
      const d = data as BatchCompleteData
      if (d.error) {
        setBatchError(d.error)
      } else {
        setProgress({
          completed: d.total ?? 0,
          total: d.total ?? 0,
          successes: d.successes ?? 0,
          failures: d.failures ?? 0,
        })
        setResults(d.results ?? [])
      }
      setStatus('done')
    })

    return () => {
      window.api?.batch?.offProgress?.()
      window.api?.batch?.offComplete?.()
    }
  }, [])

  // -------------------------------------------------------------------------
  // Handlers
  // -------------------------------------------------------------------------

  const handleParse = useCallback(() => {
    setParseError(null)
    try {
      const parsed = JSON.parse(rawInput.trim())
      if (!Array.isArray(parsed)) {
        setParseError('Input must be a JSON array (e.g. [{"name":"Alice"}])')
        setItems(null)
        return
      }
      setItems(parsed)
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Invalid JSON')
      setItems(null)
    }
  }, [rawInput])

  const handleStart = useCallback(async () => {
    if (!items || items.length === 0) return
    setStatus('running')
    setBatchError(null)
    setResults([])
    setProgress({ completed: 0, total: items.length, successes: 0, failures: 0 })
    await window.api?.batch?.start?.(workflowId, items, concurrency)
  }, [workflowId, items, concurrency])

  const handlePause = useCallback(async () => {
    await window.api?.batch?.pause?.(workflowId)
    setStatus('paused')
  }, [workflowId])

  const handleResume = useCallback(async () => {
    await window.api?.batch?.resume?.(workflowId)
    setStatus('running')
  }, [workflowId])

  const handleCancel = useCallback(async () => {
    await window.api?.batch?.abort?.(workflowId)
    setStatus('done')
  }, [workflowId])

  const handleReset = useCallback(() => {
    setStatus('idle')
    setProgress({ completed: 0, total: 0, successes: 0, failures: 0 })
    setResults([])
    setBatchError(null)
  }, [])

  // -------------------------------------------------------------------------
  // Derived
  // -------------------------------------------------------------------------

  const progressPct = progress.total > 0 ? progress.completed / progress.total : 0

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <AnimatePresence>
      <motion.div
        key="batch-run-panel"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={transitions.fast}
        className={cn(
          'absolute top-0 right-0 h-full z-30',
          'w-[380px] flex flex-col',
          'bg-frost border-l border-line',
        )}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-line shrink-0">
          <div className="flex items-center gap-2">
            <ListTodo className="w-4 h-4 text-text-3" />
            <span className="text-note font-semibold text-text">Run for many rows</span>
          </div>
          <IconButton size="sm" onClick={onClose} aria-label="Close batch panel">
            <X className="w-3.5 h-3.5" />
          </IconButton>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">

          {/* Input section */}
          <div className="space-y-2">
            <label className="text-small font-medium text-text-2">
              Input Items (JSON array)
            </label>
            <textarea
              value={rawInput}
              onChange={(e) => { setRawInput(e.target.value); setParseError(null) }}
              placeholder={'[{"name":"Alice"},{"name":"Bob"}]'}
              rows={5}
              className={cn(
                'w-full resize-y rounded-control px-3 py-2 text-small font-mono',
                'bg-frost border text-text-2 placeholder-text-3',
                parseError
                  ? 'border-danger'
                  : 'border-edge',
              )}
              disabled={status === 'running' || status === 'paused'}
            />
            {parseError && (
              <p className="text-small text-danger">{parseError}</p>
            )}
            {items !== null && !parseError && (
              <p className="text-small text-ok">
                {items.length} item{items.length !== 1 ? 's' : ''} parsed
              </p>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={handleParse}
              disabled={!rawInput.trim() || status === 'running' || status === 'paused'}
              className="w-full border border-edge text-text-2 hover:text-text"
            >
              Parse
            </Button>
          </div>

          {/* Settings */}
          <div className="flex items-center gap-3">
            <label className="text-small font-medium text-text-2 shrink-0">
              Concurrency
            </label>
            <input
              type="number"
              min={1}
              max={10}
              value={concurrency}
              onChange={(e) => setConcurrency(Math.max(1, Math.min(10, Number(e.target.value))))}
              disabled={status === 'running' || status === 'paused'}
              className={cn(
                'w-16 rounded-small px-2 py-1 text-small text-center',
                'bg-frost border border-edge text-text-2',
              )}
            />
            <span className="text-small text-text-3">(1–10)</span>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap gap-2">
            {status === 'idle' || status === 'done' ? (
              <Button
                size="sm"
                variant="primary"
                onClick={status === 'done' ? handleReset : handleStart}
                disabled={status === 'idle' && (!items || items.length === 0)}
                className="flex items-center gap-1.5"
              >
                {status === 'done' ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    Start batch
                  </>
                )}
              </Button>
            ) : null}

            {status === 'idle' && items && items.length > 0 && (
              <Button
                size="sm"
                variant="primary"
                onClick={handleStart}
                className="flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5" />
                Start batch
              </Button>
            )}

            {status === 'running' && (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handlePause}
                  className="flex items-center gap-1.5 border border-edge text-text-2"
                >
                  <Pause className="w-3.5 h-3.5" />
                  Pause
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleCancel}
                  className="flex items-center gap-1.5 border border-danger text-danger hover:text-danger"
                >
                  <Square className="w-3.5 h-3.5" />
                  Cancel
                </Button>
              </>
            )}

            {status === 'paused' && (
              <>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={handleResume}
                  className="flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  Resume
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleCancel}
                  className="flex items-center gap-1.5 border border-danger text-danger hover:text-danger"
                >
                  <Square className="w-3.5 h-3.5" />
                  Cancel
                </Button>
              </>
            )}
          </div>

          {/* Progress */}
          {(status === 'running' || status === 'paused' || (status === 'done' && progress.total > 0)) && (
            <div className="space-y-2">
              <p className="text-small text-text-2">
                Completed: <span className="text-text font-medium">{progress.completed}</span>
                {' / '}
                <span className="text-text font-medium">{progress.total}</span>
                {' | '}
                <CheckCircle2 className="w-3 h-3 inline text-ok mr-0.5" />
                <span className="text-ok font-medium">{progress.successes}</span>
                {' successes | '}
                <XCircle className="w-3 h-3 inline text-danger mr-0.5" />
                <span className="text-danger font-medium">{progress.failures}</span>
                {' failures'}
              </p>
              <div className="w-full h-1.5 rounded-full bg-press overflow-hidden">
                <div
                  className={cn(
                    'h-full rounded-full transition-all duration-300',
                    status === 'paused' ? 'bg-warn' : 'bg-accent',
                  )}
                  style={{ width: `${progressPct * 100}%` }}
                />
              </div>
              {status === 'paused' && (
                <p className="text-small text-warn">Paused, waiting to resume</p>
              )}
            </div>
          )}

          {/* Error */}
          {batchError && (
            <div className="rounded-control border border-danger px-3 py-2">
              <p className="text-small text-danger">{batchError}</p>
            </div>
          )}

          {/* Results table */}
          {status === 'done' && results.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-small font-medium text-text-3">Results</p>
              <div className="rounded-control border border-edge overflow-hidden">
                <table className="w-full text-small">
                  <thead>
                    <tr className="bg-hover border-b border-line">
                      <th className="px-3 py-1.5 text-left text-text-3 font-medium w-10">#</th>
                      <th className="px-3 py-1.5 text-left text-text-3 font-medium">Item</th>
                      <th className="px-3 py-1.5 text-left text-text-3 font-medium w-16">Status</th>
                      <th className="px-3 py-1.5 text-right text-text-3 font-medium w-16">Duration</th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.map((r) => {
                      const itemSummary = JSON.stringify(r.item)
                      const truncated = itemSummary.length > 40 ? itemSummary.slice(0, 40) + '…' : itemSummary
                      return (
                        <tr
                          key={r.index}
                          className="border-b border-line last:border-0 hover:bg-hover transition-colors"
                          title={r.error ?? undefined}
                        >
                          <td className="px-3 py-1.5 text-text-3">{r.index}</td>
                          <td className="px-3 py-1.5 text-text-2 font-mono max-w-[140px] truncate">{truncated}</td>
                          <td className="px-3 py-1.5">
                            {r.success ? (
                              <span className="flex items-center gap-1 text-ok">
                                <CheckCircle2 className="w-3 h-3" />
                                OK
                              </span>
                            ) : (
                              <span className="flex items-center gap-1 text-danger" title={r.error}>
                                <XCircle className="w-3 h-3" />
                                Fail
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-1.5 text-right text-text-3">
                            {r.duration < 1000 ? `${r.duration}ms` : `${(r.duration / 1000).toFixed(1)}s`}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  )
}
