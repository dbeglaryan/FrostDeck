import { z } from 'zod'
import { workflowSchema } from './ipc-schemas'
import type { Workflow } from './workflow.types'

const stringLikeSchema = z.union([z.string(), z.number(), z.boolean()]).transform((value) => String(value))

function requiredString(label: string) {
  return z.string().trim().min(1, `${label} is required`)
}

function validUrl(label: string) {
  return requiredString(label).refine((value) => {
    try {
      new URL(value)
      return true
    } catch {
      return false
    }
  }, `${label} must be a valid URL`)
}

function positiveInteger(label: string) {
  return z.coerce.number().int(`${label} must be a whole number`).positive(`${label} must be greater than 0`)
}

function formatValidationError(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join('.') : 'config'
      return `${path}: ${issue.message}`
    })
    .join('; ')
}

const stringRecordSchema = z.record(stringLikeSchema)

function addJsonIssue(ctx: z.RefinementCtx, path: (string | number)[], message: string) {
  ctx.addIssue({
    code: z.ZodIssueCode.custom,
    path,
    message,
  })
}

function validateJsonString(
  value: string,
  label: string,
  ctx: z.RefinementCtx,
  expectedType?: 'object' | 'array',
) {
  try {
    const parsed = JSON.parse(value)
    if (expectedType === 'object' && (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed))) {
      addJsonIssue(ctx, [label], `${label} must be a JSON object`)
    }
    if (expectedType === 'array' && !Array.isArray(parsed)) {
      addJsonIssue(ctx, [label], `${label} must be a JSON array`)
    }
  } catch {
    addJsonIssue(ctx, [label], `${label} must be valid JSON`)
  }
}

const openProgramConfigSchema = z.object({
  path: z.string().optional(),
  target: z.string().optional(),
  args: z.string().optional(),
  arguments: z.string().optional(),
  cwd: z.string().optional(),
}).passthrough().superRefine((config, ctx) => {
  const target = config.path ?? config.target
  if (typeof target !== 'string' || target.trim().length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['path'],
      message: 'program path is required',
    })
  }
})

const openUrlConfigSchema = z.object({
  url: z.string().optional(),
  target: z.string().optional(),
}).passthrough().superRefine((config, ctx) => {
  const target = config.url ?? config.target
  if (typeof target !== 'string' || target.trim().length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['url'],
      message: 'URL is required',
    })
    return
  }

  try {
    new URL(target)
  } catch {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['url'],
      message: 'URL must be valid',
    })
  }
})

const runScriptConfigSchema = z.object({
  script: requiredString('script'),
  language: z.string().optional(),
  cwd: z.string().optional(),
}).passthrough()

const runCliConfigSchema = z.object({
  command: requiredString('command'),
  args: z.union([z.string(), z.array(stringLikeSchema)]).optional(),
  cwd: z.string().optional(),
  env: stringRecordSchema.optional(),
  timeout: positiveInteger('timeout').optional(),
  shell: z.boolean().optional(),
}).passthrough()

const dockerExecConfigSchema = z.object({
  action: z.string().trim().min(1).optional().default('run'),
  image: z.string().optional(),
  command: z.string().optional(),
  flags: z.string().optional(),
  detached: z.boolean().optional(),
}).passthrough().superRefine((config, ctx) => {
  const action = config.action
  const image = config.image?.trim()
  const command = config.command?.trim()

  if ((action === 'run' || action === 'pull') && !image) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['image'],
      message: `image is required for docker ${action}`,
    })
  }

  if ((action === 'stop' || action === 'rm' || action === 'exec') && !command) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['command'],
      message: `command is required for docker ${action}`,
    })
  }
})

const sshExecConfigSchema = z.object({
  host: requiredString('host'),
  port: positiveInteger('port').max(65535, 'port must be between 1 and 65535').optional(),
  username: requiredString('username'),
  authMethod: z.string().optional(),
  keyPath: z.string().optional(),
  command: requiredString('command'),
}).passthrough()

const ftpTransferConfigSchema = z.object({
  protocol: z.enum(['ftp', 'sftp']).optional().default('sftp'),
  host: requiredString('host'),
  port: positiveInteger('port').max(65535, 'port must be between 1 and 65535').optional(),
  username: z.string().optional(),
  remotePath: requiredString('remotePath'),
  localPath: requiredString('localPath'),
  direction: z.enum(['download', 'upload']).optional().default('download'),
}).passthrough()

const httpRequestConfigSchema = z.object({
  url: validUrl('url'),
  method: requiredString('method').optional(),
  headers: stringRecordSchema.optional(),
  body: stringLikeSchema.optional(),
  authType: z.enum(['none', 'bearer', 'basic', 'api-key', 'apikey']).optional().default('none'),
  authToken: z.string().optional(),
  bearerToken: z.string().optional(),
  token: z.string().optional(),
  authUser: z.string().optional(),
  basicUser: z.string().optional(),
  username: z.string().optional(),
  authPass: z.string().optional(),
  basicPass: z.string().optional(),
  password: z.string().optional(),
  authHeaderName: z.string().optional(),
  authKeyName: z.string().optional(),
  apiKeyName: z.string().optional(),
  authKey: z.string().optional(),
  authKeyValue: z.string().optional(),
  apiKeyValue: z.string().optional(),
  apiKeyLocation: z.enum(['header', 'query']).optional(),
  authKeyLocation: z.enum(['header', 'query']).optional(),
  timeout: positiveInteger('timeout').optional(),
}).passthrough().superRefine((config, ctx) => {
  if (config.authType === 'bearer') {
    const token = config.authToken ?? config.bearerToken ?? config.token
    if (!token?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['authToken'],
        message: 'bearer auth requires a token',
      })
    }
  }

  if (config.authType === 'basic') {
    const user = config.authUser ?? config.basicUser ?? config.username
    if (!user?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['authUser'],
        message: 'basic auth requires a username',
      })
    }
  }

  if (config.authType === 'api-key' || config.authType === 'apikey') {
    const apiKey = config.authKey ?? config.authKeyValue ?? config.apiKeyValue
    if (!apiKey?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['authKey'],
        message: 'API key auth requires a key value',
      })
    }
  }
})

const webhookSendConfigSchema = z.object({
  url: validUrl('url'),
  method: requiredString('method').optional(),
  headers: stringRecordSchema.optional(),
  payload: z.unknown().optional(),
}).passthrough()

const readFileConfigSchema = z.object({
  path: requiredString('path'),
  encoding: z.string().trim().min(1).optional(),
}).passthrough()

const writeFileConfigSchema = z.object({
  path: requiredString('path'),
  content: z.unknown().optional(),
  encoding: z.string().trim().min(1).optional(),
}).passthrough()

const copyFileConfigSchema = z.object({
  source: requiredString('source'),
  destination: requiredString('destination'),
  overwrite: z.boolean().optional(),
}).passthrough()

const deleteFileConfigSchema = z.object({
  path: requiredString('path'),
  recursive: z.boolean().optional(),
}).passthrough()

const moveFileConfigSchema = z.object({
  source: requiredString('source'),
  destination: requiredString('destination'),
}).passthrough()

const listFilesConfigSchema = z.object({
  directory: requiredString('directory'),
  pattern: z.string().optional(),
  recursive: z.boolean().optional(),
}).passthrough()

const zipFilesConfigSchema = z.object({
  files: requiredString('files'),
  outputPath: requiredString('outputPath'),
  action: z.string().trim().min(1).optional(),
}).passthrough()

const uploadFileConfigSchema = z.object({
  url: validUrl('url'),
  filePath: z.string().optional(),
  path: z.string().optional(),
  fieldName: z.string().optional(),
  method: z.string().optional(),
  headers: stringRecordSchema.optional(),
}).passthrough().superRefine((config, ctx) => {
  const filePath = config.filePath ?? config.path
  if (typeof filePath !== 'string' || filePath.trim().length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['filePath'],
      message: 'file path is required',
    })
  }
})

const downloadFileConfigSchema = z.object({
  url: validUrl('url'),
  savePath: z.string().optional(),
  path: z.string().optional(),
  headers: stringRecordSchema.optional(),
}).passthrough().superRefine((config, ctx) => {
  const savePath = config.savePath ?? config.path
  if (typeof savePath !== 'string' || savePath.trim().length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['savePath'],
      message: 'save path is required',
    })
  }
})

const sqlQueryConfigSchema = z.object({
  filePath: requiredString('filePath'),
  query: requiredString('query'),
}).passthrough()

const csvReadConfigSchema = z.object({
  filePath: requiredString('filePath'),
  delimiter: z.string().optional(),
  hasHeaders: z.boolean().optional(),
}).passthrough()

const sendEmailConfigSchema = z.object({
  smtpHost: requiredString('smtpHost'),
  smtpPort: positiveInteger('smtpPort').max(65535, 'smtpPort must be between 1 and 65535').optional(),
  smtpUser: z.string().optional(),
  smtpPass: z.string().optional(),
  to: requiredString('to'),
  subject: z.string().optional(),
  body: z.string().optional(),
  isHtml: z.boolean().optional(),
}).passthrough()

const gitCommandConfigSchema = z.object({
  action: z.enum(['status', 'pull', 'push', 'commit', 'checkout', 'branch', 'log', 'diff']).optional().default('status'),
  repoPath: z.string().optional(),
  branch: z.string().optional(),
  message: z.string().optional(),
  remote: z.string().optional(),
}).passthrough().superRefine((config, ctx) => {
  if (config.action === 'commit' && !config.message?.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['message'],
      message: 'commit message is required',
    })
  }

  if (config.action === 'checkout' && !config.branch?.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['branch'],
      message: 'branch is required for checkout',
    })
  }
})

const runWorkflowConfigSchema = z.object({
  workflowId: requiredString('workflowId'),
  waitForCompletion: z.boolean().optional(),
}).passthrough()

const slackSendMessageConfigSchema = z.object({
  token: requiredString('token'),
  channel: requiredString('channel'),
  message: requiredString('message'),
  thread: z.string().optional(),
}).passthrough()

const slackUploadFileConfigSchema = z.object({
  token: requiredString('token'),
  channel: requiredString('channel'),
  filePath: requiredString('filePath'),
  title: z.string().optional(),
}).passthrough()

const githubConfigBaseSchema = z.object({
  token: requiredString('token'),
  owner: requiredString('owner'),
  repo: requiredString('repo'),
}).passthrough()

const githubCreateIssueConfigSchema = githubConfigBaseSchema.extend({
  title: requiredString('title'),
  body: z.string().optional(),
  labels: z.string().optional(),
  assignees: z.string().optional(),
}).passthrough()

const githubCreatePrConfigSchema = githubConfigBaseSchema.extend({
  title: requiredString('title'),
  body: z.string().optional(),
  head: requiredString('head'),
  base: requiredString('base'),
  draft: z.union([z.boolean(), z.literal('true'), z.literal('false')]).optional(),
}).passthrough()

const githubListIssuesConfigSchema = githubConfigBaseSchema.extend({
  state: z.string().optional(),
  labels: z.string().optional(),
  sort: z.string().optional(),
  direction: z.string().optional(),
}).passthrough()

const sheetsReadRangeConfigSchema = z.object({
  apiKey: requiredString('apiKey'),
  spreadsheetId: requiredString('spreadsheetId'),
  sheetName: z.string().optional(),
  range: z.string().optional(),
}).passthrough()

const sheetsAppendRowConfigSchema = z.object({
  apiKey: requiredString('apiKey'),
  spreadsheetId: requiredString('spreadsheetId'),
  sheetName: z.string().optional(),
  rowData: requiredString('rowData'),
}).passthrough().superRefine((config, ctx) => {
  validateJsonString(config.rowData, 'rowData', ctx)
})

const aiChatCompletionConfigSchema = z.object({
  // Cloud providers need an API key; Ollama is local and does not. `apiKey` is
  // therefore optional at the schema level and validated in the refine step
  // below based on the selected provider.
  provider: z.enum(['openai', 'anthropic', 'ollama']).optional(),
  apiKey: z.string().optional(),
  baseUrl: z.string().optional(),
  model: z.string().optional(),
  systemPrompt: z.string().optional(),
  userMessage: requiredString('userMessage'),
  temperature: z.coerce.number().min(0, 'temperature must be at least 0').max(2, 'temperature must be at most 2').optional(),
  maxTokens: positiveInteger('maxTokens').optional(),
}).passthrough().superRefine((config, ctx) => {
  // Resolve provider the same way the executor does: explicit field wins,
  // otherwise sniff from the model name.
  const model = config.model ?? ''
  const provider =
    config.provider ?? (model.startsWith('claude-') ? 'anthropic' : 'openai')
  if (provider !== 'ollama' && !(config.apiKey && config.apiKey.trim())) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'apiKey is required for OpenAI and Anthropic providers',
      path: ['apiKey'],
    })
  }
})

const notionCreatePageConfigSchema = z.object({
  apiKey: requiredString('apiKey'),
  databaseId: requiredString('databaseId'),
  properties: z.string().optional(),
}).passthrough().superRefine((config, ctx) => {
  if (config.properties && config.properties.trim().length > 0) {
    validateJsonString(config.properties, 'properties', ctx, 'object')
  }
})

const notionQueryDatabaseConfigSchema = z.object({
  apiKey: requiredString('apiKey'),
  databaseId: requiredString('databaseId'),
  filter: z.string().optional(),
  sort: z.string().optional(),
  limit: positiveInteger('limit').optional(),
}).passthrough().superRefine((config, ctx) => {
  if (config.filter && config.filter.trim().length > 0) {
    validateJsonString(config.filter, 'filter', ctx, 'object')
  }
  if (config.sort && config.sort.trim().length > 0) {
    validateJsonString(config.sort, 'sort', ctx, 'array')
  }
})

const discordSendMessageConfigSchema = z.object({
  webhookUrl: validUrl('webhookUrl'),
  message: z.string().optional(),
  username: z.string().optional(),
  embedTitle: z.string().optional(),
  embedDescription: z.string().optional(),
  embedColor: z.string().optional(),
}).passthrough().superRefine((config, ctx) => {
  if (!config.message?.trim() && !config.embedTitle?.trim()) {
    addJsonIssue(ctx, ['message'], 'message or embedTitle is required')
  }
})

const telegramSendMessageConfigSchema = z.object({
  botToken: requiredString('botToken'),
  chatId: requiredString('chatId'),
  message: requiredString('message'),
  parseMode: z.string().optional(),
  disableNotification: z.boolean().optional(),
}).passthrough()

const teamsSendMessageConfigSchema = z.object({
  webhookUrl: validUrl('webhookUrl'),
  message: requiredString('message'),
  useAdaptiveCard: z.boolean().optional(),
  cardTitle: z.string().optional(),
}).passthrough()

const smsSendConfigSchema = z.object({
  accountSid: requiredString('accountSid'),
  authToken: requiredString('authToken'),
  from: requiredString('from'),
  to: requiredString('to'),
  message: requiredString('message'),
}).passthrough()

const pushNotificationConfigSchema = z.object({
  service: z.enum(['pushbullet', 'pushover']).optional().default('pushover'),
  apiKey: requiredString('apiKey'),
  title: z.string().optional(),
  message: requiredString('message'),
  userKey: z.string().optional(),
  priority: z.union([z.string(), z.number()]).optional(),
}).passthrough().superRefine((config, ctx) => {
  if (config.service === 'pushover' && !config.userKey?.trim()) {
    addJsonIssue(ctx, ['userKey'], 'userKey is required for pushover notifications')
  }
})

const s3UploadConfigSchema = z.object({
  region: z.string().optional(),
  bucket: requiredString('bucket'),
  key: requiredString('key'),
  filePath: requiredString('filePath'),
  contentType: z.string().optional(),
}).passthrough()

const s3DownloadConfigSchema = z.object({
  region: z.string().optional(),
  bucket: requiredString('bucket'),
  key: requiredString('key'),
  savePath: requiredString('savePath'),
}).passthrough()

const s3ListConfigSchema = z.object({
  region: z.string().optional(),
  bucket: requiredString('bucket'),
  prefix: z.string().optional(),
  maxKeys: positiveInteger('maxKeys').optional(),
}).passthrough()

const gdriveUploadConfigSchema = z.object({
  apiKey: requiredString('apiKey'),
  folderId: z.string().optional(),
  filePath: requiredString('filePath'),
  fileName: z.string().optional(),
  mimeType: z.string().optional(),
}).passthrough()

// Jev (TypeSafe) decision node. Questions are authored as an array (UI-friendly)
// and converted to Jev's object shape by the executor. apiKey/state carry
// {{secrets.*}} / {{expression}} templates at author time, so both are just
// required non-empty strings here.
const jevQuestionConfigSchema = z.object({
  key: requiredString('question key'),
  type: z.enum(['choice', 'noul', 'score']),
  instructions: requiredString('question instructions'),
  options: z.array(z.object({ value: z.string(), description: z.string().optional() })).optional(),
  levels: z.array(z.string()).optional(),
}).passthrough().superRefine((q, ctx) => {
  if (q.type === 'choice' && (q.options ?? []).filter((o) => o.value.trim()).length < 2) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['options'], message: `choice question "${q.key}" needs at least 2 options` })
  }
  if (q.type === 'score' && (q.levels ?? []).filter((l) => l.trim()).length < 2) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['levels'], message: `score question "${q.key}" needs at least 2 ordered levels` })
  }
})

const jevDecisionConfigSchema = z.object({
  apiKey: requiredString('apiKey'),
  model: z.string().optional(),
  endpoint: z.string().optional(),
  state: requiredString('state'),
  questions: z.array(jevQuestionConfigSchema).min(1, 'at least one question is required'),
}).passthrough()

export const workflowRuntimeConfigSchemas = {
  'open-program': openProgramConfigSchema,
  'open-url': openUrlConfigSchema,
  'run-script': runScriptConfigSchema,
  'run-cli': runCliConfigSchema,
  'docker-exec': dockerExecConfigSchema,
  'ssh-exec': sshExecConfigSchema,
  'ftp-transfer': ftpTransferConfigSchema,
  'http-request': httpRequestConfigSchema,
  'webhook-send': webhookSendConfigSchema,
  'read-file': readFileConfigSchema,
  'write-file': writeFileConfigSchema,
  'copy-file': copyFileConfigSchema,
  'delete-file': deleteFileConfigSchema,
  'move-file': moveFileConfigSchema,
  'list-files': listFilesConfigSchema,
  'zip-files': zipFilesConfigSchema,
  'upload-file': uploadFileConfigSchema,
  'download-file': downloadFileConfigSchema,
  'sql-query': sqlQueryConfigSchema,
  'csv-read': csvReadConfigSchema,
  'send-email': sendEmailConfigSchema,
  'git-command': gitCommandConfigSchema,
  'run-workflow': runWorkflowConfigSchema,
  'slack-send-message': slackSendMessageConfigSchema,
  'slack-upload-file': slackUploadFileConfigSchema,
  'github-create-issue': githubCreateIssueConfigSchema,
  'github-create-pr': githubCreatePrConfigSchema,
  'github-list-issues': githubListIssuesConfigSchema,
  'sheets-read-range': sheetsReadRangeConfigSchema,
  'sheets-append-row': sheetsAppendRowConfigSchema,
  'ai-chat-completion': aiChatCompletionConfigSchema,
  'jev-decision': jevDecisionConfigSchema,
  'notion-create-page': notionCreatePageConfigSchema,
  'notion-query-database': notionQueryDatabaseConfigSchema,
  'discord-send-message': discordSendMessageConfigSchema,
  'telegram-send-message': telegramSendMessageConfigSchema,
  'teams-send-message': teamsSendMessageConfigSchema,
  'sms-send': smsSendConfigSchema,
  'push-notification': pushNotificationConfigSchema,
  's3-upload': s3UploadConfigSchema,
  's3-download': s3DownloadConfigSchema,
  's3-list': s3ListConfigSchema,
  'gdrive-upload': gdriveUploadConfigSchema,
} as const

export type WorkflowRuntimeValidatedNodeType = keyof typeof workflowRuntimeConfigSchemas

const workflowExecuteRequestSchema = z.object({
  workflowId: requiredString('workflowId'),
})

const workflowTestNodeRequestSchema = z.object({
  workflowId: requiredString('workflowId'),
  nodeId: requiredString('nodeId'),
  pinnedData: z.record(z.unknown()).optional(),
})

export function validateWorkflowForExecution(workflow: unknown): Workflow {
  const result = workflowSchema.safeParse(workflow)
  if (!result.success) {
    throw new Error(`Invalid workflow payload: ${formatValidationError(result.error)}`)
  }

  return result.data
}

export function validateWorkflowExecuteRequest(workflowId: unknown): string {
  const result = workflowExecuteRequestSchema.safeParse({ workflowId })
  if (!result.success) {
    throw new Error(`Invalid workflow execute request: ${formatValidationError(result.error)}`)
  }

  return result.data.workflowId
}

export function validateWorkflowTestNodeRequest(input: unknown): {
  workflowId: string
  nodeId: string
  pinnedData?: Record<string, unknown>
} {
  const result = workflowTestNodeRequestSchema.safeParse(input)
  if (!result.success) {
    throw new Error(`Invalid workflow test-node request: ${formatValidationError(result.error)}`)
  }

  return result.data
}

export function validateWorkflowNodeConfigForExecution(
  nodeType: string,
  config: Record<string, unknown>,
): Record<string, unknown> {
  const schema = workflowRuntimeConfigSchemas[nodeType as WorkflowRuntimeValidatedNodeType]
  if (!schema) {
    return config
  }

  const result = schema.safeParse(config)
  if (!result.success) {
    throw new Error(`Invalid config for ${nodeType}: ${formatValidationError(result.error)}`)
  }

  // Keep what the schema does not know, so that a step can read all of its settings.
  return { ...config, ...result.data }
}
