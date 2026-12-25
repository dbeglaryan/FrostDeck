// ---------------------------------------------------------------------------
// EmptyState: one icon, what will be here, and how to start.
// ---------------------------------------------------------------------------
//
// Drop this in any page where you currently have an inline empty layout.
// ---------------------------------------------------------------------------

import type { ReactNode } from 'react'
import { type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui'
import { Kbd } from '@/components/ui/Kbd'

export interface EmptyStateProps {
  /** Lucide icon above the title. */
  icon: LucideIcon
  /** Main title — short, declarative. e.g. "No tiles yet". */
  title: string
  /** One-line description — what the user can DO from here. */
  description: string
  /** Optional technical hint shown below the description in mono.
   *  Use for keyboard shortcut name, file path, or command name. */
  hint?: string
  /** Primary CTA — provide either {label, onClick} or full element. */
  cta?: { label: string; onClick: () => void; icon?: LucideIcon } | ReactNode
  /** Keyboard shortcut shown next to the CTA, e.g. ['Ctrl', 'N']. */
  shortcut?: string[]
  /** Compact vertical padding when shown inside a tight container. */
  compact?: boolean
  className?: string
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  hint,
  cta,
  shortcut,
  compact = false,
  className,
}: EmptyStateProps): React.ReactElement {
  const ctaIsElement = cta != null && (typeof cta !== 'object' || !('label' in cta))
  const ctaConfig = !ctaIsElement && cta && typeof cta === 'object' && 'label' in cta ? cta : null

  return (
    <div
      className={cn(
        'mx-auto flex max-w-md flex-col items-center justify-center text-center',
        compact ? 'px-6 py-10' : 'px-8 py-16',
        className,
      )}
    >
      <Icon className="fr-icon mb-3 text-text-2" aria-hidden />

      {/* Title */}
      <h2 className="text-title font-semibold text-text">
        {title}
      </h2>

      {/* Description */}
      <p className="mt-1.5 max-w-sm text-note text-text-2">
        {description}
      </p>

      {/* Mono technical hint */}
      {hint && (
        <p className="mt-3 font-mono text-small text-text-3">
          {hint}
        </p>
      )}

      {/* CTA + optional keyboard shortcut */}
      {(ctaConfig || ctaIsElement) && (
        <div className="mt-6 flex items-center gap-3">
          {ctaConfig && (
            <Button
              variant="primary"
              size="md"
              onClick={ctaConfig.onClick}
            >
              {ctaConfig.icon ? <ctaConfig.icon className="w-4 h-4" /> : null}
              {ctaConfig.label}
            </Button>
          )}
          {ctaIsElement && (cta as ReactNode)}
          {shortcut && shortcut.length > 0 && (
            <span className="flex items-center gap-1.5 text-small text-text-3">
              <span>or press</span>
              <Kbd keys={shortcut} />
            </span>
          )}
        </div>
      )}
    </div>
  )
}
