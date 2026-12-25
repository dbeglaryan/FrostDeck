import { spawn } from 'child_process'
import { readFile } from 'fs/promises'
import * as path from 'path'
import { assertSafeWorkflowPath } from '../workflow-execution-guards'
import { shellMeta } from '../../utils/executor-meta'
import type { WorkflowExecutorResult } from './types'

const DEFAULT_NODE_TIMEOUT_MS = 30_000

export async function executeSlackSendMessage(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const token = String(config.token ?? '')
  const channel = String(config.channel ?? '')
  const message = String(config.message ?? '')
  const thread = config.thread ? String(config.thread) : undefined

  if (!token) throw new Error('Slack send message failed: no token configured')
  if (!channel) throw new Error('Slack send message failed: no channel configured')
  if (!message) throw new Error('Slack send message failed: no message configured')

  const body: Record<string, unknown> = { channel, text: message }
  if (thread) body.thread_ts = thread

  try {
    const response = await fetch('https://slack.com/api/chat.postMessage', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })

    const data = (await response.json()) as Record<string, unknown>

    if (!data.ok) {
      return {
        output: { ok: false, error: data.error ?? 'Unknown Slack API error' },
        activeHandle: undefined,
      }
    }

    return {
      output: { ok: true, ts: data.ts, channel: data.channel },
      activeHandle: undefined,
    }
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err)
    return {
      output: { ok: false, error: `Slack API request failed: ${errorMsg}` },
      activeHandle: undefined,
    }
  }
}

export async function executeSlackUploadFile(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const token = String(config.token ?? '')
  const channel = String(config.channel ?? '')
  const filePath = String(config.filePath ?? '')
  const title = config.title ? String(config.title) : undefined

  if (!token) throw new Error('Slack upload file failed: no token configured')
  if (!channel) throw new Error('Slack upload file failed: no channel configured')
  if (!filePath) throw new Error('Slack upload file failed: no file path configured')

  try {
    const safeFilePath = assertSafeWorkflowPath(filePath, 'Slack upload file path')
    const fileBuffer = await readFile(safeFilePath)
    const fileName = path.basename(safeFilePath)

    const boundary = `----FrostDeckBoundary${Date.now()}`
    const parts: Buffer[] = []

    parts.push(Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="channels"\r\n\r\n${channel}\r\n`,
    ))

    if (title) {
      parts.push(Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="title"\r\n\r\n${title}\r\n`,
      ))
    }

    parts.push(Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${fileName}"\r\nContent-Type: application/octet-stream\r\n\r\n`,
    ))
    parts.push(fileBuffer)
    parts.push(Buffer.from(`\r\n--${boundary}--\r\n`))

    const bodyBuffer = Buffer.concat(parts)

    const response = await fetch('https://slack.com/api/files.upload', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
      },
      body: bodyBuffer,
    })

    const data = (await response.json()) as Record<string, unknown>

    if (!data.ok) {
      return {
        output: { ok: false, error: data.error ?? 'Unknown Slack API error' },
        activeHandle: undefined,
      }
    }

    const file = data.file as Record<string, unknown> | undefined
    return {
      output: {
        ok: true,
        fileId: file?.id ?? null,
        permalink: file?.permalink ?? null,
      },
      activeHandle: undefined,
    }
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err)
    return {
      output: { ok: false, error: `Slack file upload failed: ${errorMsg}` },
      activeHandle: undefined,
    }
  }
}

export async function executeGithubCreateIssue(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const token = String(config.token ?? '')
  const owner = String(config.owner ?? '')
  const repo = String(config.repo ?? '')
  const title = String(config.title ?? '')
  const body = config.body ? String(config.body) : undefined
  const labelsStr = config.labels ? String(config.labels) : ''
  const assigneesStr = config.assignees ? String(config.assignees) : ''

  if (!token) throw new Error('GitHub create issue failed: no token configured')
  if (!owner || !repo) throw new Error('GitHub create issue failed: owner and repo are required')
  if (!title) throw new Error('GitHub create issue failed: no title configured')

  const payload: Record<string, unknown> = { title }
  if (body) payload.body = body
  if (labelsStr) payload.labels = labelsStr.split(',').map((l) => l.trim()).filter(Boolean)
  if (assigneesStr) payload.assignees = assigneesStr.split(',').map((a) => a.trim()).filter(Boolean)

  try {
    const response = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues`,
      {
        method: 'POST',
        headers: {
          'Authorization': `token ${token}`,
          'Accept': 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'User-Agent': 'FrostDeck',
        },
        body: JSON.stringify(payload),
      },
    )

    const data = (await response.json()) as Record<string, unknown>

    if (!response.ok) {
      return {
        output: {
          error: true,
          status: response.status,
          message: data.message ?? response.statusText,
        },
        activeHandle: undefined,
      }
    }

    return {
      output: {
        id: data.id,
        number: data.number,
        url: data.html_url,
        title: data.title,
      },
      activeHandle: undefined,
    }
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err)
    return {
      output: { error: true, message: `GitHub API request failed: ${errorMsg}` },
      activeHandle: undefined,
    }
  }
}

export async function executeGithubCreatePr(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const token = String(config.token ?? '')
  const owner = String(config.owner ?? '')
  const repo = String(config.repo ?? '')
  const title = String(config.title ?? '')
  const body = config.body ? String(config.body) : undefined
  const head = String(config.head ?? '')
  const base = String(config.base ?? '')
  const draft = config.draft === true || config.draft === 'true'

  if (!token) throw new Error('GitHub create PR failed: no token configured')
  if (!owner || !repo) throw new Error('GitHub create PR failed: owner and repo are required')
  if (!title) throw new Error('GitHub create PR failed: no title configured')
  if (!head || !base) throw new Error('GitHub create PR failed: head and base branches are required')

  const payload: Record<string, unknown> = { title, head, base, draft }
  if (body) payload.body = body

  try {
    const response = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls`,
      {
        method: 'POST',
        headers: {
          'Authorization': `token ${token}`,
          'Accept': 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'User-Agent': 'FrostDeck',
        },
        body: JSON.stringify(payload),
      },
    )

    const data = (await response.json()) as Record<string, unknown>

    if (!response.ok) {
      return {
        output: {
          error: true,
          status: response.status,
          message: data.message ?? response.statusText,
        },
        activeHandle: undefined,
      }
    }

    return {
      output: {
        id: data.id,
        number: data.number,
        url: data.html_url,
        mergeable: data.mergeable ?? null,
      },
      activeHandle: undefined,
    }
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err)
    return {
      output: { error: true, message: `GitHub API request failed: ${errorMsg}` },
      activeHandle: undefined,
    }
  }
}

export async function executeGithubListIssues(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const token = String(config.token ?? '')
  const owner = String(config.owner ?? '')
  const repo = String(config.repo ?? '')
  const state = String(config.state ?? 'open')
  const labels = config.labels ? String(config.labels) : ''
  const sort = String(config.sort ?? 'created')
  const direction = String(config.direction ?? 'desc')

  if (!token) throw new Error('GitHub list issues failed: no token configured')
  if (!owner || !repo) throw new Error('GitHub list issues failed: owner and repo are required')

  const params = new URLSearchParams({ state, sort, direction })
  if (labels) params.set('labels', labels)
  if (config.perPage) params.set('per_page', String(config.perPage))

  try {
    const response = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues?${params.toString()}`,
      {
        method: 'GET',
        headers: {
          'Authorization': `token ${token}`,
          'Accept': 'application/vnd.github+json',
          'User-Agent': 'FrostDeck',
        },
      },
    )

    const data = await response.json()

    if (!response.ok) {
      const errData = data as Record<string, unknown>
      return {
        output: {
          error: true,
          status: response.status,
          message: errData.message ?? response.statusText,
        },
        activeHandle: undefined,
      }
    }

    const issues = Array.isArray(data)
      ? data.map((issue: Record<string, unknown>) => ({
          id: issue.id,
          number: issue.number,
          title: issue.title,
          state: issue.state,
          url: issue.html_url,
          user: (issue.user as Record<string, unknown>)?.login ?? null,
          labels: Array.isArray(issue.labels)
            ? issue.labels.map((l: Record<string, unknown>) => l.name)
            : [],
          created_at: issue.created_at,
        }))
      : []

    return {
      output: { issues, count: issues.length },
      activeHandle: undefined,
    }
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err)
    return {
      output: { error: true, message: `GitHub API request failed: ${errorMsg}` },
      activeHandle: undefined,
    }
  }
}

export async function executeSheetsReadRange(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const apiKey = String(config.apiKey ?? '')
  const spreadsheetId = String(config.spreadsheetId ?? '')
  const sheetName = String(config.sheetName ?? 'Sheet1')
  const range = String(config.range ?? 'A1:Z100')

  if (!apiKey) throw new Error('Sheets read range failed: no API key configured')
  if (!spreadsheetId) throw new Error('Sheets read range failed: no spreadsheet ID configured')

  const rangeParam = `${sheetName}!${range}`
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(rangeParam)}?key=${encodeURIComponent(apiKey)}`

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { 'Accept': 'application/json' },
    })

    const data = (await response.json()) as Record<string, unknown>

    if (!response.ok) {
      const errInfo = data.error as Record<string, unknown> | undefined
      return {
        output: {
          error: true,
          status: response.status,
          message: errInfo?.message ?? response.statusText,
        },
        activeHandle: undefined,
      }
    }

    const values = data.values as unknown[][] ?? []
    return {
      output: {
        values,
        rowCount: values.length,
        range: data.range ?? rangeParam,
      },
      activeHandle: undefined,
    }
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err)
    return {
      output: { error: true, message: `Google Sheets API request failed: ${errorMsg}` },
      activeHandle: undefined,
    }
  }
}

export async function executeSheetsAppendRow(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const apiKey = String(config.apiKey ?? '')
  const spreadsheetId = String(config.spreadsheetId ?? '')
  const sheetName = String(config.sheetName ?? 'Sheet1')
  const rowData = String(config.rowData ?? '[]')

  if (!apiKey) throw new Error('Sheets append row failed: no API key configured')
  if (!spreadsheetId) throw new Error('Sheets append row failed: no spreadsheet ID configured')

  let parsedRow: unknown[]
  try {
    parsedRow = JSON.parse(rowData)
    if (!Array.isArray(parsedRow)) {
      parsedRow = [parsedRow]
    }
  } catch {
    throw new Error(`Sheets append row failed: invalid rowData JSON: ${rowData}`)
  }

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(sheetName)}:append?valueInputOption=RAW&key=${encodeURIComponent(apiKey)}`

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({ values: [parsedRow] }),
    })

    const data = (await response.json()) as Record<string, unknown>

    if (!response.ok) {
      const errInfo = data.error as Record<string, unknown> | undefined
      return {
        output: {
          error: true,
          status: response.status,
          message: errInfo?.message ?? response.statusText,
        },
        activeHandle: undefined,
      }
    }

    const updates = data.updates as Record<string, unknown> | undefined
    return {
      output: {
        updatedRange: updates?.updatedRange ?? null,
        updatedRows: updates?.updatedRows ?? null,
      },
      activeHandle: undefined,
    }
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err)
    return {
      output: { error: true, message: `Google Sheets API request failed: ${errorMsg}` },
      activeHandle: undefined,
    }
  }
}

export async function executeAiChatCompletion(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  // Direct fetch implementation — avoids requiring the Electron-specific
  // llm-client module (which pulls in secrets-vault) so this executor stays
  // testable in any Node/Vitest environment. Per-node apiKey is mandatory
  // for cloud providers; Ollama is local and needs no key.
  //
  // Providers supported:
  //   • openai    — https://api.openai.com/v1/chat/completions
  //   • anthropic — https://api.anthropic.com/v1/messages
  //   • ollama    — ${baseUrl}/api/chat  (default http://localhost:11434)
  //
  // Provider selection: explicit `provider` field wins. When absent, fall back
  // to model-name sniffing (`claude-*` → anthropic, otherwise → openai) so
  // existing workflows keep working without migration.

  const model = String(config.model ?? 'gpt-4o-mini')
  const systemPrompt = config.systemPrompt ? String(config.systemPrompt) : undefined
  const userMessage = String(config.userMessage ?? '')
  const temperature = config.temperature !== undefined ? Number(config.temperature) : 0.7
  const maxTokens = config.maxTokens !== undefined ? Number(config.maxTokens) : 1024
  const apiKey = String(config.apiKey ?? '').trim()
  const baseUrl = String(config.baseUrl ?? '').trim() || 'http://localhost:11434'

  const rawProvider = String(config.provider ?? '').trim().toLowerCase()
  const provider: 'openai' | 'anthropic' | 'ollama' =
    rawProvider === 'openai' || rawProvider === 'anthropic' || rawProvider === 'ollama'
      ? rawProvider
      : model.startsWith('claude-')
        ? 'anthropic'
        : 'openai'

  if (!userMessage) throw new Error('AI chat completion failed: no user message configured')

  // Build provider-specific request --------------------------------------------
  let url: string
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  let requestBody: unknown

  if (provider === 'anthropic') {
    if (!apiKey) throw new Error('AI chat completion failed: no Anthropic API key configured')
    url = 'https://api.anthropic.com/v1/messages'
    headers['x-api-key'] = apiKey
    headers['anthropic-version'] = '2023-06-01'
    requestBody = {
      model,
      messages: [{ role: 'user', content: userMessage }],
      ...(systemPrompt ? { system: systemPrompt } : {}),
      max_tokens: maxTokens,
      temperature,
    }
  } else if (provider === 'ollama') {
    // Ollama is local — no auth required.
    url = `${baseUrl.replace(/\/+$/, '')}/api/chat`
    const messages: Array<{ role: string; content: string }> = []
    if (systemPrompt) messages.push({ role: 'system', content: systemPrompt })
    messages.push({ role: 'user', content: userMessage })
    requestBody = {
      model,
      messages,
      stream: false,
      options: { temperature, num_predict: maxTokens },
    }
  } else {
    // openai
    if (!apiKey) throw new Error('AI chat completion failed: no OpenAI API key configured')
    url = 'https://api.openai.com/v1/chat/completions'
    headers['Authorization'] = `Bearer ${apiKey}`
    const messages: Array<{ role: string; content: string }> = []
    if (systemPrompt) messages.push({ role: 'system', content: systemPrompt })
    messages.push({ role: 'user', content: userMessage })
    requestBody = { model, messages, temperature, max_tokens: maxTokens }
  }

  // Execute --------------------------------------------------------------------
  try {
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(requestBody) })

    if (!res.ok) {
      const errText = await res.text().catch(() => '')
      const hint =
        provider === 'ollama' && res.status === 404
          ? `, is the model "${model}" pulled? Run: ollama pull ${model}`
          : ''
      throw new Error(`AI API error ${res.status}: ${errText.slice(0, 400)}${hint}`)
    }

    if (provider === 'anthropic') {
      type AnthropicBody = { content?: Array<{ text: string }>; usage?: { input_tokens?: number; output_tokens?: number }; model?: string; stop_reason?: string }
      const body = (await res.json()) as AnthropicBody
      const content = body.content?.[0]?.text ?? ''
      return {
        output: {
          content,
          model: body.model ?? model,
          tokens: (body.usage?.input_tokens ?? 0) + (body.usage?.output_tokens ?? 0) || null,
          promptTokens: body.usage?.input_tokens ?? null,
          completionTokens: body.usage?.output_tokens ?? null,
          finishReason: body.stop_reason ?? null,
          provider,
        },
        activeHandle: undefined,
      }
    }

    if (provider === 'ollama') {
      type OllamaBody = {
        message?: { content?: string }
        model?: string
        prompt_eval_count?: number
        eval_count?: number
        done_reason?: string
      }
      const body = (await res.json()) as OllamaBody
      const content = body.message?.content ?? ''
      const promptTokens = body.prompt_eval_count ?? null
      const completionTokens = body.eval_count ?? null
      return {
        output: {
          content,
          model: body.model ?? model,
          tokens:
            promptTokens !== null || completionTokens !== null
              ? (promptTokens ?? 0) + (completionTokens ?? 0)
              : null,
          promptTokens,
          completionTokens,
          finishReason: body.done_reason ?? null,
          provider,
        },
        activeHandle: undefined,
      }
    }

    // openai
    type OpenAiBody = { choices?: Array<{ message: { content: string }; finish_reason?: string }>; usage?: { total_tokens?: number; prompt_tokens?: number; completion_tokens?: number }; model?: string }
    const body = (await res.json()) as OpenAiBody
    const content = body.choices?.[0]?.message?.content ?? ''
    const finishReason = body.choices?.[0]?.finish_reason ?? null
    return {
      output: {
        content,
        model: body.model ?? model,
        tokens: body.usage?.total_tokens ?? null,
        promptTokens: body.usage?.prompt_tokens ?? null,
        completionTokens: body.usage?.completion_tokens ?? null,
        finishReason,
        provider,
      },
      activeHandle: undefined,
    }
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err)
    return {
      output: { error: true, message: `AI chat completion request failed: ${errorMsg}` },
      activeHandle: undefined,
    }
  }
}

export async function executeNotionCreatePage(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const apiKey = String(config.apiKey ?? '')
  const databaseId = String(config.databaseId ?? '')
  const propertiesStr = String(config.properties ?? '{}')

  if (!apiKey) throw new Error('Notion create page failed: no API key configured')
  if (!databaseId) throw new Error('Notion create page failed: no database ID configured')

  let properties: Record<string, unknown>
  try {
    properties = JSON.parse(propertiesStr)
  } catch {
    throw new Error(`Notion create page failed: invalid properties JSON: ${propertiesStr}`)
  }

  try {
    const response = await fetch('https://api.notion.com/v1/pages', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        parent: { database_id: databaseId },
        properties,
      }),
    })

    const data = (await response.json()) as Record<string, unknown>

    if (!response.ok) {
      return {
        output: {
          error: true,
          status: response.status,
          message: data.message ?? response.statusText,
          code: data.code ?? null,
        },
        activeHandle: undefined,
      }
    }

    return {
      output: {
        id: data.id,
        url: data.url,
        created: data.created_time,
      },
      activeHandle: undefined,
    }
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err)
    return {
      output: { error: true, message: `Notion API request failed: ${errorMsg}` },
      activeHandle: undefined,
    }
  }
}

export async function executeNotionQueryDatabase(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const apiKey = String(config.apiKey ?? '')
  const databaseId = String(config.databaseId ?? '')
  const filterStr = config.filter ? String(config.filter) : ''
  const sortStr = config.sort ? String(config.sort) : ''
  const limit = config.limit ? Number(config.limit) : 100

  if (!apiKey) throw new Error('Notion query database failed: no API key configured')
  if (!databaseId) throw new Error('Notion query database failed: no database ID configured')

  const payload: Record<string, unknown> = { page_size: Math.min(limit, 100) }

  if (filterStr) {
    try {
      payload.filter = JSON.parse(filterStr)
    } catch {
      throw new Error(`Notion query database failed: invalid filter JSON: ${filterStr}`)
    }
  }

  if (sortStr) {
    try {
      payload.sorts = JSON.parse(sortStr)
    } catch {
      throw new Error(`Notion query database failed: invalid sort JSON: ${sortStr}`)
    }
  }

  try {
    const response = await fetch(
      `https://api.notion.com/v1/databases/${encodeURIComponent(databaseId)}/query`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Notion-Version': '2022-06-28',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      },
    )

    const data = (await response.json()) as Record<string, unknown>

    if (!response.ok) {
      return {
        output: {
          error: true,
          status: response.status,
          message: data.message ?? response.statusText,
          code: data.code ?? null,
        },
        activeHandle: undefined,
      }
    }

    const results = data.results as unknown[] ?? []
    return {
      output: {
        results,
        count: results.length,
        hasMore: data.has_more ?? false,
      },
      activeHandle: undefined,
    }
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err)
    return {
      output: { error: true, message: `Notion API request failed: ${errorMsg}` },
      activeHandle: undefined,
    }
  }
}

export async function executeGitCommand(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const action = String(config.action ?? 'status')
  const repoPath = assertSafeWorkflowPath(String(config.repoPath ?? '.'), 'Git repository path')
  const branch = config.branch ? String(config.branch) : undefined
  const message = config.message ? String(config.message) : undefined
  const remote = config.remote ? String(config.remote) : 'origin'

  let args: string[]

  switch (action) {
    case 'status':
      args = ['-C', repoPath, 'status', '--porcelain']
      break
    case 'pull':
      args = ['-C', repoPath, 'pull', remote]
      if (branch) args.push(branch)
      break
    case 'push':
      args = ['-C', repoPath, 'push', remote]
      if (branch) args.push(branch)
      break
    case 'commit':
      if (!message) throw new Error('Git commit failed: no commit message configured')
      args = ['-C', repoPath, 'commit', '-m', message]
      break
    case 'checkout':
      if (!branch) throw new Error('Git checkout failed: no branch configured')
      args = ['-C', repoPath, 'checkout', branch]
      break
    case 'branch':
      args = ['-C', repoPath, 'branch']
      break
    case 'log':
      args = ['-C', repoPath, 'log', '--oneline', '-20']
      break
    case 'diff':
      args = ['-C', repoPath, 'diff']
      break
    default:
      throw new Error(`Git command failed: unknown action "${action}"`)
  }

  const startedAt = Date.now()
  return new Promise((resolve, reject) => {
    const child = spawn('git', args, {
      shell: false,
      windowsHide: true,
      timeout: DEFAULT_NODE_TIMEOUT_MS,
    })

    let stdout = ''
    let stderr = ''

    child.stdout?.on('data', (data: Buffer) => {
      stdout += data.toString()
    })

    child.stderr?.on('data', (data: Buffer) => {
      stderr += data.toString()
    })

    child.on('error', (err) => {
      reject(new Error(`Git command failed: ${err.message}`))
    })

    child.on('close', (code) => {
      const fullCommand = ['git', ...args].join(' ')
      const meta = shellMeta('git-command', code, stdout, stderr, fullCommand, { startedAt })
      const output: Record<string, unknown> = {
        ...meta,
        // Legacy fields retained for back-compat.
        output: stdout.trim(),
        exitCode: code ?? 0,
        action,
      }

      if (action === 'branch') {
        const currentLine = stdout.split('\n').find((l) => l.startsWith('*'))
        output.branch = currentLine ? currentLine.slice(2).trim() : null
      }

      if (action === 'status') {
        output.status = stdout.trim() === '' ? 'clean' : 'dirty'
      }

      if (code !== 0 && code !== null) {
        output.error = stderr.trim() || `Git exited with code ${code}`
      }

      resolve({ output, activeHandle: undefined })
    })
  })
}

// ---------------------------------------------------------------------------
// Slack extensions
// ---------------------------------------------------------------------------

export async function executeSlackUpdateMessage(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const token = String(config.token ?? '')
  const channel = String(config.channel ?? '')
  const ts = String(config.ts ?? '')
  const text = String(config.text ?? '')
  if (!token) throw new Error('Slack update message failed: no token configured')
  if (!channel) throw new Error('Slack update message failed: no channel configured')
  if (!ts) throw new Error('Slack update message failed: no ts (message timestamp) configured')
  if (!text) throw new Error('Slack update message failed: no text configured')
  try {
    const response = await fetch('https://slack.com/api/chat.update', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel, ts, text }),
    })
    const data = (await response.json()) as Record<string, unknown>
    if (!data.ok) return { output: { ok: false, error: data.error ?? 'Unknown Slack API error' }, activeHandle: undefined }
    return { output: { ok: true, ts: data.ts, channel: data.channel, text: data.text }, activeHandle: undefined }
  } catch (err) {
    return { output: { ok: false, error: `Slack API request failed: ${err instanceof Error ? err.message : String(err)}` }, activeHandle: undefined }
  }
}

export async function executeSlackAddReaction(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const token = String(config.token ?? '')
  const channel = String(config.channel ?? '')
  const ts = String(config.ts ?? '')
  const emoji = String(config.emoji ?? '').replace(/^:|:$/g, '')
  if (!token) throw new Error('Slack add reaction failed: no token configured')
  if (!channel) throw new Error('Slack add reaction failed: no channel configured')
  if (!ts) throw new Error('Slack add reaction failed: no ts (message timestamp) configured')
  if (!emoji) throw new Error('Slack add reaction failed: no emoji configured')
  try {
    const response = await fetch('https://slack.com/api/reactions.add', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel, timestamp: ts, name: emoji }),
    })
    const data = (await response.json()) as Record<string, unknown>
    if (!data.ok) return { output: { ok: false, error: data.error ?? 'Unknown Slack API error' }, activeHandle: undefined }
    return { output: { ok: true, emoji }, activeHandle: undefined }
  } catch (err) {
    return { output: { ok: false, error: `Slack API request failed: ${err instanceof Error ? err.message : String(err)}` }, activeHandle: undefined }
  }
}

export async function executeSlackBlockMessage(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const token = String(config.token ?? '')
  const channel = String(config.channel ?? '')
  const blocksRaw = String(config.blocks ?? '')
  const textFallback = String(config.text ?? '')
  if (!token) throw new Error('Slack block message failed: no token configured')
  if (!channel) throw new Error('Slack block message failed: no channel configured')
  if (!blocksRaw.trim()) throw new Error('Slack block message failed: no blocks configured')
  let blocks: unknown
  try {
    blocks = JSON.parse(blocksRaw)
  } catch (err) {
    throw new Error(`Slack block message failed: invalid blocks JSON: ${err instanceof Error ? err.message : String(err)}`)
  }
  try {
    const response = await fetch('https://slack.com/api/chat.postMessage', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel, blocks, text: textFallback || 'Message from FrostDeck' }),
    })
    const data = (await response.json()) as Record<string, unknown>
    if (!data.ok) return { output: { ok: false, error: data.error ?? 'Unknown Slack API error' }, activeHandle: undefined }
    return { output: { ok: true, ts: data.ts, channel: data.channel }, activeHandle: undefined }
  } catch (err) {
    return { output: { ok: false, error: `Slack API request failed: ${err instanceof Error ? err.message : String(err)}` }, activeHandle: undefined }
  }
}

// ---------------------------------------------------------------------------
// GitHub extensions
// ---------------------------------------------------------------------------

export async function executeGithubCommentIssue(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const token = String(config.token ?? '')
  const owner = String(config.owner ?? '')
  const repo = String(config.repo ?? '')
  const issueNumber = Number(config.issueNumber ?? 0)
  const body = String(config.body ?? '')
  if (!token) throw new Error('GitHub comment issue failed: no token configured')
  if (!owner || !repo) throw new Error('GitHub comment issue failed: owner and repo are required')
  if (!issueNumber) throw new Error('GitHub comment issue failed: issueNumber is required')
  if (!body) throw new Error('GitHub comment issue failed: body is required')
  try {
    const response = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues/${issueNumber}/comments`,
      {
        method: 'POST',
        headers: {
          'Authorization': `token ${token}`,
          'Accept': 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'User-Agent': 'FrostDeck',
        },
        body: JSON.stringify({ body }),
      },
    )
    const data = (await response.json()) as Record<string, unknown>
    if (!response.ok) {
      return {
        output: { error: true, status: response.status, message: data.message ?? response.statusText },
        activeHandle: undefined,
      }
    }
    return {
      output: {
        id: data.id,
        url: data.html_url,
        body: data.body,
        createdAt: data.created_at,
      },
      activeHandle: undefined,
    }
  } catch (err) {
    return {
      output: { error: true, message: `GitHub API request failed: ${err instanceof Error ? err.message : String(err)}` },
      activeHandle: undefined,
    }
  }
}

export async function executeGithubCloseIssue(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const token = String(config.token ?? '')
  const owner = String(config.owner ?? '')
  const repo = String(config.repo ?? '')
  const issueNumber = Number(config.issueNumber ?? 0)
  const reason = String(config.reason ?? 'completed')
  if (!token) throw new Error('GitHub close issue failed: no token configured')
  if (!owner || !repo) throw new Error('GitHub close issue failed: owner and repo are required')
  if (!issueNumber) throw new Error('GitHub close issue failed: issueNumber is required')
  try {
    const payload: Record<string, unknown> = { state: 'closed' }
    if (reason === 'completed' || reason === 'not_planned') payload.state_reason = reason
    const response = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues/${issueNumber}`,
      {
        method: 'PATCH',
        headers: {
          'Authorization': `token ${token}`,
          'Accept': 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'User-Agent': 'FrostDeck',
        },
        body: JSON.stringify(payload),
      },
    )
    const data = (await response.json()) as Record<string, unknown>
    if (!response.ok) {
      return {
        output: { error: true, status: response.status, message: data.message ?? response.statusText },
        activeHandle: undefined,
      }
    }
    return {
      output: {
        id: data.id,
        number: data.number,
        state: data.state,
        url: data.html_url,
      },
      activeHandle: undefined,
    }
  } catch (err) {
    return {
      output: { error: true, message: `GitHub API request failed: ${err instanceof Error ? err.message : String(err)}` },
      activeHandle: undefined,
    }
  }
}

export async function executeGithubMergePr(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const token = String(config.token ?? '')
  const owner = String(config.owner ?? '')
  const repo = String(config.repo ?? '')
  const prNumber = Number(config.prNumber ?? 0)
  const method = String(config.method ?? 'merge')
  const commitTitle = config.commitTitle ? String(config.commitTitle) : undefined
  const commitMessage = config.commitMessage ? String(config.commitMessage) : undefined
  if (!token) throw new Error('GitHub merge PR failed: no token configured')
  if (!owner || !repo) throw new Error('GitHub merge PR failed: owner and repo are required')
  if (!prNumber) throw new Error('GitHub merge PR failed: prNumber is required')
  try {
    const payload: Record<string, unknown> = { merge_method: method }
    if (commitTitle) payload.commit_title = commitTitle
    if (commitMessage) payload.commit_message = commitMessage
    const response = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${prNumber}/merge`,
      {
        method: 'PUT',
        headers: {
          'Authorization': `token ${token}`,
          'Accept': 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'User-Agent': 'FrostDeck',
        },
        body: JSON.stringify(payload),
      },
    )
    const data = (await response.json()) as Record<string, unknown>
    if (!response.ok) {
      return {
        output: { error: true, status: response.status, message: data.message ?? response.statusText, merged: false },
        activeHandle: undefined,
      }
    }
    return {
      output: {
        sha: data.sha,
        merged: data.merged,
        message: data.message,
      },
      activeHandle: undefined,
    }
  } catch (err) {
    return {
      output: { error: true, message: `GitHub API request failed: ${err instanceof Error ? err.message : String(err)}`, merged: false },
      activeHandle: undefined,
    }
  }
}

// ---------------------------------------------------------------------------
// Notion extensions
// ---------------------------------------------------------------------------

export async function executeNotionAppendBlocks(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const token = String(config.token ?? '')
  const pageId = String(config.pageId ?? '')
  const blocksRaw = String(config.blocks ?? '')
  if (!token) throw new Error('Notion append blocks failed: no token configured')
  if (!pageId) throw new Error('Notion append blocks failed: pageId is required')
  if (!blocksRaw.trim()) throw new Error('Notion append blocks failed: blocks JSON is required')
  let children: unknown
  try {
    children = JSON.parse(blocksRaw)
  } catch (err) {
    throw new Error(`Notion append blocks failed: invalid blocks JSON: ${err instanceof Error ? err.message : String(err)}`)
  }
  try {
    const response = await fetch(`https://api.notion.com/v1/blocks/${pageId}/children`, {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ children }),
    })
    const data = (await response.json()) as Record<string, unknown>
    if (!response.ok) {
      return {
        output: { error: true, status: response.status, message: data.message ?? response.statusText },
        activeHandle: undefined,
      }
    }
    const results = (data.results as Array<{ id?: string; type?: string }> | undefined) ?? []
    return {
      output: {
        results: results.map((r) => ({ id: r.id, type: r.type })),
        appendedCount: results.length,
      },
      activeHandle: undefined,
    }
  } catch (err) {
    return {
      output: { error: true, message: `Notion API request failed: ${err instanceof Error ? err.message : String(err)}` },
      activeHandle: undefined,
    }
  }
}

export async function executeNotionUpdatePage(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const token = String(config.token ?? '')
  const pageId = String(config.pageId ?? '')
  const propertiesRaw = String(config.properties ?? '')
  if (!token) throw new Error('Notion update page failed: no token configured')
  if (!pageId) throw new Error('Notion update page failed: pageId is required')
  if (!propertiesRaw.trim()) throw new Error('Notion update page failed: properties JSON is required')
  let properties: unknown
  try {
    properties = JSON.parse(propertiesRaw)
  } catch (err) {
    throw new Error(`Notion update page failed: invalid properties JSON: ${err instanceof Error ? err.message : String(err)}`)
  }
  try {
    const response = await fetch(`https://api.notion.com/v1/pages/${pageId}`, {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ properties }),
    })
    const data = (await response.json()) as Record<string, unknown>
    if (!response.ok) {
      return {
        output: { error: true, status: response.status, message: data.message ?? response.statusText },
        activeHandle: undefined,
      }
    }
    return {
      output: {
        id: data.id,
        url: data.url,
        lastEditedAt: data.last_edited_time,
      },
      activeHandle: undefined,
    }
  } catch (err) {
    return {
      output: { error: true, message: `Notion API request failed: ${err instanceof Error ? err.message : String(err)}` },
      activeHandle: undefined,
    }
  }
}
