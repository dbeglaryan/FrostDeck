import { type HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

export interface KbdProps extends HTMLAttributes<HTMLElement> {
  keys?: string[]
}

export function Kbd({ keys, className, children, ...props }: KbdProps) {
  return (
    <kbd className={cn('fr-key select-none', className)} {...props}>
      {keys ? keys.join(' + ') : children}
    </kbd>
  )
}
