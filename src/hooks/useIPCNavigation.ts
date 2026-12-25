// ---------------------------------------------------------------------------
// FrostDeck  -  IPC Navigation Hook
// ---------------------------------------------------------------------------
// Listens for 'navigate' events from the main process (e.g. system tray menu)
// and uses react-router to navigate to the requested route.

import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'

export function useIPCNavigation(): void {
  const navigate = useNavigate()

  useEffect(() => {
    const cleanup = window.api.app.onNavigate((route: string) => {
      navigate(route)
    })
    return cleanup
  }, [navigate])
}
