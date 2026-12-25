import { forwardRef, type InputHTMLAttributes, type ReactNode, useId } from 'react'
import { cn } from '@/lib/utils'

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'> {
  label?: string
  error?: string
  prefix?: ReactNode
  suffix?: ReactNode
  wrapperClassName?: string
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, prefix, suffix, className, wrapperClassName, id: idProp, ...props }, ref) => {
    const autoId = useId()
    const id = idProp ?? autoId

    return (
      <div className={cn('flex flex-col gap-1.5', wrapperClassName)}>
        {label && (
          <label
            htmlFor={id}
            className="text-note font-medium text-text-2"
          >
            {label}
          </label>
        )}
        <div className="fr-field">
          {prefix && (
            <span className="flex shrink-0 items-center text-text-3">
              {prefix}
            </span>
          )}
          <input
            ref={ref}
            id={id}
            className={cn('text-body', className)}
            aria-invalid={!!error}
            aria-describedby={error ? `${id}-error` : undefined}
            {...props}
          />
          {suffix && (
            <span className="flex shrink-0 items-center text-text-3">
              {suffix}
            </span>
          )}
        </div>
        {error && (
          <p
            id={`${id}-error`}
            className="text-note text-danger"
            role="alert"
          >
            {error}
          </p>
        )}
      </div>
    )
  }
)

Input.displayName = 'Input'
