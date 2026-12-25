// ---------------------------------------------------------------------------
// FrostDeck  -  AdvancedOptions  (collapsible section with badge)
// ---------------------------------------------------------------------------

import { useState, type ReactNode } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ChevronRight } from 'lucide-react'
import { Badge, Input, Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui'

export interface AdvancedOptionsProps {
  label?: string
  defaultOpen?: boolean
  children?: ReactNode
  configuredCount?: number
  config?: Record<string, unknown>
  onChange?: (newConfig: Record<string, unknown>) => void
}

export function AdvancedOptions({
  label = 'Advanced Options',
  defaultOpen = false,
  children,
  configuredCount,
  config,
  onChange,
}: AdvancedOptionsProps) {
  const [open, setOpen] = useState(defaultOpen)

  const maxRetries = Number(config?.maxRetries ?? 0)
  const retryDelay = Number(config?.retryDelay ?? 1000)
  const retryBackoff = String(config?.retryBackoff ?? 'none')

  const retryConfiguredCount =
    config != null
      ? (maxRetries > 0 ? 1 : 0)
      : 0

  const totalConfiguredCount =
    (configuredCount ?? 0) + retryConfiguredCount

  return (
    <div className="rounded-control border border-edge">
      {/* Header / toggle */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-hover cursor-pointer rounded-control"
      >
        <motion.span
          animate={{ rotate: open ? 90 : 0 }}
          transition={{ duration: 0.15 }}
          className="flex items-center text-text-3"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </motion.span>

        <span className="text-note font-medium text-text-2">
          {label}
        </span>

        {!open && totalConfiguredCount > 0 && (
          <Badge variant="info" className="ml-auto">
            {totalConfiguredCount} configured
          </Badge>
        )}
      </button>

      {/* Collapsible body */}
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
            className="overflow-hidden"
          >
            <div className="px-3 pb-3 pt-1 flex flex-col gap-4 border-t border-line">
              {children}

              {/* Error & Retry section — shown when config + onChange are provided */}
              {config != null && onChange != null && (
                <>
                  {children && (
                    <div className="h-px bg-line" />
                  )}

                  {/* Section label */}
                  <p className="text-small font-semibold text-text-3">
                    Error &amp; Retry
                  </p>

                  {/* Max Retries */}
                  <Input
                    label="Max retries"
                    type="number"
                    min={0}
                    max={10}
                    value={String(maxRetries)}
                    onChange={(e) => {
                      const v = Math.min(10, Math.max(0, Number(e.target.value) || 0))
                      onChange({ ...config, maxRetries: v })
                    }}
                  />

                  {/* Retry Delay + Backoff — only when maxRetries > 0 */}
                  {maxRetries > 0 && (
                    <>
                      <Input
                        label="Retry delay (ms)"
                        type="number"
                        min={100}
                        max={30000}
                        step={100}
                        value={String(retryDelay)}
                        onChange={(e) => {
                          const v = Math.min(30000, Math.max(100, Number(e.target.value) || 1000))
                          onChange({ ...config, retryDelay: v })
                        }}
                      />

                      <div className="flex flex-col gap-1.5">
                        <label className="text-note font-medium text-text-2">
                          Backoff
                        </label>
                        <Select
                          value={retryBackoff}
                          onValueChange={(v) => onChange({ ...config, retryBackoff: v })}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">Fixed delay</SelectItem>
                            <SelectItem value="exponential">Exponential backoff</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
