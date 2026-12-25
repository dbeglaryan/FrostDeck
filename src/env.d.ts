/// <reference types="vite/client" />

import type { FrostDeckAPI } from './types/preload-api'

declare global {
  interface Window {
    electron: typeof import('@electron-toolkit/preload').electronAPI
    api: FrostDeckAPI
  }
}

export {}
