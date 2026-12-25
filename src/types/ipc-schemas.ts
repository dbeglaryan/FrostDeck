import { z } from 'zod'
import type {
  AppSettings,
  HistoryEntry,
  HttpMethod,
  IconConfig,
  Page,
  ScheduledTask,
  Snippet,
  SnippetLanguage,
  Tile,
  TileSize,
  TileType,
  Variable,
  VariableType,
  Webhook,
  WorkflowExecution,
} from './index'
import type {
  GroupedTiles,
  NetworkFetchOptions,
  NetworkFetchResult,
  RecorderEvent,
  RecorderStopResult,
  SchedulerStatusEntry,
  ScreenCoordinate,
  ScreenDisplay,
  SystemInfo,
  TerminalDataEvent,
  TerminalErrorEvent,
  TerminalExitEvent,
  TerminalSession,
  TileExecutionResult,
  WorkflowExecutionCompleteEvent,
  WorkflowNodeStatusEvent,
  WorkflowTestResult,
  WorkflowVersionFull,
  WorkflowVersionSummary,
} from './preload-api'
import type {
  StickyNote,
  Workflow,
  WorkflowEdge,
  WorkflowNode,
  WorkflowNodeStatus,
  WorkflowVariable,
} from './workflow.types'

export const tileTypeSchema: z.ZodType<TileType> = z.enum([
  'web-link',
  'program',
  'script',
  'folder',
  'file',
  'system-action',
  'macro',
  'workflow',
  'cli-command',
  'api-endpoint',
  'webhook',
  'snippet',
  'group',
  'separator',
  'multi-action',
  'widget-clock',
  'widget-system',
  'widget-weather',
  'widget-notes',
  'widget-countdown',
])

export const tileSizeSchema: z.ZodType<TileSize> = z.enum([
  '1x1',
  '2x1',
  '1x2',
  '2x2',
  '3x1',
  '3x2',
  '4x1',
])

export const iconConfigSchema: z.ZodType<IconConfig> = z.object({
  type: z.enum(['lucide', 'emoji', 'image', 'url']),
  value: z.string(),
})

export const pageSchema = z.object({
  id: z.string(),
  name: z.string(),
  icon: iconConfigSchema,
  order: z.number(),
  locked: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
}) satisfies z.ZodType<Page, z.ZodTypeDef, unknown>

export const tileSchema = z.object({
  id: z.string(),
  pageId: z.string(),
  type: tileTypeSchema,
  name: z.string(),
  description: z.string(),
  icon: iconConfigSchema,
  size: tileSizeSchema,
  color: z.string(),
  order: z.number(),
  config: z.record(z.unknown()),
  tags: z.array(z.string()),
  favorite: z.boolean(),
  confirmBeforeRun: z.boolean(),
  disabled: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
}) satisfies z.ZodType<Tile, z.ZodTypeDef, unknown>

export const groupedTilesSchema: z.ZodType<GroupedTiles> = z.record(z.array(tileSchema))

export const appSettingsSchema = z.object({
  sidebarPosition: z.enum(['left', 'right']),
  sidebarCollapsed: z.boolean(),
  gridGap: z.number(),
  gridZoom: z.number(),
  tileGridColumns: z.number(),
  showGridOverlay: z.boolean(),
  globalHotkey: z.string(),
  minimizeToTray: z.boolean(),
  startWithOS: z.boolean(),
  alwaysOnTop: z.boolean(),
  webhookBindLan: z.boolean().optional(),
  webhookAuthToken: z.string().optional(),
  showInTaskbar: z.boolean(),
  language: z.string(),
  reduceMotion: z.boolean(),
  reduceTransparency: z.boolean(),
  highContrast: z.boolean(),
  defaultTileSize: tileSizeSchema,
  confirmBeforeRun: z.boolean(),
  defaultScriptTimeout: z.number(),
  notifyOnCompletion: z.boolean(),
  hotkeyToggle: z.string(),
  hotkeyCommandPalette: z.string(),
  hotkeyQuickRecord: z.string(),
  onboardingCompleted: z.boolean(),
}) satisfies z.ZodType<AppSettings, z.ZodTypeDef, unknown>

export const partialAppSettingsSchema = appSettingsSchema.partial()

export const historyEntrySchema: z.ZodType<HistoryEntry> = z.object({
  id: z.string(),
  tileId: z.string(),
  tileName: z.string(),
  tileType: tileTypeSchema,
  status: z.enum(['success', 'error', 'cancelled']),
  startedAt: z.string(),
  duration: z.number(),
  output: z.string().optional(),
  error: z.string().optional(),
})

export const snippetLanguageSchema: z.ZodType<SnippetLanguage> = z.enum([
  'plaintext',
  'javascript',
  'typescript',
  'python',
  'bash',
  'powershell',
  'go',
  'rust',
  'java',
  'csharp',
  'json',
  'yaml',
  'html',
  'css',
  'sql',
  'markdown',
  'text',
])

export const snippetSchema = z.object({
  id: z.string(),
  name: z.string(),
  language: snippetLanguageSchema,
  content: z.string(),
  category: z.string(),
  tags: z.array(z.string()),
  hotkey: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
}) satisfies z.ZodType<Snippet, z.ZodTypeDef, unknown>

export const variableTypeSchema: z.ZodType<VariableType> = z.enum(['string', 'number', 'boolean'])

export const variableSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: variableTypeSchema,
  value: z.string(),
  description: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
}) satisfies z.ZodType<Variable, z.ZodTypeDef, unknown>

export const httpMethodSchema: z.ZodType<HttpMethod> = z.enum(['GET', 'POST', 'PUT', 'DELETE', 'PATCH'])
export const authTypeSchema = z.enum(['none', 'bearer', 'basic', 'api-key'])

export const webhookSchema = z.object({
  id: z.string(),
  name: z.string(),
  method: httpMethodSchema,
  url: z.string(),
  headers: z.record(z.string()),
  body: z.string().optional(),
  authType: authTypeSchema,
  authValue: z.string().optional(),
  // Read-path indicator that a credential is stored. Must be listed here or
  // z.object() silently STRIPS it from webhooks:get-all output before it
  // reaches the renderer, and the "credential set" form hint never shows.
  hasAuth: z.boolean().optional(),
  lastTestedAt: z.string().optional(),
  lastStatus: z.number().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
}) satisfies z.ZodType<Webhook, z.ZodTypeDef, unknown>

export const scheduledTaskSchema = z.object({
  id: z.string(),
  name: z.string(),
  cronExpression: z.string(),
  tileId: z.string().optional(),
  workflowId: z.string().optional(),
  enabled: z.boolean(),
  lastRunAt: z.string().optional(),
  nextRunAt: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
}) satisfies z.ZodType<ScheduledTask, z.ZodTypeDef, unknown>

export const workflowExecutionSchema: z.ZodType<WorkflowExecution> = z.object({
  id: z.string(),
  workflowId: z.string(),
  workflowName: z.string(),
  status: z.enum(['success', 'error', 'cancelled']),
  startedAt: z.string(),
  duration: z.number().nullable(),
  error: z.string().nullable(),
  nodeResults: z.string().nullable(),
  createdAt: z.string().optional(),
})

export const workflowNodeStatusSchema: z.ZodType<WorkflowNodeStatus> = z.enum([
  'idle',
  'queued',
  'running',
  'success',
  'error',
  'skipped',
  'paused',
])

const workflowNodeCategorySchema = z.enum([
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
  'annotation',
  'integrations',
])

const pointSchema = z.object({
  x: z.number(),
  y: z.number(),
})

const measuredSchema = z.object({
  width: z.number().optional(),
  height: z.number().optional(),
})

const workflowVariableSchema = z.object({
  name: z.string(),
  type: z.enum(['string', 'number', 'boolean', 'array', 'object']),
  defaultValue: z.unknown(),
  description: z.string().optional(),
}) as z.ZodType<WorkflowVariable>

const stickyNoteSchema: z.ZodType<StickyNote> = z.object({
  id: z.string(),
  text: z.string(),
  position: pointSchema,
  size: z.object({
    width: z.number(),
    height: z.number(),
  }),
  color: z.enum(['yellow', 'blue', 'green', 'pink', 'purple']),
})

export const workflowNodeSchema: z.ZodType<WorkflowNode> = z.object({
  id: z.string(),
  type: z.string(),
  category: workflowNodeCategorySchema,
  label: z.string(),
  description: z.string(),
  config: z.record(z.unknown()),
  position: pointSchema,
  parentId: z.string().optional(),
  collapsed: z.boolean(),
  disabled: z.boolean(),
  comment: z.string().optional(),
  breakpoint: z.boolean(),
  measured: measuredSchema.optional(),
  status: workflowNodeStatusSchema.optional(),
  executionDuration: z.number().optional(),
  executionError: z.string().optional(),
  outputPreview: z.string().optional(),
})

export const workflowEdgeSchema: z.ZodType<WorkflowEdge> = z.object({
  id: z.string(),
  source: z.string(),
  target: z.string(),
  sourceHandle: z.string(),
  targetHandle: z.string(),
  label: z.string().optional(),
  animated: z.boolean().optional(),
  type: z.enum(['default', 'smoothstep', 'bezier', 'workflow', 'addNode']).optional(),
})

export const workflowSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  icon: iconConfigSchema,
  tags: z.array(z.string()),
  nodes: z.array(workflowNodeSchema),
  edges: z.array(workflowEdgeSchema),
  variables: z.array(workflowVariableSchema),
  stickyNotes: z.array(stickyNoteSchema).optional(),
  viewport: z.object({
    x: z.number(),
    y: z.number(),
    zoom: z.number(),
  }),
  defaultView: z.enum(['list', 'canvas']),
  errorHandling: z.enum(['stop', 'continue', 'ask']),
  maxRetries: z.number(),
  timeoutMs: z.number().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  lastRunAt: z.string().optional(),
  lastRunStatus: z.enum(['success', 'error', 'cancelled']).optional(),
  runCount: z.number(),
}) satisfies z.ZodType<Workflow, z.ZodTypeDef, unknown>

export const workflowNodeStatusEventSchema: z.ZodType<WorkflowNodeStatusEvent> = z.object({
  workflowId: z.string().optional(),
  nodeId: z.string(),
  status: workflowNodeStatusSchema,
  duration: z.number(),
  output: z.string().optional(),
  error: z.string().optional(),
})

export const workflowExecutionCompleteEventSchema: z.ZodType<WorkflowExecutionCompleteEvent> = z.object({
  workflowId: z.string().optional(),
  status: z.enum(['success', 'error', 'cancelled']),
  duration: z.number(),
  error: z.string().optional(),
})

export const workflowTestResultSchema = z.object({
  output: z.unknown(),
  duration: z.number(),
  error: z.string().nullable(),
}) as z.ZodType<WorkflowTestResult>

export const workflowVersionSummarySchema: z.ZodType<WorkflowVersionSummary> = z.object({
  id: z.string(),
  workflowId: z.string(),
  versionNumber: z.number(),
  savedAt: z.string(),
  description: z.string(),
  nodeCount: z.number(),
  edgeCount: z.number(),
  variableCount: z.number(),
})

export const workflowVersionFullSchema: z.ZodType<WorkflowVersionFull> = z.object({
  id: z.string(),
  workflowId: z.string(),
  versionNumber: z.number(),
  savedAt: z.string(),
  description: z.string(),
  nodes: z.array(workflowNodeSchema),
  edges: z.array(workflowEdgeSchema),
  variables: z.array(workflowVariableSchema),
})

export const tileExecutionResultSchema: z.ZodType<TileExecutionResult> = z.object({
  success: z.boolean(),
  output: z.string().optional(),
  error: z.string().optional(),
})

export const systemInfoSchema: z.ZodType<SystemInfo> = z.object({
  cpuUsage: z.number(),
  totalMem: z.number(),
  freeMem: z.number(),
  usedMem: z.number(),
})

export const screenCoordinateSchema: z.ZodType<ScreenCoordinate> = z.object({
  x: z.number(),
  y: z.number(),
})

export const screenDisplaySchema: z.ZodType<ScreenDisplay> = z.object({
  id: z.number(),
  bounds: z.object({
    x: z.number(),
    y: z.number(),
    width: z.number(),
    height: z.number(),
  }),
  workArea: z.object({
    x: z.number(),
    y: z.number(),
    width: z.number(),
    height: z.number(),
  }),
  scaleFactor: z.number(),
  size: z.object({
    width: z.number(),
    height: z.number(),
  }),
  isPrimary: z.boolean(),
})

export const recorderEventSchema: z.ZodType<RecorderEvent> = z.object({
  type: z.string(),
  data: z.record(z.unknown()),
})

export const recorderStopResultSchema: z.ZodType<RecorderStopResult> = z.object({
  nodes: z.array(workflowNodeSchema),
  edges: z.array(workflowEdgeSchema),
  rawEvents: z.array(recorderEventSchema).optional(),
})

export const terminalSessionSchema: z.ZodType<TerminalSession> = z.object({
  id: z.string(),
})

export const terminalDataEventSchema: z.ZodType<TerminalDataEvent> = z.object({
  id: z.string(),
  data: z.string(),
})

export const terminalExitEventSchema: z.ZodType<TerminalExitEvent> = z.object({
  id: z.string(),
  code: z.number(),
})

export const terminalErrorEventSchema: z.ZodType<TerminalErrorEvent> = z.object({
  id: z.string(),
  error: z.string(),
})

export const networkFetchOptionsSchema: z.ZodType<NetworkFetchOptions> = z.object({
  url: z.string(),
  method: z.string(),
  headers: z.record(z.string()).optional(),
  body: z.string().optional(),
})

export const networkFetchResultSchema: z.ZodType<NetworkFetchResult> = z.object({
  status: z.number(),
  statusText: z.string(),
  headers: z.record(z.string()),
  body: z.string(),
  time: z.number(),
  size: z.number(),
})

export const schedulerStatusEntrySchema: z.ZodType<SchedulerStatusEntry> = z.object({
  id: z.string(),
  name: z.string(),
  cronExpression: z.string(),
  nextRunAt: z.string().optional(),
  lastRunAt: z.string().optional(),
  enabled: z.boolean(),
})

export function parseIpcData<T>(label: string, schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value)
  if (!parsed.success) {
    console.error(`[FrostDeck] Invalid IPC payload for ${label}`, parsed.error.flatten())
    throw new Error(`Invalid IPC payload for ${label}`)
  }

  return parsed.data
}
