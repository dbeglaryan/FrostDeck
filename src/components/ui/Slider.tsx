import { forwardRef, type ComponentPropsWithoutRef } from 'react'
import * as SliderPrimitive from '@radix-ui/react-slider'
import { cn } from '@/lib/utils'

export interface SliderProps
  extends ComponentPropsWithoutRef<typeof SliderPrimitive.Root> {
  label?: string
  showValue?: boolean
  unit?: string
}

export const Slider = forwardRef<HTMLSpanElement, SliderProps>(
  ({ className, label, showValue = false, unit = '', ...props }, ref) => {
    const displayValue = props.value?.[0] ?? props.defaultValue?.[0] ?? 0

    return (
      <div className="flex w-full flex-col gap-2">
        {(label || showValue) && (
          <div className="flex items-center justify-between">
            {label && (
              <span className="text-note font-medium text-text-2">
                {label}
              </span>
            )}
            {showValue && (
              <span className="tabular-nums text-note font-medium text-text-3">
                {displayValue}
                {unit}
              </span>
            )}
          </div>
        )}
        <SliderPrimitive.Root
          ref={ref}
          className={cn(
            'relative flex w-full touch-none select-none items-center',
            className
          )}
          {...props}
        >
          <SliderPrimitive.Track
            className={cn(
              'relative h-1.5 w-full grow overflow-hidden',
              'rounded-full',
              'bg-rest'
            )}
          >
            <SliderPrimitive.Range className="absolute h-full bg-accent" />
          </SliderPrimitive.Track>
          {(props.defaultValue ?? props.value ?? [0]).map((_, i) => (
            <SliderPrimitive.Thumb
              key={i}
              className="block size-[18px] rounded-full border border-control bg-text disabled:opacity-50"
            />
          ))}
        </SliderPrimitive.Root>
      </div>
    )
  }
)

Slider.displayName = 'Slider'
