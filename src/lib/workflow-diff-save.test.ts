// ---------------------------------------------------------------------------
// workflow-diff-save — unit tests
// ---------------------------------------------------------------------------

import { describe, expect, it, beforeEach } from 'vitest'
import {
  diffWorkflowFields,
  forgetWorkflow,
  markWorkflowSaved,
  _clearAllForTests,
} from './workflow-diff-save'
import type { Workflow } from '@/types/workflow.types'

function makeWorkflow(overrides: Partial<Workflow> = {}): Workflow {
  return {
    id: 'wf-1',
    name: 'Test Workflow',
    description: '',
    icon: { type: 'lucide', value: 'Workflow' },
    tags: [],
    nodes: [],
    edges: [],
    variables: [],
    viewport: { x: 0, y: 0, zoom: 1 },
    defaultView: 'canvas',
    errorHandling: 'stop',
    maxRetries: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    runCount: 0,
    ...overrides,
  } as Workflow
}

describe('workflow-diff-save', () => {
  beforeEach(() => {
    _clearAllForTests()
  })

  it('returns all six fields on first save (no prior baseline)', () => {
    const wf = makeWorkflow()
    const diff = diffWorkflowFields(wf)
    expect(diff).not.toBeNull()
    expect(Object.keys(diff!).sort()).toEqual(
      ['description', 'edges', 'name', 'nodes', 'variables', 'viewport'].sort(),
    )
  })

  it('returns null when nothing has changed since the last save', () => {
    const wf = makeWorkflow()
    diffWorkflowFields(wf) // first save: baseline gets recorded
    const second = diffWorkflowFields(wf) // same reference, no edits
    expect(second).toBeNull()
  })

  it('only returns the changed field when one field is edited', () => {
    const wf = makeWorkflow()
    diffWorkflowFields(wf)

    // Simulate immer producing a new top-level reference for `nodes`
    const edited = { ...wf, nodes: [...wf.nodes, { id: 'n1' } as never] }
    const diff = diffWorkflowFields(edited)

    expect(diff).not.toBeNull()
    expect(Object.keys(diff!)).toEqual(['nodes'])
  })

  it('returns multiple fields when several change at once', () => {
    const wf = makeWorkflow()
    diffWorkflowFields(wf)

    const edited = {
      ...wf,
      name: 'Renamed',
      viewport: { x: 100, y: 100, zoom: 1.5 },
    }
    const diff = diffWorkflowFields(edited)

    expect(diff).not.toBeNull()
    expect(Object.keys(diff!).sort()).toEqual(['name', 'viewport'])
  })

  it('markWorkflowSaved seeds the baseline without computing a diff', () => {
    const wf = makeWorkflow()
    markWorkflowSaved(wf)

    const second = diffWorkflowFields(wf)
    expect(second).toBeNull() // already at baseline
  })

  it('forgetWorkflow forces the next save to send everything', () => {
    const wf = makeWorkflow()
    diffWorkflowFields(wf)

    forgetWorkflow(wf.id)

    const next = diffWorkflowFields(wf)
    expect(next).not.toBeNull()
    expect(Object.keys(next!).length).toBe(6)
  })

  it('isolates baselines per workflow id', () => {
    const a = makeWorkflow({ id: 'a' })
    const b = makeWorkflow({ id: 'b', name: 'B' })

    diffWorkflowFields(a)
    diffWorkflowFields(b)

    // Editing only a should not affect b's diff state
    const editedA = { ...a, viewport: { x: 50, y: 0, zoom: 1 } }
    const diffA = diffWorkflowFields(editedA)
    expect(diffA).toEqual({ viewport: { x: 50, y: 0, zoom: 1 } })

    const diffBAgain = diffWorkflowFields(b)
    expect(diffBAgain).toBeNull()
  })
})
