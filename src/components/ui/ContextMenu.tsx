import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import * as ContextMenuPrimitive from '@radix-ui/react-context-menu'
import { cn } from '@/lib/utils'
import { Kbd } from './Kbd'

export const ContextMenu = ContextMenuPrimitive.Root

export const ContextMenuTrigger = ContextMenuPrimitive.Trigger

export const ContextMenuGroup = ContextMenuPrimitive.Group

export const ContextMenuSub = ContextMenuPrimitive.Sub

export const ContextMenuRadioGroup = ContextMenuPrimitive.RadioGroup

export interface ContextMenuContentProps
  extends ComponentPropsWithoutRef<typeof ContextMenuPrimitive.Content> {}

export const ContextMenuContent = forwardRef<HTMLDivElement, ContextMenuContentProps>(
  ({ className, ...props }, ref) => (
    <ContextMenuPrimitive.Portal>
      <ContextMenuPrimitive.Content
        ref={ref}
        className={cn('fr-menu z-[var(--fr-layer-dialog)]', className)}
        {...props}
      />
    </ContextMenuPrimitive.Portal>
  )
)

ContextMenuContent.displayName = 'ContextMenuContent'

export interface ContextMenuItemProps
  extends ComponentPropsWithoutRef<typeof ContextMenuPrimitive.Item> {
  icon?: ReactNode
  shortcut?: string[]
}

export const ContextMenuItem = forwardRef<HTMLDivElement, ContextMenuItemProps>(
  ({ className, icon, shortcut, children, ...props }, ref) => (
    <ContextMenuPrimitive.Item
      ref={ref}
      className={cn('fr-menu-item select-none', className)}
      {...props}
    >
      {icon && (
        <span className="flex h-4 w-4 shrink-0 items-center justify-center text-text-2 [&>svg]:size-[15px]">
          {icon}
        </span>
      )}
      <span className="flex-1">{children}</span>
      {shortcut && <Kbd keys={shortcut} className="ml-auto" />}
    </ContextMenuPrimitive.Item>
  )
)

ContextMenuItem.displayName = 'ContextMenuItem'

export interface ContextMenuCheckboxItemProps
  extends ComponentPropsWithoutRef<typeof ContextMenuPrimitive.CheckboxItem> {}

export const ContextMenuCheckboxItem = forwardRef<
  HTMLDivElement,
  ContextMenuCheckboxItemProps
>(({ className, children, checked, ...props }, ref) => (
  <ContextMenuPrimitive.CheckboxItem
    ref={ref}
    checked={checked}
    className={cn('fr-menu-item relative select-none pl-8', className)}
    {...props}
  >
    <span className="absolute left-2 flex h-4 w-4 items-center justify-center">
      <ContextMenuPrimitive.ItemIndicator>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
          <path
            d="M2.5 6L5 8.5L9.5 3.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </ContextMenuPrimitive.ItemIndicator>
    </span>
    {children}
  </ContextMenuPrimitive.CheckboxItem>
))

ContextMenuCheckboxItem.displayName = 'ContextMenuCheckboxItem'

export const ContextMenuSeparator = forwardRef<
  HTMLDivElement,
  ComponentPropsWithoutRef<typeof ContextMenuPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <ContextMenuPrimitive.Separator
    ref={ref}
    className={cn('fr-menu-line', className)}
    {...props}
  />
))

ContextMenuSeparator.displayName = 'ContextMenuSeparator'

export const ContextMenuSubTrigger = forwardRef<
  HTMLDivElement,
  ComponentPropsWithoutRef<typeof ContextMenuPrimitive.SubTrigger> & { icon?: ReactNode }
>(({ className, icon, children, ...props }, ref) => (
  <ContextMenuPrimitive.SubTrigger
    ref={ref}
    className={cn('fr-menu-item select-none', className)}
    {...props}
  >
    {icon && (
      <span className="flex h-4 w-4 shrink-0 items-center justify-center text-text-2 [&>svg]:size-[15px]">
        {icon}
      </span>
    )}
    <span className="flex-1">{children}</span>
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      className="ml-auto text-text-3"
    >
      <path
        d="M4.5 2.5L8 6L4.5 9.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  </ContextMenuPrimitive.SubTrigger>
))

ContextMenuSubTrigger.displayName = 'ContextMenuSubTrigger'

export const ContextMenuSubContent = forwardRef<
  HTMLDivElement,
  ComponentPropsWithoutRef<typeof ContextMenuPrimitive.SubContent>
>(({ className, ...props }, ref) => (
  <ContextMenuPrimitive.Portal>
    <ContextMenuPrimitive.SubContent
      ref={ref}
      className={cn('fr-menu z-[var(--fr-layer-dialog)]', className)}
      {...props}
    />
  </ContextMenuPrimitive.Portal>
))

ContextMenuSubContent.displayName = 'ContextMenuSubContent'

export const ContextMenuLabel = forwardRef<
  HTMLDivElement,
  ComponentPropsWithoutRef<typeof ContextMenuPrimitive.Label>
>(({ className, ...props }, ref) => (
  <ContextMenuPrimitive.Label
    ref={ref}
    className={cn('px-2.5 py-1.5 text-small text-text-3', className)}
    {...props}
  />
))

ContextMenuLabel.displayName = 'ContextMenuLabel'
