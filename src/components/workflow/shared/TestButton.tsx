// ---------------------------------------------------------------------------
// FrostDeck  -  TestButton  (run a test with result feedback)
// ---------------------------------------------------------------------------

import { useState, useCallback, useRef } from 'react'
import { Button } from '@/components/ui'
import { Check, X } from 'lucide-react'

export interface TestButtonProps {
  onTest: () => Promise<{ success: boolean; output?: unknown; error?: string }>
  label?: string
  disabled?: boolean
}

interface TestResult {
  success: boolean
  message: string
}

export function TestButton({ onTest, label = 'Test', disabled = false }: TestButtonProps) {
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<TestResult | null>(null)
  const clearTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const handleTest = useCallback(async () => {
    // Clear any pending timer
    if (clearTimer.current) clearTimeout(clearTimer.current)
    setResult(null)
    setLoading(true)

    try {
      const res = await onTest()
      const message = res.success
        ? res.output != null
          ? String(typeof res.output === 'object' ? JSON.stringify(res.output) : res.output)
          : 'Success'
        : res.error ?? 'Test failed'

      setResult({ success: res.success, message })
    } catch (err) {
      setResult({ success: false, message: err instanceof Error ? err.message : 'Unknown error' })
    } finally {
      setLoading(false)
      clearTimer.current = setTimeout(() => setResult(null), 5000)
    }
  }, [onTest])

  return (
    <div className="flex flex-col gap-2">
      <Button
        variant="secondary"
        size="sm"
        type="button"
        loading={loading}
        disabled={disabled || loading}
        onClick={handleTest}
      >
        {label}
      </Button>

      {result && (
        <div
          className={`flex items-start gap-2 rounded-control px-3 py-2 text-small border ${
            result.success
              ? 'border-edge text-ok'
              : 'border-danger text-danger'
          }`}
        >
          {result.success ? (
            <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          ) : (
            <X className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          )}
          <span className="truncate" title={result.message}>
            {result.message.length > 120
              ? result.message.slice(0, 120) + '...'
              : result.message}
          </span>
        </div>
      )}
    </div>
  )
}
