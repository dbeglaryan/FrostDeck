import {
  forwardRef,
  useCallback,
  useId,
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react'
import { cn } from '@/lib/utils'
import {
  ExpressionAutocompleteMenu,
  useExpressionAutocomplete,
} from './ExpressionAutocomplete'
import { VariablePickerButton } from './VariablePicker'
import { dragHasExpression, readDroppedExpression, insertExpressionAtCursor } from './insert-expression'

export interface ExpressionInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'> {
  error?: string
  label?: string
  onValueChange?: (value: string) => void
  prefix?: ReactNode
  suffix?: ReactNode
  wrapperClassName?: string
  /** Show an inline braces-icon button that opens the Variable Picker.
      Set to false for fields where variables shouldn't be inserted
      (e.g. numeric-only, file paths that must be literal). Default: true. */
  showVariablePicker?: boolean
}

export const ExpressionInput = forwardRef<HTMLInputElement, ExpressionInputProps>(
  (
    {
      className,
      error,
      id: idProp,
      label,
      onChange,
      onKeyDown,
      onValueChange,
      prefix,
      suffix,
      wrapperClassName,
      showVariablePicker = true,
      ...props
    },
    forwardedRef
  ) => {
    const autoId = useId()
    const id = idProp ?? autoId
    const fieldRef = useRef<HTMLInputElement | null>(null)
    const [dragActive, setDragActive] = useState(false)

    const setRef = useCallback(
      (node: HTMLInputElement | null) => {
        fieldRef.current = node

        if (typeof forwardedRef === 'function') {
          forwardedRef(node)
        } else if (forwardedRef) {
          forwardedRef.current = node
        }
      },
      [forwardedRef]
    )

    const {
      activeIndex,
      dropdownRef,
      filterText,
      filteredSuggestions,
      handleChange,
      handleKeyDown,
      insertSuggestion,
      setActiveIndex,
      showDropdown,
    } = useExpressionAutocomplete({
      fieldRef,
      onChange,
      onKeyDown,
      onValueChange,
    })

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

        <div className="relative">
          <div
            className={cn(
              'flex h-9 items-center gap-2 rounded-control border px-3 transition-colors duration-120',
              'bg-clear',
              error
                ? 'border-danger'
                : 'border-control focus-within:border-accent',
              dragActive && 'ring-2 ring-control'
            )}
          >
            {prefix && (
              <span className="flex shrink-0 items-center text-text-3">
                {prefix}
              </span>
            )}

            <input
              ref={setRef}
              id={id}
              className={cn(
                'min-w-0 flex-1 bg-transparent outline-none',
                'text-body text-text',
                'placeholder:text-text-3',
                'disabled:cursor-not-allowed disabled:opacity-50',
                className
              )}
              autoCapitalize="off"
              autoComplete="off"
              autoCorrect="off"
              aria-describedby={error ? `${id}-error` : undefined}
              aria-invalid={!!error}
              onChange={handleChange}
              onKeyDown={handleKeyDown}
              onDragOver={(e) => {
                if (dragHasExpression(e)) {
                  e.preventDefault()
                  e.dataTransfer.dropEffect = 'copy'
                  if (!dragActive) setDragActive(true)
                }
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                setDragActive(false)
                const expr = readDroppedExpression(e)
                if (expr) {
                  e.preventDefault()
                  insertExpressionAtCursor(e.currentTarget, expr)
                }
              }}
              {...props}
            />

            {suffix && (
              <span className="flex shrink-0 items-center text-text-3">
                {suffix}
              </span>
            )}

            {showVariablePicker && (
              <VariablePickerButton fieldRef={fieldRef} variant="inline" />
            )}
          </div>

          <ExpressionAutocompleteMenu
            activeIndex={activeIndex}
            dropdownRef={dropdownRef}
            filterText={filterText}
            onSelect={insertSuggestion}
            setActiveIndex={setActiveIndex}
            showDropdown={showDropdown}
            suggestions={filteredSuggestions}
          />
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

ExpressionInput.displayName = 'ExpressionInput'
