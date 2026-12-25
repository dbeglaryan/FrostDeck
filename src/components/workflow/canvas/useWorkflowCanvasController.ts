import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { DragEvent as ReactDragEvent, MouseEvent as ReactMouseEvent } from 'react'
import {
  type Connection,
  type Edge,
  type Node,
  type OnEdgesChange,
  type OnNodesChange,
  type Viewport,
  useOnViewportChange,
  useReactFlow,
} from '@xyflow/react'
import { getNodeDefinition } from '@/constants/node-definitions'
import { useWorkflowStore } from '@/stores/workflowStore'
import type { BaseNodeData } from '@/components/workflow/nodes/BaseNode'
import type { StickyNoteData } from '@/components/workflow/nodes/StickyNoteNode'
import type { WorkflowEdgeData } from '@/components/workflow/edges/WorkflowEdge'
import type {
  WorkflowNode,
  WorkflowNodeStatus,
} from '@/types/workflow.types'
import { toRFEdge, toRFNode } from './workflow-canvas.helpers'

let copiedNodeIds: string[] = []

function isTypingTarget(target: EventTarget | null): boolean {
  const tag = (target as HTMLElement | null)?.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

interface WorkflowCanvasControllerResult {
  workflowNodes: WorkflowNode[]
  rfNodes: (Node<BaseNodeData> | Node<StickyNoteData>)[]
  rfEdges: Edge<WorkflowEdgeData>[]
  nodeErrors: Record<string, string>
  nodeDurations: Record<string, number>
  queuePositions: Record<string, number>
  quickAddPos: { x: number; y: number } | null
  executionState: string
  executionLog: { duration: number; nodeLabel: string }[]
  nodeStatuses: Record<string, WorkflowNodeStatus>
  currentNodeId: string | null
  guideScreenX: number | undefined
  guideScreenY: number | undefined
  handleNodeClick: (_: ReactMouseEvent, node: Node) => void
  handlePaneClick: (event: ReactMouseEvent) => void
  handleQuickAddSelect: (nodeType: string, screenPos: { x: number; y: number }) => void
  handleQuickAddClose: () => void
  handleAddStickyNote: () => void
  handleDragOver: (event: ReactDragEvent) => void
  handleDrop: (event: ReactDragEvent) => void
  onNodesChange: OnNodesChange<Node<BaseNodeData> | Node<StickyNoteData>>
  onEdgesChange: OnEdgesChange<Edge<WorkflowEdgeData>>
  onNodesDelete: (nodes: Node[]) => void
  onEdgesDelete: (edges: Edge[]) => void
  onConnect: (connection: Connection) => void
  onNodeDrag: (_event: ReactMouseEvent, dragNode: Node) => void
  onNodeDragStop: (_event: ReactMouseEvent, _node: Node) => void
  isValidConnection: (connection: Edge<WorkflowEdgeData> | Connection) => boolean
  handleZoomIn: () => void
  handleZoomOut: () => void
  handleZoomReset: () => void
  zoomLevel: number
}

export function useWorkflowCanvasController(): WorkflowCanvasControllerResult {
  const workflow = useWorkflowStore((state) => state.workflow)
  const selectNode = useWorkflowStore((state) => state.selectNode)
  const addNode = useWorkflowStore((state) => state.addNode)
  const addEdge = useWorkflowStore((state) => state.addEdge)
  const updateNode = useWorkflowStore((state) => state.updateNode)
  const deleteNode = useWorkflowStore((state) => state.deleteNode)
  const deleteEdge = useWorkflowStore((state) => state.deleteEdge)
  const nodeStatuses = useWorkflowStore((state) => state.nodeStatuses)
  const breakpoints = useWorkflowStore((state) => state.breakpoints)
  const executionLog = useWorkflowStore((state) => state.executionLog)
  const executionState = useWorkflowStore((state) => state.executionState)
  const currentNodeId = useWorkflowStore((state) => state.currentNodeId)
  const togglePalette = useWorkflowStore((state) => state.togglePalette)

  const nodeErrors = useMemo(() => {
    const errors: Record<string, string> = {}
    for (const entry of executionLog) {
      if (entry.error) {
        errors[entry.nodeId] = entry.error
      }
    }
    return errors
  }, [executionLog])

  const nodeDurations = useMemo(() => {
    const durations: Record<string, number> = {}
    for (const entry of executionLog) {
      if (entry.duration > 0) {
        durations[entry.nodeId] = entry.duration
      }
    }
    return durations
  }, [executionLog])

  const queuePositions = useMemo(() => {
    const positions: Record<string, number> = {}
    let pos = 1
    for (const [nodeId, status] of Object.entries(nodeStatuses)) {
      if (status === 'queued') {
        positions[nodeId] = pos++
      }
    }
    return positions
  }, [nodeStatuses])

  const reactFlowInstance = useReactFlow()
  const { screenToFlowPosition } = reactFlowInstance

  const [zoomLevel, setZoomLevel] = useState(1)
  useOnViewportChange({
    onChange: useCallback((viewport: Viewport) => {
      setZoomLevel(viewport.zoom)
    }, []),
  })

  const [quickAddPos, setQuickAddPos] = useState<{ x: number; y: number } | null>(null)
  const [guides, setGuides] = useState<{ x?: number; y?: number }>({})
  const lastPaneClickRef = useRef<{ time: number; x: number; y: number }>({ time: 0, x: 0, y: 0 })

  const openQuickAddAtViewportCenter = useCallback(() => {
    const canvas = document.querySelector('.react-flow') as HTMLElement | null
    if (!canvas) {
      setQuickAddPos({ x: window.innerWidth / 2, y: window.innerHeight / 2 })
      return
    }

    const rect = canvas.getBoundingClientRect()
    setQuickAddPos({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    })
  }, [])

  const duplicateNodes = useCallback((sourceIds: string[]) => {
    if (sourceIds.length === 0) return

    const state = useWorkflowStore.getState()
    const currentWorkflow = state.workflow
    if (!currentWorkflow) return

    const copiedSet = new Set(sourceIds)
    const oldToNew: Record<string, string> = {}

    for (const nodeId of sourceIds) {
      const srcNode = currentWorkflow.nodes.find((node) => node.id === nodeId)
      if (!srcNode) continue

      state.addNode({
        type: srcNode.type,
        category: srcNode.category,
        label: `${srcNode.label} (copy)`,
        description: srcNode.description,
        position: { x: srcNode.position.x + 50, y: srcNode.position.y + 50 },
        config: { ...srcNode.config },
      })

      const latest = useWorkflowStore.getState().workflow
      if (latest) {
        const addedNode = latest.nodes[latest.nodes.length - 1]
        oldToNew[nodeId] = addedNode.id
      }
    }

    for (const edge of currentWorkflow.edges) {
      if (copiedSet.has(edge.source) && copiedSet.has(edge.target)) {
        const newSource = oldToNew[edge.source]
        const newTarget = oldToNew[edge.target]
        if (newSource && newTarget) {
          state.addEdge({
            source: newSource,
            target: newTarget,
            sourceHandle: edge.sourceHandle,
            targetHandle: edge.targetHandle,
            label: edge.label,
          })
        }
      }
    }
  }, [])

  const selectAllNodes = useCallback(() => {
    reactFlowInstance.setNodes((nodes) =>
      nodes.map((node) => ({ ...node, selected: true })),
    )
  }, [reactFlowInstance])

  useEffect(() => {
    const handler = () => {
      reactFlowInstance.fitView({ padding: 0.2 })
    }
    window.addEventListener('frostdeck:fit-view', handler)
    return () => window.removeEventListener('frostdeck:fit-view', handler)
  }, [reactFlowInstance])

  useEffect(() => {
    const handler = (event: Event) => {
      const nodeId = (event as CustomEvent<{ nodeId?: string }>).detail?.nodeId
      if (!nodeId) return

      const node = reactFlowInstance.getNode(nodeId)
      if (!node) return

      const width = node.measured?.width ?? 260
      const height = node.measured?.height ?? 80
      reactFlowInstance.setCenter(
        node.position.x + width / 2,
        node.position.y + height / 2,
        { duration: 250, zoom: Math.max(reactFlowInstance.getZoom(), 0.9) },
      )
    }

    window.addEventListener('frostdeck:focus-node', handler)
    return () => window.removeEventListener('frostdeck:focus-node', handler)
  }, [reactFlowInstance])

  useEffect(() => {
    const handler = () => {
      togglePalette()
    }

    window.addEventListener('workflow:insert-node', handler)
    return () => window.removeEventListener('workflow:insert-node', handler)
  }, [togglePalette])

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const isInInput = isTypingTarget(event.target)

      // Undo and redo live in WorkflowToolbar, which is there in the list view too.
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault()
        window.dispatchEvent(new Event('frostdeck:request-run-workflow'))
      }

      if (!isInInput && !event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === 'n') {
        event.preventDefault()
        openQuickAddAtViewportCenter()
      }

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd' && !isInInput) {
        event.preventDefault()
        const selectedRfNodes = reactFlowInstance.getNodes().filter((node) => node.selected)
        const sourceIds =
          selectedRfNodes.length > 0
            ? selectedRfNodes.map((node) => node.id)
            : useWorkflowStore.getState().selectedNodeId
              ? [useWorkflowStore.getState().selectedNodeId!]
              : []
        duplicateNodes(sourceIds)
      }

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a' && !isInInput) {
        event.preventDefault()
        selectAllNodes()
      }

      if (!isInInput && !event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === 'f') {
        event.preventDefault()
        window.dispatchEvent(new Event('frostdeck:fit-view'))
      }

      if ((event.ctrlKey || event.metaKey) && event.key === 'c' && !isInInput) {
        const selectedRfNodes = reactFlowInstance.getNodes().filter((node) => node.selected)
        if (selectedRfNodes.length > 0) {
          copiedNodeIds = selectedRfNodes.map((node) => node.id)
        } else {
          const state = useWorkflowStore.getState()
          if (state.selectedNodeId) {
            copiedNodeIds = [state.selectedNodeId]
          }
        }
      }

      if ((event.ctrlKey || event.metaKey) && event.key === 'v' && !isInInput) {
        if (copiedNodeIds.length === 0) return

        event.preventDefault()
        duplicateNodes(copiedNodeIds)
      }
    }

    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [duplicateNodes, openQuickAddAtViewportCenter, reactFlowInstance, selectAllNodes])

  const rfNodes = useMemo<(Node<BaseNodeData> | Node<StickyNoteData>)[]>(
    () =>
      (workflow?.nodes ?? []).map((node) =>
        toRFNode(node, { nodeStatuses, breakpoints, nodeErrors, nodeDurations, queuePositions }),
      ),
    [workflow?.nodes, nodeStatuses, breakpoints, nodeErrors, nodeDurations, queuePositions],
  )

  const rfEdges = useMemo<Edge<WorkflowEdgeData>[]>(
    () => (workflow?.edges ?? []).map((edge) => toRFEdge(edge, nodeStatuses)),
    [workflow?.edges, nodeStatuses],
  )

  const onNodesChange: OnNodesChange<Node<BaseNodeData> | Node<StickyNoteData>> = useCallback(
    (changes) => {
      for (const change of changes) {
        if (change.type === 'position' && change.position) {
          updateNode(change.id, { position: change.position })
        } else if (change.type === 'dimensions' && change.dimensions) {
          updateNode(change.id, { measured: change.dimensions })
        }
      }
    },
    [updateNode],
  )

  const onEdgesChange: OnEdgesChange<Edge<WorkflowEdgeData>> = useCallback(
    (changes) => {
      for (const change of changes) {
        if (change.type === 'remove') {
          deleteEdge(change.id)
        }
      }
    },
    [deleteEdge],
  )

  const onNodesDelete = useCallback(
    (nodes: Node[]) => {
      nodes.forEach((node) => deleteNode(node.id))
    },
    [deleteNode],
  )

  const onEdgesDelete = useCallback(
    (edges: Edge[]) => {
      edges.forEach((edge) => deleteEdge(edge.id))
    },
    [deleteEdge],
  )

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return

      const sourceNode = workflow?.nodes.find((node) => node.id === connection.source)
      let label: string | undefined
      if (sourceNode) {
        const nodeDef = getNodeDefinition(sourceNode.type)
        const handleDef = nodeDef?.outputs.find((output) => output.id === connection.sourceHandle)
        if (
          handleDef &&
          handleDef.id !== 'out' &&
          handleDef.id !== 'body' &&
          handleDef.id !== 'done'
        ) {
          label = handleDef.label
        }
      }

      addEdge({
        source: connection.source,
        target: connection.target,
        sourceHandle: connection.sourceHandle ?? 'out',
        targetHandle: connection.targetHandle ?? 'in',
        label,
      })
    },
    [addEdge, workflow?.nodes],
  )

  const NODE_WIDTH = 260
  const SNAP_THRESHOLD = 5

  const onNodeDrag = useCallback(
    (_event: ReactMouseEvent, dragNode: Node) => {
      const allNodes = reactFlowInstance.getNodes()
      const dragCenterX = dragNode.position.x + NODE_WIDTH / 2
      const dragCenterY = dragNode.position.y + (dragNode.measured?.height ?? 60) / 2

      let guideX: number | undefined
      let guideY: number | undefined

      for (const node of allNodes) {
        if (node.id === dragNode.id) continue
        const nodeCenterX = node.position.x + NODE_WIDTH / 2
        const nodeCenterY = node.position.y + (node.measured?.height ?? 60) / 2

        if (Math.abs(dragCenterX - nodeCenterX) < SNAP_THRESHOLD) {
          guideX = nodeCenterX
        }
        if (Math.abs(dragCenterY - nodeCenterY) < SNAP_THRESHOLD) {
          guideY = nodeCenterY
        }
      }

      setGuides({ x: guideX, y: guideY })
    },
    [reactFlowInstance],
  )

  const onNodeDragStop = useCallback((_event: ReactMouseEvent, _node: Node) => {
    setGuides({})
    useWorkflowStore.getState().pushSnapshot()
  }, [])

  const handleNodeClick = useCallback(
    (_event: ReactMouseEvent, node: Node) => {
      selectNode(node.id)
    },
    [selectNode],
  )

  const handlePaneClick = useCallback(
    (event: ReactMouseEvent) => {
      selectNode(null)

      const now = Date.now()
      const last = lastPaneClickRef.current
      const dx = Math.abs(event.clientX - last.x)
      const dy = Math.abs(event.clientY - last.y)

      if (now - last.time < 400 && dx < 8 && dy < 8) {
        setQuickAddPos({ x: event.clientX, y: event.clientY })
        lastPaneClickRef.current = { time: 0, x: 0, y: 0 }
      } else {
        setQuickAddPos(null)
        lastPaneClickRef.current = { time: now, x: event.clientX, y: event.clientY }
      }
    },
    [selectNode],
  )

  const handleQuickAddSelect = useCallback(
    (nodeType: string, screenPos: { x: number; y: number }) => {
      const definition = getNodeDefinition(nodeType)
      if (!definition) return

      const flowPos = screenToFlowPosition({
        x: screenPos.x,
        y: screenPos.y,
      })

      addNode({
        type: definition.type,
        category: definition.category,
        label: definition.label,
        description: definition.description,
        position: flowPos,
        config: { ...definition.defaultConfig },
      })

      setQuickAddPos(null)
    },
    [screenToFlowPosition, addNode],
  )

  const handleQuickAddClose = useCallback(() => {
    setQuickAddPos(null)
  }, [])

  const handleAddStickyNote = useCallback(() => {
    const centerScreen = {
      x: window.innerWidth / 2,
      y: window.innerHeight / 2,
    }
    const flowPos = screenToFlowPosition(centerScreen)
    addNode({
      type: 'sticky-note',
      category: 'annotation',
      label: 'Sticky note',
      description: '',
      position: flowPos,
      config: { text: '', noteColor: 'yellow', noteWidth: 200, noteHeight: 150 },
    })
  }, [screenToFlowPosition, addNode])

  const handleDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
  }, [])

  const handleDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault()

      const nodeType = event.dataTransfer.getData('application/frostdeck-node-type')
      if (!nodeType) return

      const definition = getNodeDefinition(nodeType)
      if (!definition) return

      const position = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      })

      addNode({
        type: definition.type,
        category: definition.category,
        label: definition.label,
        description: definition.description,
        position,
        config: { ...definition.defaultConfig },
      })
    },
    [screenToFlowPosition, addNode],
  )

  const isValidConnection = useCallback((connection: Edge<WorkflowEdgeData> | Connection) => {
    if (connection.source === connection.target) return false

    const edges = useWorkflowStore.getState().workflow?.edges ?? []
    const exists = edges.some(
      (edge) =>
        edge.source === connection.source &&
        edge.target === connection.target &&
        edge.sourceHandle === (connection.sourceHandle ?? null) &&
        edge.targetHandle === (connection.targetHandle ?? null),
    )
    return !exists
  }, [])

  const handleZoomIn = useCallback(() => {
    reactFlowInstance.zoomIn({ duration: 200 })
  }, [reactFlowInstance])

  const handleZoomOut = useCallback(() => {
    reactFlowInstance.zoomOut({ duration: 200 })
  }, [reactFlowInstance])

  const handleZoomReset = useCallback(() => {
    reactFlowInstance.zoomTo(1, { duration: 200 })
  }, [reactFlowInstance])

  const guideScreenX = guides.x !== undefined
    ? reactFlowInstance.flowToScreenPosition({ x: guides.x, y: 0 }).x
    : undefined
  const guideScreenY = guides.y !== undefined
    ? reactFlowInstance.flowToScreenPosition({ x: 0, y: guides.y }).y
    : undefined

  // Memoize the nodes array so `workflow?.nodes ?? []` doesn't produce a
  // brand-new `[]` reference every render, which would break downstream
  // memoization anywhere that keys on `workflowNodes` identity.
  const workflowNodes = useMemo(() => workflow?.nodes ?? [], [workflow?.nodes])

  return {
    workflowNodes,
    rfNodes,
    rfEdges,
    nodeErrors,
    nodeDurations,
    queuePositions,
    quickAddPos,
    executionState,
    executionLog,
    nodeStatuses,
    currentNodeId,
    guideScreenX,
    guideScreenY,
    handleNodeClick,
    handlePaneClick,
    handleQuickAddSelect,
    handleQuickAddClose,
    handleAddStickyNote,
    handleDragOver,
    handleDrop,
    onNodesChange,
    onEdgesChange,
    onNodesDelete,
    onEdgesDelete,
    onConnect,
    onNodeDrag,
    onNodeDragStop,
    isValidConnection,
    handleZoomIn,
    handleZoomOut,
    handleZoomReset,
    zoomLevel,
  }
}
