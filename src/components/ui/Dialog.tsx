import { forwardRef, useEffect, useState, type ComponentPropsWithoutRef, type HTMLAttributes } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

export const Dialog = DialogPrimitive.Root

export const DialogTrigger = DialogPrimitive.Trigger

export const DialogClose = DialogPrimitive.Close

export const DialogPortal = DialogPrimitive.Portal

/** Gives the focus back to the button that opened the dialog. Radix does that only for its own trigger. */
function ReturnFocus() {
  const [opener] = useState(() => document.activeElement)
  useEffect(() => () => {
    setTimeout(() => {
      if (document.activeElement === document.body && opener instanceof HTMLElement) opener.focus()
    })
  }, [opener])
  return null
}

export type DialogContentProps = ComponentPropsWithoutRef<typeof DialogPrimitive.Content>

export const DialogContent = forwardRef<HTMLDivElement, DialogContentProps>(
  ({ className, children, ...props }, ref) => (
    <DialogPortal>
      <DialogPrimitive.Overlay className="fr-scrim">
        <DialogPrimitive.Content
          ref={ref}
          aria-describedby={undefined}
          className={cn('fr-dialog fr-panel fr-panel-clear deck-dialog', className)}
          {...props}
        >
          <ReturnFocus />
          {children}
          <DialogPrimitive.Close
            className="fr-button fr-button-quiet fr-button-icon fr-button-small absolute right-3 top-3"
            aria-label="Close"
          >
            <X className="fr-icon" />
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Overlay>
    </DialogPortal>
  )
)

DialogContent.displayName = 'DialogContent'

export function DialogHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col gap-1.5 pb-4 pl-2.5 pr-8', className)} {...props} />
}

export const DialogTitle = forwardRef<HTMLHeadingElement, ComponentPropsWithoutRef<typeof DialogPrimitive.Title>>(
  ({ className, ...props }, ref) => (
    <DialogPrimitive.Title ref={ref} className={cn('text-large font-semibold text-text', className)} {...props} />
  )
)

DialogTitle.displayName = 'DialogTitle'

export const DialogDescription = forwardRef<
  HTMLParagraphElement,
  ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description ref={ref} className={cn('text-body text-text-2', className)} {...props} />
))

DialogDescription.displayName = 'DialogDescription'

export function DialogFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex items-center justify-end gap-2 pt-4', className)} {...props} />
}
