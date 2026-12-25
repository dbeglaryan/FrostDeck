// ---------------------------------------------------------------------------
// FrostDeck  -  Keyboard Shortcuts Overlay
// ---------------------------------------------------------------------------

import { useEffect, useCallback } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/Dialog'
import { Kbd } from '@/components/ui/Kbd'
import { useUIStore } from '@/stores/uiStore'

const MODAL_ID = 'keyboard-shortcuts'

const isMac = navigator.platform.toUpperCase().includes('MAC')
const mod = isMac ? '\u2318' : 'Ctrl'

const shortcuts = [
  { keys: [mod, 'K'], description: 'Command palette' },
  { keys: [mod, '/'], description: 'Keyboard shortcuts' },
  { keys: [mod, 'Click'], description: 'Select more than one tile' },
  { keys: [mod, 'A'], description: 'Select all tiles on the page' },
  { keys: [mod, 'D'], description: 'Duplicate selected tiles' },
  { keys: ['Delete'], description: 'Delete selected tiles' },
  { keys: ['Escape'], description: 'Close a window, or select nothing' },
] as const

export function KeyboardShortcuts() {
  const activeModal = useUIStore((s) => s.activeModal)
  const openModal = useUIStore((s) => s.openModal)
  const closeModal = useUIStore((s) => s.closeModal)

  const isOpen = activeModal === MODAL_ID

  const toggle = useCallback(() => {
    if (isOpen) {
      closeModal()
    } else {
      openModal(MODAL_ID)
    }
  }, [isOpen, openModal, closeModal])

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const modKey = isMac ? e.metaKey : e.ctrlKey
      if (modKey && e.key === '/') {
        e.preventDefault()
        toggle()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [toggle])

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeModal()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
        </DialogHeader>
        <ul className="fr-list">
          {shortcuts.map(({ keys, description }) => (
            <li key={description} className="fr-row">
              <span className="flex-1">{description}</span>
              <span className="flex items-center gap-1">
                {keys.map((key) => (
                  <Kbd key={key}>{key}</Kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
