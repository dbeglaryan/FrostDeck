import { type HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

type BadgeVariant = 'default' | 'success' | 'warning' | 'error' | 'info'

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant
}

const variantStyles: Record<BadgeVariant, string> = {
  default: 'text-text-2 border-edge',
  success: 'text-ok border-edge',
  warning: 'text-warn border-edge',
  error: 'text-danger border-danger',
  info: 'text-text-2 border-edge',
}

export function Badge({ variant = 'default', className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex h-5 select-none items-center gap-1 whitespace-nowrap rounded-check border px-1.5 text-small font-normal',
        variantStyles[variant],
        className
      )}
      {...props}
    />
  )
}
