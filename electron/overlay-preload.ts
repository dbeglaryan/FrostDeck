// ---------------------------------------------------------------------------
// FrostDeck  -  Recorder Overlay Preload
// ---------------------------------------------------------------------------
// Exposes a tiny, tightly-scoped API to the recording-overlay HTML so it can
// stop / pause / resume via proper IPC — replaces the `document.title` hack.
// ---------------------------------------------------------------------------

import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('overlayAPI', {
  stop: () => ipcRenderer.send('recorder:overlay-command', 'stop'),
  pause: () => ipcRenderer.send('recorder:overlay-command', 'pause'),
  resume: () => ipcRenderer.send('recorder:overlay-command', 'resume'),
  getElapsed: () => ipcRenderer.invoke('recorder:get-elapsed'),
})
