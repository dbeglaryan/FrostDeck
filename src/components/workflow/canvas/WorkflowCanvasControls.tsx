import { Minus, Plus, StickyNote } from 'lucide-react'

interface WorkflowCanvasControlsProps {
  zoomLevel: number
  onZoomIn: () => void
  onZoomOut: () => void
  onZoomReset: () => void
  onAddStickyNote: () => void
}

export function WorkflowCanvasControls({
  zoomLevel,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  onAddStickyNote,
}: WorkflowCanvasControlsProps) {
  return (
    <div className="absolute bottom-[15px] left-14 z-[5] flex items-center gap-1 rounded-control border border-edge bg-over p-0.5">
      <button
        onClick={onZoomOut}
        className="fr-button fr-button-quiet fr-button-icon fr-button-small"
        aria-label="Zoom out"
        title="Zoom out"
      >
        <Minus className="fr-icon fr-icon-small" />
      </button>
      <button
        onClick={onZoomReset}
        className="fr-button fr-button-quiet fr-button-small min-w-[3.5rem] px-1 tabular-nums"
        title="Back to 100%"
      >
        {Math.round(zoomLevel * 100)}%
      </button>
      <button
        onClick={onZoomIn}
        className="fr-button fr-button-quiet fr-button-icon fr-button-small"
        aria-label="Zoom in"
        title="Zoom in"
      >
        <Plus className="fr-icon fr-icon-small" />
      </button>
      <span className="h-4 w-px bg-line" />
      <button onClick={onAddStickyNote} className="fr-button fr-button-quiet fr-button-small">
        <StickyNote className="fr-icon fr-icon-small" />
        Add a note
      </button>
    </div>
  )
}
