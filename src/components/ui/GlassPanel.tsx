import { forwardRef, type HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

type GlassPanelVariant = 'default' | 'modal' | 'popover' | 'tile' | 'panel'

export interface GlassPanelProps extends HTMLAttributes<HTMLDivElement> {
  variant?: GlassPanelVariant
}

/* Frost holds what you read. Clear glass is for the thing you are working on. */
const variantStyles: Record<GlassPanelVariant, string> = {
  default: 'fr-panel',
  modal: 'fr-panel fr-panel-clear shadow-over',
  popover: 'relative rounded-control border border-edge bg-over shadow-over',
  tile: 'fr-panel',
  panel: 'fr-panel',
}

export const GlassPanel = forwardRef<HTMLDivElement, GlassPanelProps>(
  ({ variant = 'default', className, ...props }, ref) => (
    <div ref={ref} className={cn(variantStyles[variant], className)} {...props} />
  )
)

GlassPanel.displayName = 'GlassPanel'
