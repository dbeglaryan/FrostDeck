// ---------------------------------------------------------------------------
// FrostDeck  -  Recorder Event Types (shared between main & renderer)
// ---------------------------------------------------------------------------

export type RecorderEventType =
  | 'click'
  | 'double-click'
  | 'right-click'
  | 'mouse-move'
  | 'scroll'
  | 'type-text'
  | 'key-press'
  | 'run-macro'

/**
 * Identifies a window by process name and/or title fragment.
 * Client coords are relative to the client area of that window.
 */
export interface WindowAnchor {
  title: string
  processName: string
  clientX: number
  clientY: number
}

/**
 * A captured screenshot region used for image-anchored clicks.
 * - `base64` is the PNG data (prefixed `data:image/png;base64,...` or raw).
 * - `offsetX/Y` is the click's offset within the captured template.
 * - `matchThreshold` is 0..1, below which playback falls back to absolute coords.
 */
export interface ImageAnchor {
  base64: string
  width: number
  height: number
  offsetX: number
  offsetY: number
  matchThreshold: number
}

export interface RecorderEventData {
  x?: number
  y?: number
  button?: 'left' | 'right' | 'middle'
  clicks?: number
  key?: string
  text?: string
  direction?: 'up' | 'down' | 'left' | 'right'
  amount?: number
  duration?: number
  /** Only for run-macro events — the macro ID to invoke recursively */
  macroId?: string
}

export interface RecorderEvent {
  type: RecorderEventType
  timestamp: number
  data: RecorderEventData
  /** Optional window-relative coordinates — used at playback to survive window moves */
  windowAnchor?: WindowAnchor
  /** Optional screen-region template — clicks land wherever the template matches */
  imageAnchor?: ImageAnchor
  /** Notes for the user when editing in the timeline */
  label?: string
}
