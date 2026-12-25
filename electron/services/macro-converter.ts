// ---------------------------------------------------------------------------
// FrostDeck  -  Macro Event-to-Node Converter
// ---------------------------------------------------------------------------
//
// Converts an array of RecordedEvents (from the macro recorder) into a set
// of WorkflowNodes and WorkflowEdges suitable for loading into the workflow
// editor canvas.
// ---------------------------------------------------------------------------

import { nanoid } from 'nanoid'
import type { RecordedEvent } from './macro-recorder'

// We reference the shared types but keep lightweight imports
interface WorkflowNode {
  id: string
  type: string
  category: string
  label: string
  description: string
  config: Record<string, unknown>
  position: { x: number; y: number }
  collapsed: boolean
  disabled: boolean
  breakpoint: boolean
}

interface WorkflowEdge {
  id: string
  source: string
  target: string
  sourceHandle: string
  targetHandle: string
}

// ---------------------------------------------------------------------------
// Layout constants
// ---------------------------------------------------------------------------

const NODE_X = 300
const NODE_START_Y = 80
const NODE_SPACING_Y = 120

// Minimum gap in ms to insert a wait node
const WAIT_THRESHOLD_MS = 500

// ---------------------------------------------------------------------------
// Converter
// ---------------------------------------------------------------------------

export function convertEventsToNodes(
  events: RecordedEvent[],
): { nodes: WorkflowNode[]; edges: WorkflowEdge[] } {
  const nodes: WorkflowNode[] = []
  const edges: WorkflowEdge[] = []
  let yOffset = NODE_START_Y

  // Helper to push a node and return its id
  function pushNode(
    type: string,
    category: string,
    label: string,
    description: string,
    config: Record<string, unknown>,
  ): string {
    const id = nanoid(10)
    nodes.push({
      id,
      type,
      category,
      label,
      description,
      config,
      position: { x: NODE_X, y: yOffset },
      collapsed: false,
      disabled: false,
      breakpoint: false,
    })
    yOffset += NODE_SPACING_Y
    return id
  }

  // Helper to connect two nodes
  function connect(sourceId: string, targetId: string): void {
    edges.push({
      id: nanoid(10),
      source: sourceId,
      target: targetId,
      sourceHandle: 'out',
      targetHandle: 'in',
    })
  }

  // 1. Create the trigger node
  const triggerId = pushNode(
    'manual-trigger',
    'trigger',
    'Manual Trigger',
    'Start recorded macro',
    {},
  )

  let prevNodeId = triggerId

  // 2. Convert each event
  for (let i = 0; i < events.length; i++) {
    const evt = events[i]
    const prevEvt = events[i - 1]

    // Insert a wait node if there is a significant gap between events
    if (prevEvt && (evt.timestamp - prevEvt.timestamp) > WAIT_THRESHOLD_MS) {
      const gapMs = Math.round(evt.timestamp - prevEvt.timestamp)
      const waitId = pushNode(
        'wait',
        'timing',
        `Wait ${formatDuration(gapMs)}`,
        `Pause for ${formatDuration(gapMs)}`,
        { duration: gapMs },
      )
      connect(prevNodeId, waitId)
      prevNodeId = waitId
    }

    let nodeId: string | null = null

    switch (evt.type) {
      case 'click':
        nodeId = pushNode(
          'click',
          'mouse',
          `Click at (${evt.data.x}, ${evt.data.y})`,
          `${evt.data.button ?? 'left'} click`,
          {
            x: evt.data.x ?? 0,
            y: evt.data.y ?? 0,
            button: evt.data.button ?? 'left',
            clicks: 1,
          },
        )
        break

      case 'double-click':
        nodeId = pushNode(
          'click',
          'mouse',
          `Double-click at (${evt.data.x}, ${evt.data.y})`,
          'Double left click',
          {
            x: evt.data.x ?? 0,
            y: evt.data.y ?? 0,
            button: 'left',
            clicks: 2,
          },
        )
        break

      case 'right-click':
        nodeId = pushNode(
          'click',
          'mouse',
          `Right-click at (${evt.data.x}, ${evt.data.y})`,
          'Right click',
          {
            x: evt.data.x ?? 0,
            y: evt.data.y ?? 0,
            button: 'right',
            clicks: 1,
          },
        )
        break

      case 'mouse-move':
        nodeId = pushNode(
          'mouse-move',
          'mouse',
          `Move to (${evt.data.x}, ${evt.data.y})`,
          'Move cursor to position',
          {
            x: evt.data.x ?? 0,
            y: evt.data.y ?? 0,
            duration: 200,
          },
        )
        break

      case 'scroll':
        nodeId = pushNode(
          'scroll',
          'mouse',
          `Scroll ${evt.data.direction ?? 'down'}`,
          `Scroll ${evt.data.direction ?? 'down'} ${evt.data.amount ?? 3} ticks`,
          {
            direction: evt.data.direction ?? 'down',
            amount: evt.data.amount ?? 3,
          },
        )
        break

      case 'type-text':
        nodeId = pushNode(
          'type-text',
          'keyboard',
          `Type "${truncate(evt.data.text ?? '', 30)}"`,
          `Type text: ${truncate(evt.data.text ?? '', 50)}`,
          {
            text: evt.data.text ?? '',
            delay: 50,
          },
        )
        break

      case 'key-press':
        nodeId = pushNode(
          'send-keys',
          'keyboard',
          `Press ${evt.data.key ?? ''}`,
          `Send key: ${evt.data.key ?? ''}`,
          {
            keys: evt.data.key ?? '',
          },
        )
        break
    }

    if (nodeId) {
      connect(prevNodeId, nodeId)
      prevNodeId = nodeId
    }
  }

  return { nodes, edges }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`
  const secs = (ms / 1000).toFixed(1)
  return `${secs}s`
}

function truncate(str: string, maxLen: number): string {
  if (str.length <= maxLen) return str
  return str.slice(0, maxLen - 3) + '...'
}
