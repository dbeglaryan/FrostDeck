import * as React from 'react'
import * as ToastPrimitive from '@radix-ui/react-toast'
import { X, CheckCircle2, AlertCircle, AlertTriangle, Info } from 'lucide-react'
import { cn } from '@/lib/utils'

/* ------------------------------------------------------------------ */
/*  Toast context                                                      */
/* ------------------------------------------------------------------ */

interface ToastData {
  id: string
  title: string
  description?: string
  variant?: 'default' | 'success' | 'error' | 'warning' | 'info'
  duration?: number
}

interface ToastContextValue {
  toasts: ToastData[]
  addToast: (toast: Omit<ToastData, 'id'>) => void
  removeToast: (id: string) => void
}

const ToastContext = React.createContext<ToastContextValue | null>(null)

export function useToast() {
  const ctx = React.useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within ToastProvider')
  return ctx
}

let toastCount = 0

/* ------------------------------------------------------------------ */
/*  Provider                                                           */
/* ------------------------------------------------------------------ */

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastData[]>([])

  const addToast = React.useCallback((toast: Omit<ToastData, 'id'>) => {
    const id = `toast-${++toastCount}`
    setToasts((prev) => [...prev.slice(-2), { ...toast, id }])
  }, [])

  const removeToast = React.useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  return (
    <ToastContext.Provider value={{ toasts, addToast, removeToast }}>
      <ToastPrimitive.Provider swipeDirection="right">
        {children}
          {toasts.map((toast) => (
            <ToastItem key={toast.id} toast={toast} onClose={() => removeToast(toast.id)} />
          ))}
        <ToastPrimitive.Viewport className="fr-toasts bottom-10 grid-cols-[minmax(0,1fr)] outline-none" />
      </ToastPrimitive.Provider>
    </ToastContext.Provider>
  )
}

/* ------------------------------------------------------------------ */
/*  Toast item                                                         */
/* ------------------------------------------------------------------ */

const variantConfig = {
  default: { icon: Info, iconClass: 'text-text-3' },
  success: { icon: CheckCircle2, iconClass: 'text-ok' },
  error: { icon: AlertCircle, iconClass: 'text-danger' },
  warning: { icon: AlertTriangle, iconClass: 'text-warn' },
  info: { icon: Info, iconClass: 'text-text-2' },
}

function ToastItem({ toast, onClose }: { toast: ToastData; onClose: () => void }) {
  const variant = toast.variant ?? 'default'
  const config = variantConfig[variant]
  const Icon = config.icon
  const duration = toast.duration ?? 10000

  return (
    <ToastPrimitive.Root
      asChild
      forceMount
      duration={duration}
      onOpenChange={(open) => { if (!open) onClose() }}
    >
      <li className="fr-toast items-start py-3">
          <Icon className={cn('fr-icon mt-px', config.iconClass)} />
          <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            <ToastPrimitive.Title className="text-note font-medium text-text">
              {toast.title}
            </ToastPrimitive.Title>
            {toast.description && (
              <ToastPrimitive.Description className="text-note text-text-2 mt-0.5">
                {toast.description}
              </ToastPrimitive.Description>
            )}
          </div>
          <ToastPrimitive.Close
          className="fr-button fr-button-quiet fr-button-icon fr-button-small -my-1"
          aria-label="Close"
          onClick={onClose}
        >
          <X className="fr-icon" />
        </ToastPrimitive.Close>
      </li>
    </ToastPrimitive.Root>
  )
}
