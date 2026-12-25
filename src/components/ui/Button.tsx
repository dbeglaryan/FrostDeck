import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-final'
type ButtonSize = 'sm' | 'md' | 'lg' | 'icon' | 'icon-sm'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** primary: the one main button of a page or dialog. danger: a risky step.
   *  danger-final: the last step of a risky action, only inside a dialog. */
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
}

const variantStyles: Record<ButtonVariant, string> = {
  primary: 'fr-button-main',
  secondary: '',
  ghost: 'fr-button-quiet',
  danger: 'fr-button-risk',
  'danger-final': 'fr-button-risk-final',
}

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'fr-button-small',
  md: '',
  lg: 'fr-button-large',
  icon: 'fr-button-icon',
  'icon-sm': 'fr-button-icon fr-button-small',
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'primary', size = 'md', loading = false, disabled, className, children, ...props }, ref) => (
    <button
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn('fr-button select-none', variantStyles[variant], sizeStyles[size], className)}
      {...props}
    >
      {children}
    </button>
  )
)

Button.displayName = 'Button'
