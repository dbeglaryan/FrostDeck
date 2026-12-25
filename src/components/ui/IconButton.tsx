import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

type IconButtonSize = 'sm' | 'md' | 'lg'

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  size?: IconButtonSize
  tooltip?: string
}

const sizeStyles: Record<IconButtonSize, string> = {
  sm: 'fr-button-small [&>svg]:size-[15px]',
  md: '[&>svg]:size-[18px]',
  lg: 'h-large w-large [&>svg]:size-[18px]',
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ size = 'md', tooltip, className, children, ...props }, ref) => (
    <button
      ref={ref}
      type="button"
      title={tooltip}
      aria-label={tooltip}
      className={cn('fr-button fr-button-quiet fr-button-icon select-none', sizeStyles[size], className)}
      {...props}
    >
      {children}
    </button>
  )
)

IconButton.displayName = 'IconButton'
