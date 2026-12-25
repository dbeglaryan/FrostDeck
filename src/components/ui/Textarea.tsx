import {
  forwardRef,
  type TextareaHTMLAttributes,
  useId,
  useEffect,
  useRef,
  useCallback,
} from 'react'
import { cn } from '@/lib/utils'

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string
  error?: string
  autoResize?: boolean
  wrapperClassName?: string
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    { label, error, autoResize = true, className, wrapperClassName, id: idProp, onChange, ...props },
    forwardedRef
  ) => {
    const autoId = useId()
    const id = idProp ?? autoId
    const internalRef = useRef<HTMLTextAreaElement | null>(null)

    const setRef = useCallback(
      (node: HTMLTextAreaElement | null) => {
        internalRef.current = node
        if (typeof forwardedRef === 'function') {
          forwardedRef(node)
        } else if (forwardedRef) {
          forwardedRef.current = node
        }
      },
      [forwardedRef]
    )

    const resize = useCallback(() => {
      const el = internalRef.current
      if (!el || !autoResize) return
      el.style.height = 'auto'
      el.style.height = `${el.scrollHeight}px`
    }, [autoResize])

    useEffect(() => {
      resize()
    }, [resize, props.value, props.defaultValue])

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
        <textarea
          ref={setRef}
          id={id}
          onChange={(e) => {
            onChange?.(e)
            resize()
          }}
          className={cn('fr-field resize-none text-body', className)}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          {...props}
        />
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

Textarea.displayName = 'Textarea'
