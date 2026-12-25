import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type TextareaHTMLAttributes,
} from 'react'
import { cn } from '@/lib/utils'
import {
  ExpressionAutocompleteMenu,
  useExpressionAutocomplete,
} from './ExpressionAutocomplete'
import { VariablePickerButton } from './VariablePicker'
import { dragHasExpression, readDroppedExpression, insertExpressionAtCursor } from './insert-expression'

export interface ExpressionTextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  autoResize?: boolean
  error?: string
  label?: string
  onValueChange?: (value: string) => void
  wrapperClassName?: string
  /** Show an inline braces-icon button that opens the Variable Picker.
      Default: true. Set to false for literal-only fields. */
  showVariablePicker?: boolean
}

export const ExpressionTextarea = forwardRef<
  HTMLTextAreaElement,
  ExpressionTextareaProps
>(
  (
    {
      autoResize = true,
      className,
      error,
      id: idProp,
      label,
      onChange,
      onKeyDown,
      onValueChange,
      wrapperClassName,
      showVariablePicker = true,
      ...props
    },
    forwardedRef
  ) => {
    const autoId = useId()
    const id = idProp ?? autoId
    const fieldRef = useRef<HTMLTextAreaElement | null>(null)
    const [dragActive, setDragActive] = useState(false)

    const setRef = useCallback(
      (node: HTMLTextAreaElement | null) => {
        fieldRef.current = node

        if (typeof forwardedRef === 'function') {
          forwardedRef(node)
        } else if (forwardedRef) {
          forwardedRef.current = node
        }
      },
      [forwardedRef]
    )

    const resize = useCallback(() => {
      const field = fieldRef.current
      if (!field || !autoResize) return

      field.style.height = 'auto'
      field.style.height = `${field.scrollHeight}px`
    }, [autoResize])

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

    useEffect(() => {
      resize()
    }, [props.defaultValue, props.value, resize])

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
          {showVariablePicker && (
            <div className="absolute right-1.5 top-1.5 z-10">
              <VariablePickerButton fieldRef={fieldRef} variant="inline" />
            </div>
          )}
          <textarea
            ref={setRef}
            id={id}
            className={cn(
              'min-h-[80px] w-full min-w-0 resize-none rounded-control border px-3 py-2 transition-colors duration-120',
              'bg-clear',
              'text-body text-text',
              'placeholder:text-text-3',
              error
                ? 'border-danger'
                : 'border-control focus:border-accent',
              dragActive && 'ring-2 ring-control',
              'disabled:cursor-not-allowed disabled:opacity-50',
              className
            )}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            aria-describedby={error ? `${id}-error` : undefined}
            aria-invalid={!!error}
            onChange={(event) => {
              handleChange(event)
              resize()
            }}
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

ExpressionTextarea.displayName = 'ExpressionTextarea'
