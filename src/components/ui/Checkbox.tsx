import { forwardRef, type ComponentPropsWithoutRef, useId } from 'react'
import * as CheckboxPrimitive from '@radix-ui/react-checkbox'
import { cn } from '@/lib/utils'

export interface CheckboxProps extends ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root> {
  label?: string
}

export const Checkbox = forwardRef<HTMLButtonElement, CheckboxProps>(
  ({ className, label, id: idProp, ...props }, ref) => {
    const autoId = useId()
    const id = idProp ?? autoId

    return (
      <div className="flex items-center gap-2.5">
        <CheckboxPrimitive.Root ref={ref} id={id} className={cn('fr-check', className)} {...props} />
        {label && (
          <label htmlFor={id} className="select-none text-note text-text-2">
            {label}
          </label>
        )}
      </div>
    )
  }
)

Checkbox.displayName = 'Checkbox'
