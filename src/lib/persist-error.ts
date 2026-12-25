import { useUIStore } from '@/stores/uiStore'

/**
 * Fire-and-forget a persistence promise. On failure, shows an error toast
 * instead of silently swallowing the error.
 */
export function persistOrNotify(promise: Promise<unknown>, context: string): void {
  promise.catch((err: unknown) => {
    console.error(`[FrostDeck] ${context}:`, err)
    useUIStore.getState().addToast({
      title: 'Save failed',
      description: context,
      variant: 'error',
      duration: 5000,
    })
  })
}
