import { forwardRef, type ComponentPropsWithoutRef, useId } from 'react'
import * as SwitchPrimitive from '@radix-ui/react-switch'
import { cn } from '@/lib/utils'

export interface SwitchProps extends ComponentPropsWithoutRef<typeof SwitchPrimitive.Root> {
  label?: string
}

export const Switch = forwardRef<HTMLButtonElement, SwitchProps>(
  ({ className, label, id: idProp, ...props }, ref) => {
    const autoId = useId()
    const id = idProp ?? autoId

    return (
      <div className="flex items-center gap-2.5">
        <SwitchPrimitive.Root ref={ref} id={id} className={cn('fr-switch', className)} {...props}>
          <SwitchPrimitive.Thumb />
        </SwitchPrimitive.Root>
        {label && (
          <label htmlFor={id} className="select-none text-note text-text-2">
            {label}
          </label>
        )}
      </div>
    )
  }
)

Switch.displayName = 'Switch'
