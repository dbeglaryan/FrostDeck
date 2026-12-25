import { describe, expect, it } from 'vitest'
import { nodeDefinitions, getNodeDefinition } from './node-definitions'

describe('node-definitions registry', () => {
  const types = new Set(nodeDefinitions.map((d) => d.type))

  // Regression: the AI Workflow Builder filters out any node type that is not
  // in this registry ("hallucinated" types). loop-end executes in the runner
  // and is REQUIRED by the workflow-generation prompt to close every loop, but
  // it was missing from the palette — so every AI-generated loop got silently
  // stripped. These types must stay registered.
  const requiredFlowControl = [
    'if-else',
    'loop',
    'loop-end',
    'try-catch',
    'switch-case',
    'parallel',
    'merge',
  ]

  it.each(requiredFlowControl)('registers the flow-control node type "%s"', (type) => {
    expect(types.has(type)).toBe(true)
    expect(getNodeDefinition(type)).toBeDefined()
  })

  it('gives loop-end a default input and output handle so it can wire back to the loop', () => {
    const def = getNodeDefinition('loop-end')
    expect(def?.inputs?.some((h) => h.id === 'in')).toBe(true)
    expect(def?.outputs?.some((h) => h.id === 'out')).toBe(true)
  })

  it('exposes the branch output handles the runner dispatches on', () => {
    // If these ids drift, edges the AI builder tags with branch:"true" etc.
    // would dangle. Lock the vocabulary the runner reads.
    expect(getNodeDefinition('if-else')?.outputs?.map((h) => h.id)).toEqual(['true', 'false'])
    expect(getNodeDefinition('loop')?.outputs?.map((h) => h.id)).toEqual(['body', 'done'])
    expect(getNodeDefinition('try-catch')?.outputs?.map((h) => h.id)).toEqual(['success', 'catch'])
  })

  it('has unique node types', () => {
    expect(types.size).toBe(nodeDefinitions.length)
  })
})
