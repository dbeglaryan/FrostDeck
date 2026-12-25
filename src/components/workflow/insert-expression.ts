// ---------------------------------------------------------------------------
// FrostDeck  -  Expression drag-and-drop / insert helpers
// ---------------------------------------------------------------------------
// Powers the n8n-style flow: drag a field from a node's tested output (in the
// inspector) and drop it into a downstream node's input, inserting an
// `{{node.path}}` expression at the cursor. Shared by the draggable output tree
// and every expression-aware input.
// ---------------------------------------------------------------------------

import type { DragEvent as ReactDragEvent } from 'react'

/** Custom drag type carrying a ready-to-insert expression string. */
export const EXPRESSION_DND_MIME = 'application/x-frostdeck-expression'

type FieldElement = HTMLInputElement | HTMLTextAreaElement

/**
 * Set a controlled field's value through the native setter so React's onChange
 * fires (React tracks the value; assigning `.value` directly is ignored).
 */
function setNativeValue(field: FieldElement, value: string): void {
  const proto =
    field instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
  if (setter) setter.call(field, value)
  else field.value = value
  field.dispatchEvent(new Event('input', { bubbles: true }))
}

/**
 * Insert `text` at the field's caret (replacing any selection), then place the
 * caret just after the inserted text and focus the field.
 */
export function insertExpressionAtCursor(field: FieldElement, text: string): void {
  const start = field.selectionStart ?? field.value.length
  const end = field.selectionEnd ?? start
  const next = field.value.slice(0, start) + text + field.value.slice(end)
  setNativeValue(field, next)
  const caret = start + text.length
  requestAnimationFrame(() => {
    try {
      field.setSelectionRange(caret, caret)
    } catch {
      /* number inputs etc. don't support selection ranges */
    }
    field.focus()
  })
}

/** Put an expression on a drag event so an input can receive it. */
export function setDraggedExpression(e: ReactDragEvent, expression: string): void {
  e.dataTransfer.setData(EXPRESSION_DND_MIME, expression)
  e.dataTransfer.setData('text/plain', expression)
  e.dataTransfer.effectAllowed = 'copy'
}

/** True when a drag event carries a FrostDeck expression (or expression-shaped text). */
export function dragHasExpression(e: ReactDragEvent): boolean {
  const types = e.dataTransfer?.types
  return !!types && (types.includes(EXPRESSION_DND_MIME) || types.includes('text/plain'))
}

/** Read the dragged expression from a drop event, if any. */
export function readDroppedExpression(e: ReactDragEvent): string | null {
  const dt = e.dataTransfer
  if (!dt) return null
  const expr = dt.getData(EXPRESSION_DND_MIME)
  if (expr) return expr
  const text = dt.getData('text/plain')?.trim()
  return text && /^\{\{[\s\S]*\}\}$/.test(text) ? text : null
}
