// ---------------------------------------------------------------------------
// FrostDeck  -  WorkflowCanvas  (React Flow canvas wrapper)
// ---------------------------------------------------------------------------

import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'

import { TriggerNode } from '@/components/workflow/nodes/TriggerNode'
import { ActionNode } from '@/components/workflow/nodes/ActionNode'
import { LogicNode } from '@/components/workflow/nodes/LogicNode'
import { StickyNoteNode } from '@/components/workflow/nodes/StickyNoteNode'
import { WorkflowEdge } from '@/components/workflow/edges/WorkflowEdge'
import { AddNodeEdge } from '@/components/workflow/edges/AddNodeEdge'
import { QuickAddMenu } from '@/components/workflow/QuickAddMenu'
import { ExecutionProgressOverlay } from '@/components/workflow/canvas/ExecutionProgressOverlay'
import { WorkflowCanvasControls } from '@/components/workflow/canvas/WorkflowCanvasControls'
import { getMinimapNodeColor } from '@/components/workflow/canvas/workflow-canvas.helpers'
import { useWorkflowCanvasController } from '@/components/workflow/canvas/useWorkflowCanvasController'

const nodeTypes = {
  trigger: TriggerNode,
  action: ActionNode,
  logic: LogicNode,
  'sticky-note': StickyNoteNode,
}

const edgeTypes = {
  workflow: WorkflowEdge,
  addNode: AddNodeEdge,
}

function WorkflowCanvasInner() {
  const {
    workflowNodes,
    rfNodes,
    rfEdges,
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
  } = useWorkflowCanvasController()

  return (
    <div className="h-full w-full relative bg-clear">
      {guideScreenX !== undefined && (
        <div
          className="absolute top-0 bottom-0 z-10 pointer-events-none"
          style={{ left: guideScreenX, width: 1, background: 'var(--fr-accent)' }}
        />
      )}
      {guideScreenY !== undefined && (
        <div
          className="absolute left-0 right-0 z-10 pointer-events-none"
          style={{ top: guideScreenY, height: 1, background: 'var(--fr-accent)' }}
        />
      )}

      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        isValidConnection={isValidConnection}
        onNodeDrag={onNodeDrag}
        onNodeDragStop={onNodeDragStop}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        deleteKeyCode={['Delete', 'Backspace']}
        onNodesDelete={onNodesDelete}
        onEdgesDelete={onEdgesDelete}
        fitView
        snapToGrid
        snapGrid={[16, 16]}
        colorMode="dark"
        minZoom={0.1}
        maxZoom={2}
        // Only render nodes currently inside the viewport. Offscreen nodes
        // are still in the DOM for DnD/hit-testing but their inner trees
        // aren't rendered, giving large workflows a flat perf profile.
        onlyRenderVisibleElements
        // Use a cheap static edge style when dragging to avoid repainting
        // every edge path during a drag gesture.
        elevateEdgesOnSelect={false}
        onNodeClick={handleNodeClick}
        onPaneClick={handlePaneClick}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        proOptions={{ hideAttribution: true }}
        className="bg-transparent"
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={22}
          size={1.6}
          color="var(--fr-rest)"
        />
        <Controls showZoom={false} className="overflow-hidden rounded-control border border-edge" />
        <MiniMap
          className="overflow-hidden rounded-control border border-edge !bg-frost"
          style={{ width: 150, height: 100 }}
          maskColor="var(--fr-hover)"
          nodeColor={getMinimapNodeColor}
          pannable
          zoomable
        />
      </ReactFlow>

      {quickAddPos && (
        <QuickAddMenu
          position={quickAddPos}
          onSelect={handleQuickAddSelect}
          onClose={handleQuickAddClose}
        />
      )}

      <ExecutionProgressOverlay
        nodeStatuses={nodeStatuses}
        currentNodeId={currentNodeId}
        totalNodes={workflowNodes.filter((n) => n.category !== 'annotation').length}
        executionState={executionState}
        executionLog={executionLog}
        nodes={workflowNodes}
      />

      <WorkflowCanvasControls
        zoomLevel={zoomLevel}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onZoomReset={handleZoomReset}
        onAddStickyNote={handleAddStickyNote}
      />

    </div>
  )
}

export function WorkflowCanvas() {
  return (
    <ReactFlowProvider>
      <WorkflowCanvasInner />
    </ReactFlowProvider>
  )
}
