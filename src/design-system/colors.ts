// ---------------------------------------------------------------------------
// FrostDeck  -  Colours for inline styles
// ---------------------------------------------------------------------------
//
// Kinds of steps are told apart by their icon and name. They all share one
// quiet colour, because the accent is kept for the main button, links and
// what is running or done.
// ---------------------------------------------------------------------------

export interface CategoryColor {
  /** CSS colour for inline styles */
  color: string
}

export type CategoryName =
  | 'trigger'
  | 'mouse'
  | 'keyboard'
  | 'timing'
  | 'flow-control'
  | 'system'
  | 'data'
  | 'network'
  | 'file'
  | 'output'
  | 'annotation'
  | 'integrations'

const labels: Record<CategoryName, string> = {
  trigger: 'Start',
  mouse: 'Mouse',
  keyboard: 'Keyboard',
  timing: 'Timing',
  'flow-control': 'Decide',
  system: 'System',
  data: 'Data',
  network: 'Network',
  file: 'Files',
  output: 'Output',
  annotation: 'Note',
  integrations: 'Services',
}

export function getCategoryLabel(category: string): string {
  return labels[category as CategoryName] ?? category
}

const quiet: CategoryColor = { color: 'var(--fr-text-2)' }

export function getCategoryColor(_category: string): CategoryColor {
  return quiet
}

/** The kinds in the order the palette shows them. Notes are added separately. */
export const categoryNames: CategoryName[] = [
  'trigger',
  'mouse',
  'keyboard',
  'timing',
  'flow-control',
  'system',
  'data',
  'network',
  'file',
  'output',
  'integrations',
]

/** The same colour, but see-through. For backgrounds and lines in inline styles. */
export function tint(color: string, amount: number): string {
  return `color-mix(in srgb, ${color} ${Math.round(amount * 100)}%, transparent)`
}
