import { describe, expect, it } from 'vitest'
import { EXPRESSION_DND_MIME, dragHasExpression, readDroppedExpression } from './insert-expression'

// Minimal DataTransfer stub — enough for the pure read/detect helpers.
function dt(entries: Record<string, string>) {
  return {
    types: Object.keys(entries),
    getData: (type: string) => entries[type] ?? '',
    setData: () => {},
    dropEffect: 'none',
    effectAllowed: 'all',
  }
}
const evt = (entries: Record<string, string>) => ({ dataTransfer: dt(entries) }) as unknown as React.DragEvent

describe('expression drag helpers', () => {
  it('reads a FrostDeck expression from the custom mime', () => {
    expect(readDroppedExpression(evt({ [EXPRESSION_DND_MIME]: '{{http.json.items}}' }))).toBe('{{http.json.items}}')
  })

  it('falls back to expression-shaped text/plain', () => {
    expect(readDroppedExpression(evt({ 'text/plain': '{{trigger.body.id}}' }))).toBe('{{trigger.body.id}}')
  })

  it('ignores plain text that is not an expression', () => {
    expect(readDroppedExpression(evt({ 'text/plain': 'just some text' }))).toBeNull()
  })

  it('detects a draggable expression by its types', () => {
    expect(dragHasExpression(evt({ [EXPRESSION_DND_MIME]: 'x' }))).toBe(true)
    expect(dragHasExpression(evt({ 'text/plain': 'x' }))).toBe(true)
    expect(dragHasExpression(evt({ 'application/other': 'x' }))).toBe(false)
  })
})
