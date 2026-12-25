// ---------------------------------------------------------------------------
// FrostDeck  -  API Integration node config forms (placeholders)
// (slack, github, sheets, ai-chat, notion)
// ---------------------------------------------------------------------------

import { useState, useEffect, useMemo } from 'react'
import {
  Input,
  Button,
  Switch,
  Slider,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,

} from '@/components/ui'
import { ExpressionInput } from '@/components/workflow/ExpressionInput'
import { ExpressionTextarea } from '@/components/workflow/ExpressionTextarea'
import { CredentialSelector } from '@/components/workflow/shared/CredentialSelector'
import { ResolutionPreview } from '@/components/workflow/ResolutionPreview'
import { useLivePreview } from '@/hooks/useLivePreview'
import { parseGithubUrl, parseNotionUrl } from '@/lib/url-parsers'
import {
  MessageSquare,
  MessageCircle as MessageCircleIcon,
  Upload,
  GitPullRequest,
  ListTodo,
  Table,
  Plus as PlusIcon,
  Brain,
  BookOpen,
  Search,
  X,
  X as XIcon,
} from 'lucide-react'
import { ServiceBanner } from '@/components/workflow/shared/ServiceBanner'

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

// ---------------------------------------------------------------------------
// Reusable: API key field with secrets hint
// ---------------------------------------------------------------------------

function ApiKeyField({
  label,
  value,
  onChange,
  placeholder,
  helpText,
  oauthProvider,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder: string
  helpText: string
  oauthProvider?: 'slack' | 'github' | 'google' | 'notion'
}) {
  // Extract a suggested key name from the placeholder
  const suggestedKey = placeholder
    .replace(/.*\{\{secrets\./, '')
    .replace(/\}\}.*/, '')
    .replace(/[^A-Z0-9_]/gi, '')
    .toUpperCase()

  return (
    <CredentialSelector
      label={label}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      serviceHint={helpText}
      suggestedKeyName={suggestedKey || undefined}
      oauthProvider={oauthProvider}
    />
  )
}

// ---------------------------------------------------------------------------
// Reusable: Test connection button (placeholder)
// ---------------------------------------------------------------------------

// TestConnectionButton removed — was a non-functional placeholder.
// Real test functionality will be added when API integrations have
// proper handlers with credential validation.

// ---------------------------------------------------------------------------
// Reusable: Preview box
// ---------------------------------------------------------------------------

function PreviewBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-control bg-frost border border-edge px-3 py-2">
      <div className="text-small text-text-3 font-mono break-all">
        {children}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Reusable: GitHub URL paste field (auto-fills owner/repo/issueNumber/prNumber)
// ---------------------------------------------------------------------------

function GithubUrlPasteField({
  onResolved,
}: {
  onResolved: (parts: { owner: string; repo: string; issueNumber?: number; prNumber?: number }) => void
}) {
  const [urlPaste, setUrlPaste] = useState('')
  const { status, result } = useLivePreview(
    urlPaste,
    (raw) => parseGithubUrl(raw),
    { debounceMs: 250 },
  )

  useEffect(() => {
    if (result?.owner && result?.repo) {
      onResolved({
        owner: result.owner,
        repo: result.repo,
        issueNumber: result.issueNumber,
        prNumber: result.prNumber,
      })
    }

  }, [result])

  return (
    <div className="flex flex-col gap-1">
      <ExpressionInput
        label="Paste URL or owner/repo"
        value={urlPaste}
        onChange={(e) => setUrlPaste(e.target.value)}
        placeholder="https://github.com/owner/repo/issues/42 or owner/repo"
        className="font-mono text-note"
      />
      <ResolutionPreview
        status={status}
        result={result}
        formatResult={(r) => {
          const base = `${r.owner}/${r.repo}`
          if (r.issueNumber) return `${base} #${r.issueNumber}`
          if (r.prNumber) return `${base} PR #${r.prNumber}`
          return base
        }}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Reusable: Notion URL paste field (auto-fills pageId or databaseId)
// ---------------------------------------------------------------------------

function NotionUrlPasteField({
  onResolved,
}: {
  onResolved: (parts: { pageId?: string; databaseId?: string }) => void
}) {
  const [urlPaste, setUrlPaste] = useState('')
  const { status, result } = useLivePreview(
    urlPaste,
    (raw) => parseNotionUrl(raw),
    { debounceMs: 250 },
  )

  useEffect(() => {
    if (result?.pageId || result?.databaseId) {
      onResolved({ pageId: result.pageId, databaseId: result.databaseId })
    }

  }, [result])

  return (
    <div className="flex flex-col gap-1">
      <ExpressionInput
        label="Paste Notion URL or ID"
        value={urlPaste}
        onChange={(e) => setUrlPaste(e.target.value)}
        placeholder="https://notion.so/... or a 32-char hex ID"
        className="font-mono text-note"
      />
      <ResolutionPreview
        status={status}
        result={result}
        formatResult={(r) => {
          if (r.databaseId) return `database: ${r.databaseId.slice(0, 12)}...`
          if (r.pageId) return `page: ${r.pageId.slice(0, 12)}...`
          return ''
        }}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Service color constants
// ---------------------------------------------------------------------------

const SERVICE_COLORS = {
  slack: 'var(--fr-text-2)',
  github: 'var(--fr-text-2)',
  sheets: 'var(--fr-text-2)',
  openai: 'var(--fr-text-2)',
  notion: 'var(--fr-text-2)',
}

// ---------------------------------------------------------------------------
// 1. SlackSendMessageConfig
// ---------------------------------------------------------------------------

export function SlackSendMessageConfig({ config, onChange }: ConfigProps) {
  const token = (config.token as string) ?? ''
  const channel = (config.channel as string) ?? ''
  const message = (config.message as string) ?? ''
  const threadTs = (config.threadTs as string) ?? ''
  const useThread = (config.useThread as boolean) ?? false

  return (
    <div className="flex flex-col gap-4">
      <ServiceBanner
        icon={MessageSquare}
        service="Slack - Send Message"
        description="Post a message to a Slack channel"
      />

      <ApiKeyField
        label="Bot token"
        value={token}
        onChange={(v) => onChange('token', v)}
        placeholder="Use {{secrets.SLACK_TOKEN}}"
        helpText="Create a Slack App at api.slack.com/apps and add chat:write scope"
        oauthProvider="slack"
      />

      <ExpressionInput
        label="Channel"
        value={channel}
        onChange={(e) => onChange('channel', e.target.value)}
        placeholder="#general, C01234ABCDE, or {{channel}}"
      />

      <ExpressionTextarea
        label="Message"
        value={message}
        onChange={(e) => onChange('message', e.target.value)}
        placeholder="Hello from FrostDeck! {{variable}}"
        className="min-h-[80px]"
        autoResize
      />

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div className="flex flex-col">
            <span className="text-note font-medium text-text-2">
              Reply in thread
            </span>
            <span className="text-small text-text-3">
              Reply to an existing thread instead of posting new
            </span>
          </div>
          <Switch
            checked={useThread}
            onCheckedChange={(v) => onChange('useThread', v)}
          />
        </div>
        {useThread && (
          <ExpressionInput
            label="Thread timestamp"
            value={threadTs}
            onChange={(e) => onChange('threadTs', e.target.value)}
            placeholder="1234567890.123456 or {{threadTs}}"
            className="font-mono text-note"
          />
        )}
      </div>


      <PreviewBox>
        <span style={{ color: SERVICE_COLORS.slack, fontWeight: 600 }}>Slack</span>{' '}
        Send to {channel || '...'}: {message ? (message.length > 30 ? message.slice(0, 30) + '...' : message) : '...'}
        {useThread ? ' (thread)' : ''}
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 2. SlackUploadFileConfig
// ---------------------------------------------------------------------------

export function SlackUploadFileConfig({ config, onChange }: ConfigProps) {
  const token = (config.token as string) ?? ''
  const channel = (config.channel as string) ?? ''
  const filePath = (config.filePath as string) ?? ''
  const title = (config.title as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      <ServiceBanner
        icon={Upload}
        service="Slack - Upload File"
        description="Upload a file to a Slack channel"
      />

      <ApiKeyField
        label="Bot token"
        value={token}
        onChange={(v) => onChange('token', v)}
        placeholder="Use {{secrets.SLACK_TOKEN}}"
        helpText="Requires files:write scope on your Slack App"
        oauthProvider="slack"
      />

      <ExpressionInput
        label="Channel"
        value={channel}
        onChange={(e) => onChange('channel', e.target.value)}
        placeholder="#general, C01234ABCDE, or {{channel}}"
      />

      <div className="flex items-end gap-2">
        <ExpressionInput
          label="File path"
          value={filePath}
          onChange={(e) => onChange('filePath', e.target.value)}
          placeholder="C:\\path\\to\\file.pdf or {{variable}}"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            if (window.api?.dialog?.openFile) {
              const result = await window.api.dialog.openFile({
                title: 'Select file to upload',
              })
              if (result) onChange('filePath', result)
            }
          }}
        >
          Browse
        </Button>
      </div>

      <ExpressionInput
        label="Title"
        value={title}
        onChange={(e) => onChange('title', e.target.value)}
        placeholder="Report.pdf or {{fileTitle}}"
      />

      <PreviewBox>
        <span style={{ color: SERVICE_COLORS.slack, fontWeight: 600 }}>Slack</span>{' '}
        Upload {filePath ? (filePath.length > 25 ? '...' + filePath.slice(-22) : filePath) : '(no file)'} to {channel || '...'}
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 3. GitHubCreateIssueConfig
// ---------------------------------------------------------------------------

export function GitHubCreateIssueConfig({ config, onChange }: ConfigProps) {
  const token = (config.token as string) ?? ''
  const owner = (config.owner as string) ?? ''
  const repo = (config.repo as string) ?? ''
  const title = (config.title as string) ?? ''
  const body = (config.body as string) ?? ''
  const labels = (config.labels as string) ?? ''
  const assignees = (config.assignees as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      <ServiceBanner
        icon={ListTodo}
        service="GitHub - Create Issue"
        description="Create a new issue in a GitHub repository"
      />

      <ApiKeyField
        label="Personal access token"
        value={token}
        onChange={(v) => onChange('token', v)}
        placeholder="Use {{secrets.GITHUB_TOKEN}}"
        helpText="Generate at github.com/settings/tokens with repo scope"
        oauthProvider="github"
      />

      <GithubUrlPasteField
        onResolved={(parts) => {
          onChange('owner', parts.owner)
          onChange('repo', parts.repo)
          if (parts.issueNumber) onChange('issueNumber', parts.issueNumber)
        }}
      />

      <div className="flex gap-3">
        <ExpressionInput
          label="Owner"
          value={owner}
          onChange={(e) => onChange('owner', e.target.value)}
          placeholder="octocat or {{owner}}"
          wrapperClassName="flex-1"
        />
        <ExpressionInput
          label="Repository"
          value={repo}
          onChange={(e) => onChange('repo', e.target.value)}
          placeholder="hello-world or {{repo}}"
          wrapperClassName="flex-1"
        />
      </div>

      <ExpressionInput
        label="Issue title"
        value={title}
        onChange={(e) => onChange('title', e.target.value)}
        placeholder="Bug: something is broken or {{issueTitle}}"
      />

      <ExpressionTextarea
        label="Body"
        value={body}
        onChange={(e) => onChange('body', e.target.value)}
        placeholder="Describe the issue in detail..."
        className="min-h-[80px]"
        autoResize
      />

      <ExpressionInput
        label="Labels (comma-separated)"
        value={labels}
        onChange={(e) => onChange('labels', e.target.value)}
        placeholder="bug, priority:high, or {{labels}}"
      />

      <ExpressionInput
        label="Assignees (comma-separated)"
        value={assignees}
        onChange={(e) => onChange('assignees', e.target.value)}
        placeholder="octocat, user2, or {{assignees}}"
      />


      <PreviewBox>
        <span style={{ color: SERVICE_COLORS.github, fontWeight: 600 }}>GitHub</span>{' '}
        Create issue on {owner || '...'}/{repo || '...'}: {title || '(no title)'}
        {labels ? ` [${labels}]` : ''}
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 4. GitHubCreatePRConfig
// ---------------------------------------------------------------------------

export function GitHubCreatePRConfig({ config, onChange }: ConfigProps) {
  const token = (config.token as string) ?? ''
  const owner = (config.owner as string) ?? ''
  const repo = (config.repo as string) ?? ''
  const head = (config.head as string) ?? ''
  const base = (config.base as string) ?? 'main'
  const title = (config.title as string) ?? ''
  const body = (config.body as string) ?? ''
  const draft = (config.draft as boolean) ?? false

  return (
    <div className="flex flex-col gap-4">
      <ServiceBanner
        icon={GitPullRequest}
        service="GitHub - Create Pull Request"
        description="Open a new pull request in a repository"
      />

      <ApiKeyField
        label="Personal access token"
        value={token}
        onChange={(v) => onChange('token', v)}
        placeholder="Use {{secrets.GITHUB_TOKEN}}"
        helpText="Generate at github.com/settings/tokens with repo scope"
        oauthProvider="github"
      />

      <GithubUrlPasteField
        onResolved={(parts) => {
          onChange('owner', parts.owner)
          onChange('repo', parts.repo)
          if (parts.prNumber) onChange('prNumber', parts.prNumber)
        }}
      />

      <div className="flex gap-3">
        <ExpressionInput
          label="Owner"
          value={owner}
          onChange={(e) => onChange('owner', e.target.value)}
          placeholder="octocat or {{owner}}"
          wrapperClassName="flex-1"
        />
        <ExpressionInput
          label="Repository"
          value={repo}
          onChange={(e) => onChange('repo', e.target.value)}
          placeholder="hello-world or {{repo}}"
          wrapperClassName="flex-1"
        />
      </div>

      <div className="flex gap-3">
        <ExpressionInput
          label="Head branch"
          value={head}
          onChange={(e) => onChange('head', e.target.value)}
          placeholder="feature/my-branch or {{headBranch}}"
          wrapperClassName="flex-1"
        />
        <ExpressionInput
          label="Base branch"
          value={base}
          onChange={(e) => onChange('base', e.target.value)}
          placeholder="main or {{baseBranch}}"
          wrapperClassName="flex-1"
        />
      </div>

      <ExpressionInput
        label="PR title"
        value={title}
        onChange={(e) => onChange('title', e.target.value)}
        placeholder="Add new feature or {{prTitle}}"
      />

      <ExpressionTextarea
        label="Body"
        value={body}
        onChange={(e) => onChange('body', e.target.value)}
        placeholder="## Changes\n- Added...\n- Fixed..."
        className="min-h-[80px]"
        autoResize
      />

      <div className="flex items-center justify-between">
        <div className="flex flex-col">
          <span className="text-note font-medium text-text-2">
            Draft PR
          </span>
          <span className="text-small text-text-3">
            Create as draft pull request
          </span>
        </div>
        <Switch
          checked={draft}
          onCheckedChange={(v) => onChange('draft', v)}
        />
      </div>


      <PreviewBox>
        <span style={{ color: SERVICE_COLORS.github, fontWeight: 600 }}>GitHub</span>{' '}
        PR: {head || '...'} -&gt; {base || '...'} on {owner || '...'}/{repo || '...'}
        {draft ? ' (draft)' : ''}
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 5. GitHubListIssuesConfig
// ---------------------------------------------------------------------------

export function GitHubListIssuesConfig({ config, onChange }: ConfigProps) {
  const token = (config.token as string) ?? ''
  const owner = (config.owner as string) ?? ''
  const repo = (config.repo as string) ?? ''
  const state = (config.state as string) ?? 'open'
  const labelFilter = (config.labelFilter as string) ?? ''
  const sort = (config.sort as string) ?? 'created'
  const direction = (config.direction as string) ?? 'desc'
  const perPage = (config.perPage as number) ?? 30
  const outputVariable = (config.outputVariable as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      <ServiceBanner
        icon={Search}
        service="GitHub - List Issues"
        description="Fetch issues from a GitHub repository"
      />

      <ApiKeyField
        label="Personal access token"
        value={token}
        onChange={(v) => onChange('token', v)}
        placeholder="Use {{secrets.GITHUB_TOKEN}}"
        helpText="Generate at github.com/settings/tokens with repo scope"
        oauthProvider="github"
      />

      <GithubUrlPasteField
        onResolved={(parts) => {
          onChange('owner', parts.owner)
          onChange('repo', parts.repo)
        }}
      />

      <div className="flex gap-3">
        <ExpressionInput
          label="Owner"
          value={owner}
          onChange={(e) => onChange('owner', e.target.value)}
          placeholder="octocat or {{owner}}"
          wrapperClassName="flex-1"
        />
        <ExpressionInput
          label="Repository"
          value={repo}
          onChange={(e) => onChange('repo', e.target.value)}
          placeholder="hello-world or {{repo}}"
          wrapperClassName="flex-1"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          State filter
        </label>
        <div className="flex gap-1.5">
          {['open', 'closed', 'all'].map((s) => {
            const active = state === s
            const stateColor = s === 'open' ? 'var(--fr-text-2)' : s === 'closed' ? 'var(--fr-text-2)' : 'var(--fr-text-2)'
            return (
              <button
                key={s}
                type="button"
                onClick={() => onChange('state', s)}
                className={`
                  flex-1 px-2.5 py-1.5 rounded-check text-small font-medium border transition-all cursor-pointer capitalize
 ${active
                    ? 'border-control bg-clear'
                    : 'bg-transparent text-text-3 border-edge hover:border-control'
                  }
                `}
                style={active ? {
                  backgroundColor: stateColor.replace(')', '/0.12)'),
                  color: stateColor,
                  borderColor: stateColor.replace(')', '/0.25)'),
                } : undefined}
              >
                {s}
              </button>
            )
          })}
        </div>
      </div>

      <ExpressionInput
        label="Label filter (comma-separated)"
        value={labelFilter}
        onChange={(e) => onChange('labelFilter', e.target.value)}
        placeholder="bug, enhancement, or {{labels}}"
      />

      <div className="flex gap-3">
        <div className="flex flex-col gap-1.5 flex-1">
          <label className="text-note font-medium text-text-2">
            Sort by
          </label>
          <Select value={sort} onValueChange={(v) => onChange('sort', v)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="created">Created</SelectItem>
              <SelectItem value="updated">Updated</SelectItem>
              <SelectItem value="comments">Comments</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5 flex-1">
          <label className="text-note font-medium text-text-2">
            Direction
          </label>
          <Select value={direction} onValueChange={(v) => onChange('direction', v)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="desc">Descending</SelectItem>
              <SelectItem value="asc">Ascending</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <Input
        label="Per page"
        type="number"
        min={1}
        max={100}
        value={String(perPage)}
        onChange={(e) => onChange('perPage', e.target.value === '' ? 30 : Number(e.target.value))}
      />

      <Input
        label="Output variable"
        value={outputVariable}
        onChange={(e) => onChange('outputVariable', e.target.value)}
        placeholder="issues"
      />


      <PreviewBox>
        <span style={{ color: SERVICE_COLORS.github, fontWeight: 600 }}>GitHub</span>{' '}
        List {state} issues from {owner || '...'}/{repo || '...'}
        {labelFilter ? ` [${labelFilter}]` : ''}
        {` | ${sort} ${direction}`}
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 6. SheetsReadRangeConfig
// ---------------------------------------------------------------------------

export function SheetsReadRangeConfig({ config, onChange }: ConfigProps) {
  const apiKey = (config.apiKey as string) ?? ''
  const spreadsheetId = (config.spreadsheetId as string) ?? ''
  const sheetName = (config.sheetName as string) ?? 'Sheet1'
  const range = (config.range as string) ?? ''
  const outputVariable = (config.outputVariable as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      <ServiceBanner
        icon={Table}
        service="Google Sheets - Read Range"
        description="Read data from a Google Sheets spreadsheet"
      />

      <ApiKeyField
        label="API key / service account"
        value={apiKey}
        onChange={(v) => onChange('apiKey', v)}
        placeholder="Use {{secrets.GOOGLE_API_KEY}}"
        helpText="Create credentials at console.cloud.google.com with Sheets API enabled"
        oauthProvider="google"
      />

      <ExpressionInput
        label="Spreadsheet ID"
        value={spreadsheetId}
        onChange={(e) => onChange('spreadsheetId', e.target.value)}
        placeholder="1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms or {{spreadsheetId}}"
        className="font-mono text-note"
      />
      <p className="text-small text-text-3 -mt-2">
        Found in the spreadsheet URL between /d/ and /edit
      </p>

      <ExpressionInput
        label="Sheet name"
        value={sheetName}
        onChange={(e) => onChange('sheetName', e.target.value)}
        placeholder="Sheet1 or {{sheetName}}"
      />

      <ExpressionInput
        label="Range (A1 Notation)"
        value={range}
        onChange={(e) => onChange('range', e.target.value)}
        placeholder="A1:D10 or {{range}}"
        className="font-mono text-note"
      />
      <p className="text-small text-text-3 -mt-2">
        Examples: A1:D10, A:D (full columns), 1:5 (full rows)
      </p>

      <Input
        label="Output variable"
        value={outputVariable}
        onChange={(e) => onChange('outputVariable', e.target.value)}
        placeholder="sheetData"
      />


      <PreviewBox>
        <span style={{ color: SERVICE_COLORS.sheets, fontWeight: 600 }}>Sheets</span>{' '}
        Read {sheetName || 'Sheet1'}!{range || '(all)'} from {spreadsheetId ? spreadsheetId.slice(0, 12) + '...' : '...'}
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 7. SheetsAppendRowConfig
// ---------------------------------------------------------------------------

export function SheetsAppendRowConfig({ config, onChange }: ConfigProps) {
  const apiKey = (config.apiKey as string) ?? ''
  const spreadsheetId = (config.spreadsheetId as string) ?? ''
  const sheetName = (config.sheetName as string) ?? 'Sheet1'
  const rowData = (config.rowData as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      <ServiceBanner
        icon={PlusIcon}
        service="Google Sheets - Append Row"
        description="Append a row of data to a Google Sheet"
      />

      <ApiKeyField
        label="API key / service account"
        value={apiKey}
        onChange={(v) => onChange('apiKey', v)}
        placeholder="Use {{secrets.GOOGLE_API_KEY}}"
        helpText="Create credentials at console.cloud.google.com with Sheets API enabled"
        oauthProvider="google"
      />

      <ExpressionInput
        label="Spreadsheet ID"
        value={spreadsheetId}
        onChange={(e) => onChange('spreadsheetId', e.target.value)}
        placeholder="1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms or {{spreadsheetId}}"
        className="font-mono text-note"
      />

      <ExpressionInput
        label="Sheet name"
        value={sheetName}
        onChange={(e) => onChange('sheetName', e.target.value)}
        placeholder="Sheet1 or {{sheetName}}"
      />

      <ExpressionTextarea
        label="Row data (JSON array)"
        value={rowData}
        onChange={(e) => onChange('rowData', e.target.value)}
        placeholder={'["Alice", 30, "alice@example.com"]'}
        className="min-h-[60px] font-mono text-note"
        autoResize
      />
      <p className="text-small text-text-3 -mt-2">
        Each element corresponds to a column value
      </p>


      <PreviewBox>
        <span style={{ color: SERVICE_COLORS.sheets, fontWeight: 600 }}>Sheets</span>{' '}
        Append row to {sheetName || 'Sheet1'} in {spreadsheetId ? spreadsheetId.slice(0, 12) + '...' : '...'}
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 8. AIChatCompletionConfig
// ---------------------------------------------------------------------------

type AiProvider = 'openai' | 'anthropic' | 'ollama'

const OPENAI_MODELS = [
  { value: 'gpt-4o', label: 'GPT-4o' },
  { value: 'gpt-4o-mini', label: 'GPT-4o mini (fast & cheap)' },
  { value: 'gpt-4-turbo', label: 'GPT-4 Turbo' },
  { value: 'gpt-4', label: 'GPT-4' },
  { value: 'gpt-3.5-turbo', label: 'GPT-3.5 Turbo' },
]

const ANTHROPIC_MODELS = [
  { value: 'claude-sonnet-4-5', label: 'Claude Sonnet 4.5 (latest)' },
  { value: 'claude-opus-4-1', label: 'Claude Opus 4.1' },
  { value: 'claude-3-5-sonnet-20241022', label: 'Claude 3.5 Sonnet' },
  { value: 'claude-3-5-haiku-20241022', label: 'Claude 3.5 Haiku' },
  { value: 'claude-3-opus-20240229', label: 'Claude 3 Opus' },
]

/** Common Ollama models — starting list; the UI also probes `/api/tags` to
 *  discover whatever is actually installed on the user's machine. */
const OLLAMA_DEFAULT_MODELS = [
  { value: 'llama3.2', label: 'llama3.2 (3B, fast)' },
  { value: 'llama3.1', label: 'llama3.1 (8B)' },
  { value: 'llama3.3', label: 'llama3.3 (70B, heavy)' },
  { value: 'mistral', label: 'mistral (7B)' },
  { value: 'phi3', label: 'phi3 (3.8B)' },
  { value: 'qwen2.5-coder', label: 'qwen2.5-coder (7B, code)' },
  { value: 'qwen2.5', label: 'qwen2.5 (7B)' },
  { value: 'gemma2', label: 'gemma2 (9B)' },
  { value: 'codellama', label: 'codellama (7B)' },
  { value: 'deepseek-r1', label: 'deepseek-r1 (reasoning)' },
]

export function AIChatCompletionConfig({ config, onChange }: ConfigProps) {
  const rawProvider = ((config.provider as string) ?? '').toLowerCase()
  // Back-compat: if no provider was stored, infer from model name.
  const model = (config.model as string) ?? 'gpt-4o-mini'
  const provider: AiProvider =
    rawProvider === 'openai' || rawProvider === 'anthropic' || rawProvider === 'ollama'
      ? rawProvider
      : model.startsWith('claude-') ? 'anthropic' : 'openai'

  const apiKey = (config.apiKey as string) ?? ''
  const baseUrl = (config.baseUrl as string) ?? 'http://localhost:11434'
  const systemPrompt = (config.systemPrompt as string) ?? ''
  const userMessage = (config.userMessage as string) ?? ''
  const temperature = (config.temperature as number) ?? 0.7
  const maxTokens = (config.maxTokens as number) ?? 1024
  const outputVariable = (config.outputVariable as string) ?? ''

  // ── Ollama: probe local daemon for installed models ─────────────────────
  const [ollamaModels, setOllamaModels] = useState<string[] | null>(null)
  const [ollamaReachable, setOllamaReachable] = useState<boolean | null>(null)

  useEffect(() => {
    if (provider !== 'ollama') return
    let cancelled = false
    const api = (window as unknown as {
      api?: { llm?: { ollamaModels?: (baseUrl?: string) => Promise<string[]> } }
    }).api
    const probe = api?.llm?.ollamaModels
    if (!probe) {
      setOllamaReachable(false)
      return
    }
    probe(baseUrl)
      .then((models) => {
        if (cancelled) return
        setOllamaModels(models)
        setOllamaReachable(models.length > 0 || true)
      })
      .catch(() => {
        if (!cancelled) setOllamaReachable(false)
      })
    return () => { cancelled = true }
  }, [provider, baseUrl])

  // ── Pick the right model list for the active provider ──────────────────
  const modelOptions = useMemo(() => {
    if (provider === 'openai') return OPENAI_MODELS
    if (provider === 'anthropic') return ANTHROPIC_MODELS
    // Ollama: merge installed models with our default list, dedupe, installed first.
    const installed = (ollamaModels ?? []).map((name) => ({
      value: name,
      label: `${name} (installed)`,
    }))
    const installedSet = new Set(installed.map((o) => o.value))
    const defaults = OLLAMA_DEFAULT_MODELS.filter((o) => !installedSet.has(o.value))
    return [...installed, ...defaults]
  }, [provider, ollamaModels])

  const modelLabel = modelOptions.find((m) => m.value === model)?.label ?? model

  // ── When provider changes, reset model to a sensible default ───────────
  const setProvider = (next: AiProvider) => {
    onChange('provider', next)
    const defaults: Record<AiProvider, string> = {
      openai: 'gpt-4o-mini',
      anthropic: 'claude-3-5-haiku-20241022',
      ollama: 'llama3.2',
    }
    // Only replace the model if the current one clearly belongs to the other provider.
    const currentBelongs =
      (next === 'openai' && model.startsWith('gpt-')) ||
      (next === 'anthropic' && model.startsWith('claude-')) ||
      (next === 'ollama' && !model.startsWith('gpt-') && !model.startsWith('claude-'))
    if (!currentBelongs) onChange('model', defaults[next])
  }

  const providerAccent =
    provider === 'openai' ? SERVICE_COLORS.openai :
    provider === 'anthropic' ? '#D97757' : // Anthropic orange
    '#16A34A' // Ollama green (local)

  return (
    <div className="flex flex-col gap-4">
      <ServiceBanner
        icon={Brain}
        service="AI Chat Completion"
        description="Generate text using OpenAI, Anthropic (Claude), or a local Ollama model"
      />

      {/* Provider selector ------------------------------------------------ */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Provider
        </label>
        <div className="grid grid-cols-3 gap-2">
          {(['openai', 'anthropic', 'ollama'] as const).map((p) => {
            const active = provider === p
            const label = p === 'openai' ? 'OpenAI' : p === 'anthropic' ? 'Anthropic' : 'Ollama (local)'
            return (
              <button
                key={p}
                type="button"
                onClick={() => setProvider(p)}
                className={`rounded-control border px-3 py-2 text-note font-medium transition-colors ${
                  active
                    ? 'border-control bg-clear text-text'
                    : 'border-edge bg-frost text-text-2 hover:bg-hover'
                }`}
              >
                {label}
              </button>
            )
          })}
        </div>
        {provider === 'ollama' && (
          <p className="text-small text-text-3">
            Runs entirely on your machine. Install from{' '}
            <span className="font-mono">ollama.com</span>, then pull a model with{' '}
            <span className="font-mono">ollama pull llama3.2</span>.
          </p>
        )}
      </div>

      {/* API key (cloud only) -------------------------------------------- */}
      {provider !== 'ollama' && (
        <ApiKeyField
          label="API key"
          value={apiKey}
          onChange={(v) => onChange('apiKey', v)}
          placeholder={
            provider === 'openai'
              ? 'Use {{secrets.OPENAI_API_KEY}}'
              : 'Use {{secrets.ANTHROPIC_API_KEY}}'
          }
          helpText={
            provider === 'openai'
              ? 'Get your API key from platform.openai.com'
              : 'Get your API key from console.anthropic.com'
          }
        />
      )}

      {/* Base URL (Ollama only) ------------------------------------------ */}
      {provider === 'ollama' && (
        <div className="flex flex-col gap-1.5">
          <Input
            label="Ollama base URL"
            value={baseUrl}
            onChange={(e) => onChange('baseUrl', e.target.value)}
            placeholder="http://localhost:11434"
          />
          {ollamaReachable === false && (
            <p className="text-small text-danger">
              Cannot reach Ollama at this URL. Start it with <span className="font-mono">ollama serve</span>.
            </p>
          )}
          {ollamaReachable && ollamaModels && ollamaModels.length === 0 && (
            <p className="text-small text-warn">
              Ollama is running but no models are installed. Try <span className="font-mono">ollama pull llama3.2</span>.
            </p>
          )}
          {ollamaReachable && ollamaModels && ollamaModels.length > 0 && (
            <p className="text-small text-text-3">
              {ollamaModels.length} model{ollamaModels.length === 1 ? '' : 's'} installed
            </p>
          )}
        </div>
      )}

      {/* Model picker ----------------------------------------------------- */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Model
        </label>
        <Select value={model} onValueChange={(v) => onChange('model', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {modelOptions.map((m) => (
              <SelectItem key={m.value} value={m.value}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {provider === 'ollama' && (
          <Input
            label="Custom model (override)"
            value={model}
            onChange={(e) => onChange('model', e.target.value)}
            placeholder="e.g. llama3.2:1b, mistral:7b-instruct-q4_K_M"
          />
        )}
      </div>

      <ExpressionTextarea
        label="System prompt"
        value={systemPrompt}
        onChange={(e) => onChange('systemPrompt', e.target.value)}
        placeholder="You are a helpful assistant that..."
        className="min-h-[60px]"
        autoResize
      />

      <ExpressionTextarea
        label="User message"
        value={userMessage}
        onChange={(e) => onChange('userMessage', e.target.value)}
        placeholder="{{variable}} or your prompt here"
        className="min-h-[80px]"
        autoResize
      />

      <Slider
        label="Temperature"
        showValue
        min={0}
        max={2}
        step={0.1}
        value={[temperature]}
        onValueChange={([v]) => onChange('temperature', v)}
      />
      <p className="text-small text-text-3 -mt-2">
        Lower = more deterministic, Higher = more creative
      </p>

      <Input
        label="Max tokens"
        type="number"
        min={1}
        max={128000}
        value={String(maxTokens)}
        onChange={(e) => onChange('maxTokens', e.target.value === '' ? 1024 : Number(e.target.value))}
      />

      <Input
        label="Output variable"
        value={outputVariable}
        onChange={(e) => onChange('outputVariable', e.target.value)}
        placeholder="aiResponse"
      />

      <PreviewBox>
        <span style={{ color: providerAccent, fontWeight: 600 }}>
          {provider === 'openai' ? 'OpenAI' : provider === 'anthropic' ? 'Claude' : 'Ollama'}
        </span>{' '}
        {modelLabel} | temp={temperature} | max={maxTokens}
        {systemPrompt ? ` | system="${systemPrompt.slice(0, 20)}..."` : ''}
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 9. NotionCreatePageConfig
// ---------------------------------------------------------------------------

type PropertyEntry = { key: string; value: string }

export function NotionCreatePageConfig({ config, onChange }: ConfigProps) {
  const apiKey = (config.apiKey as string) ?? ''
  const databaseId = (config.databaseId as string) ?? ''
  const properties = (config.properties as PropertyEntry[]) ?? []

  const addProperty = () => {
    onChange('properties', [...properties, { key: '', value: '' }])
  }

  const updateProperty = (index: number, field: 'key' | 'value', val: string) => {
    const updated = [...properties]
    updated[index] = { ...updated[index], [field]: val }
    onChange('properties', updated)
  }

  const removeProperty = (index: number) => {
    onChange(
      'properties',
      properties.filter((_, i) => i !== index)
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <ServiceBanner
        icon={BookOpen}
        service="Notion - Create Page"
        description="Create a new page in a Notion database"
      />

      <ApiKeyField
        label="Integration token"
        value={apiKey}
        onChange={(v) => onChange('apiKey', v)}
        placeholder="Use {{secrets.NOTION_TOKEN}}"
        helpText="Create an integration at notion.so/my-integrations"
        oauthProvider="notion"
      />

      <NotionUrlPasteField
        onResolved={(parts) => {
          if (parts.databaseId) onChange('databaseId', parts.databaseId)
          else if (parts.pageId) onChange('databaseId', parts.pageId)
        }}
      />

      <ExpressionInput
        label="Database ID"
        value={databaseId}
        onChange={(e) => onChange('databaseId', e.target.value)}
        placeholder="a1b2c3d4e5f6... or {{databaseId}}"
        className="font-mono text-note"
      />
      <p className="text-small text-text-3 -mt-2">
        Found in the database URL or share link
      </p>

      {/* Properties key-value editor */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Properties
        </label>
        <div className="flex flex-col gap-2">
          {properties.map((prop, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <Input
                value={prop.key}
                onChange={(e) => updateProperty(i, 'key', e.target.value)}
                placeholder="Property name"
                wrapperClassName="flex-1"
              />
              <ExpressionInput
                value={prop.value}
                onChange={(e) => updateProperty(i, 'value', e.target.value)}
                placeholder="Value or {{var}}"
                wrapperClassName="flex-1"
              />
              <Button
                variant="ghost"
                size="sm"
                type="button"
                onClick={() => removeProperty(i)}
                className="shrink-0 h-9 w-9 p-0"
              >
                <X className="w-3.5 h-3.5" />
              </Button>
            </div>
          ))}
        </div>
        <Button
          variant="secondary"
          size="sm"
          type="button"
          onClick={addProperty}
          className="w-full mt-1"
        >
          <PlusIcon className="w-3.5 h-3.5" />
          Add property
        </Button>
      </div>


      <PreviewBox>
        <span style={{ color: SERVICE_COLORS.notion, fontWeight: 600 }}>Notion</span>{' '}
        Create page in {databaseId ? databaseId.slice(0, 10) + '...' : '...'} with {properties.length} propert{properties.length === 1 ? 'y' : 'ies'}
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 10. NotionQueryDatabaseConfig
// ---------------------------------------------------------------------------

export function NotionQueryDatabaseConfig({ config, onChange }: ConfigProps) {
  const apiKey = (config.apiKey as string) ?? ''
  const databaseId = (config.databaseId as string) ?? ''
  const filter = (config.filter as string) ?? ''
  const sortProperty = (config.sortProperty as string) ?? ''
  const sortDirection = (config.sortDirection as string) ?? 'descending'
  const limit = (config.limit as number) ?? 100
  const outputVariable = (config.outputVariable as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      <ServiceBanner
        icon={Search}
        service="Notion - Query Database"
        description="Query pages from a Notion database"
      />

      <ApiKeyField
        label="Integration token"
        value={apiKey}
        onChange={(v) => onChange('apiKey', v)}
        placeholder="Use {{secrets.NOTION_TOKEN}}"
        helpText="Create an integration at notion.so/my-integrations"
        oauthProvider="notion"
      />

      <NotionUrlPasteField
        onResolved={(parts) => {
          if (parts.databaseId) onChange('databaseId', parts.databaseId)
          else if (parts.pageId) onChange('databaseId', parts.pageId)
        }}
      />

      <ExpressionInput
        label="Database ID"
        value={databaseId}
        onChange={(e) => onChange('databaseId', e.target.value)}
        placeholder="a1b2c3d4e5f6... or {{databaseId}}"
        className="font-mono text-note"
      />

      <ExpressionTextarea
        label="Filter (JSON)"
        value={filter}
        onChange={(e) => onChange('filter', e.target.value)}
        placeholder={'{\n  "property": "Status",\n  "status": {\n    "equals": "Done"\n  }\n}'}
        className="min-h-[100px] font-mono text-note"
        autoResize
      />
      <p className="text-small text-text-3 -mt-2">
        Notion filter object format. Leave empty for no filter.
      </p>

      <div className="flex gap-3">
        <ExpressionInput
          label="Sort property"
          value={sortProperty}
          onChange={(e) => onChange('sortProperty', e.target.value)}
          placeholder="Created time or {{sortProperty}}"
          wrapperClassName="flex-1"
        />
        <div className="flex flex-col gap-1.5 flex-1">
          <label className="text-note font-medium text-text-2">
            Direction
          </label>
          <Select value={sortDirection} onValueChange={(v) => onChange('sortDirection', v)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ascending">Ascending</SelectItem>
              <SelectItem value="descending">Descending</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <Input
        label="Limit"
        type="number"
        min={1}
        max={100}
        value={String(limit)}
        onChange={(e) => onChange('limit', e.target.value === '' ? 100 : Number(e.target.value))}
      />

      <Input
        label="Output variable"
        value={outputVariable}
        onChange={(e) => onChange('outputVariable', e.target.value)}
        placeholder="notionResults"
      />


      <PreviewBox>
        <span style={{ color: SERVICE_COLORS.notion, fontWeight: 600 }}>Notion</span>{' '}
        Query {databaseId ? databaseId.slice(0, 10) + '...' : '...'} | limit={limit}
        {sortProperty ? ` | sort=${sortProperty} ${sortDirection}` : ''}
        {filter ? ' | filtered' : ''}
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Slack extension configs
// ---------------------------------------------------------------------------

export function SlackUpdateMessageConfig({ config, onChange }: ConfigProps) {
  return (
    <div className="flex flex-col gap-3">
      <ServiceBanner icon={MessageSquare} service="Slack Update Message" description="Edit an existing Slack message by timestamp" />
      <ApiKeyField label="Token" value={String(config.token ?? '')} onChange={(v) => onChange('token', v)} placeholder="Use {{secrets.SLACK_TOKEN}}" helpText="xoxb-/xoxp- Slack token with chat:write" oauthProvider="slack" />
      <ExpressionInput label="Channel (ID)" value={String(config.channel ?? '')} onChange={(e) => onChange('channel', e.target.value)} placeholder="C01234ABCDE" />
      <ExpressionInput label="Message timestamp (ts)" value={String(config.ts ?? '')} onChange={(e) => onChange('ts', e.target.value)} placeholder="1717000000.123456" />
      <ExpressionTextarea label="New message text" value={String(config.text ?? '')} onChange={(e) => onChange('text', e.target.value)} placeholder="Updated text..." autoResize />
    </div>
  )
}

export function SlackAddReactionConfig({ config, onChange }: ConfigProps) {
  return (
    <div className="flex flex-col gap-3">
      <ServiceBanner icon={MessageSquare} service="Slack Add Reaction" description="React to a Slack message with an emoji" />
      <ApiKeyField label="Token" value={String(config.token ?? '')} onChange={(v) => onChange('token', v)} placeholder="Use {{secrets.SLACK_TOKEN}}" helpText="Slack token with reactions:write" oauthProvider="slack" />
      <ExpressionInput label="Channel (ID)" value={String(config.channel ?? '')} onChange={(e) => onChange('channel', e.target.value)} placeholder="C01234ABCDE" />
      <ExpressionInput label="Message timestamp (ts)" value={String(config.ts ?? '')} onChange={(e) => onChange('ts', e.target.value)} placeholder="1717000000.123456" />
      <ExpressionInput label="Emoji name (no colons)" value={String(config.emoji ?? '')} onChange={(e) => onChange('emoji', e.target.value)} placeholder="thumbsup" />
    </div>
  )
}

export function SlackBlockMessageConfig({ config, onChange }: ConfigProps) {
  return (
    <div className="flex flex-col gap-3">
      <ServiceBanner icon={MessageSquare} service="Slack Block Kit Message" description="Send a structured Block Kit message" />
      <ApiKeyField label="Token" value={String(config.token ?? '')} onChange={(v) => onChange('token', v)} placeholder="Use {{secrets.SLACK_TOKEN}}" helpText="Slack bot token" oauthProvider="slack" />
      <ExpressionInput label="Channel (ID or #name)" value={String(config.channel ?? '')} onChange={(e) => onChange('channel', e.target.value)} placeholder="#general" />
      <ExpressionTextarea label="Blocks (JSON array)" value={String(config.blocks ?? '')} onChange={(e) => onChange('blocks', e.target.value)} placeholder='[{"type":"section","text":{"type":"mrkdwn","text":"Hello *world*"}}]' className="min-h-[120px] font-mono" autoResize />
      <ExpressionInput label="Fallback text (for notifications)" value={String(config.text ?? '')} onChange={(e) => onChange('text', e.target.value)} placeholder="Message from FrostDeck" />
      <p className="text-small text-text-3">Use <a href="https://app.slack.com/block-kit-builder" target="_blank" rel="noopener noreferrer" className="underline">Slack's Block Kit Builder</a> to design blocks.</p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// GitHub extension configs
// ---------------------------------------------------------------------------

export function GithubCommentIssueConfig({ config, onChange }: ConfigProps) {
  return (
    <div className="flex flex-col gap-3">
      <ServiceBanner icon={MessageCircleIcon} service="GitHub Comment on Issue" description="Post a comment to a GitHub issue or PR" />
      <ApiKeyField label="Token" value={String(config.token ?? '')} onChange={(v) => onChange('token', v)} placeholder="Use {{secrets.GITHUB_TOKEN}}" helpText="Personal access token with issues:write" oauthProvider="github" />
      <div className="grid grid-cols-2 gap-2">
        <ExpressionInput label="Owner" value={String(config.owner ?? '')} onChange={(e) => onChange('owner', e.target.value)} placeholder="octocat" />
        <ExpressionInput label="Repo" value={String(config.repo ?? '')} onChange={(e) => onChange('repo', e.target.value)} placeholder="hello-world" />
      </div>
      <Input label="Issue number" type="number" value={String(config.issueNumber ?? '')} onChange={(e) => onChange('issueNumber', e.target.value === '' ? 0 : Number(e.target.value))} placeholder="42" />
      <ExpressionTextarea label="Comment body" value={String(config.body ?? '')} onChange={(e) => onChange('body', e.target.value)} placeholder="Markdown supported" autoResize className="min-h-[80px]" />
    </div>
  )
}

export function GithubCloseIssueConfig({ config, onChange }: ConfigProps) {
  return (
    <div className="flex flex-col gap-3">
      <ServiceBanner icon={XIcon} service="GitHub Close Issue" description="Close a GitHub issue" />
      <ApiKeyField label="Token" value={String(config.token ?? '')} onChange={(v) => onChange('token', v)} placeholder="Use {{secrets.GITHUB_TOKEN}}" helpText="Token with issues:write" oauthProvider="github" />
      <div className="grid grid-cols-2 gap-2">
        <ExpressionInput label="Owner" value={String(config.owner ?? '')} onChange={(e) => onChange('owner', e.target.value)} placeholder="octocat" />
        <ExpressionInput label="Repo" value={String(config.repo ?? '')} onChange={(e) => onChange('repo', e.target.value)} placeholder="hello-world" />
      </div>
      <Input label="Issue number" type="number" value={String(config.issueNumber ?? '')} onChange={(e) => onChange('issueNumber', e.target.value === '' ? 0 : Number(e.target.value))} placeholder="42" />
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">Close reason</label>
        <Select value={String(config.reason ?? 'completed')} onValueChange={(v) => onChange('reason', v)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="not_planned">Not planned</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}

export function GithubMergePrConfig({ config, onChange }: ConfigProps) {
  return (
    <div className="flex flex-col gap-3">
      <ServiceBanner icon={GitPullRequest} service="GitHub Merge PR" description="Merge a pull request with chosen strategy" />
      <ApiKeyField label="Token" value={String(config.token ?? '')} onChange={(v) => onChange('token', v)} placeholder="Use {{secrets.GITHUB_TOKEN}}" helpText="Token with contents:write + pulls:write" oauthProvider="github" />
      <div className="grid grid-cols-2 gap-2">
        <ExpressionInput label="Owner" value={String(config.owner ?? '')} onChange={(e) => onChange('owner', e.target.value)} placeholder="octocat" />
        <ExpressionInput label="Repo" value={String(config.repo ?? '')} onChange={(e) => onChange('repo', e.target.value)} placeholder="hello-world" />
      </div>
      <Input label="PR number" type="number" value={String(config.prNumber ?? '')} onChange={(e) => onChange('prNumber', e.target.value === '' ? 0 : Number(e.target.value))} placeholder="99" />
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">Merge method</label>
        <Select value={String(config.method ?? 'merge')} onValueChange={(v) => onChange('method', v)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="merge">Merge commit</SelectItem>
            <SelectItem value="squash">Squash and merge</SelectItem>
            <SelectItem value="rebase">Rebase and merge</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <ExpressionInput label="Commit title (optional)" value={String(config.commitTitle ?? '')} onChange={(e) => onChange('commitTitle', e.target.value)} placeholder="Leave blank for default" />
      <ExpressionTextarea label="Commit message (optional)" value={String(config.commitMessage ?? '')} onChange={(e) => onChange('commitMessage', e.target.value)} placeholder="Leave blank for default" autoResize />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Notion extension configs
// ---------------------------------------------------------------------------

export function NotionAppendBlocksConfig({ config, onChange }: ConfigProps) {
  return (
    <div className="flex flex-col gap-3">
      <ServiceBanner icon={PlusIcon} service="Notion Append Blocks" description="Add blocks to an existing Notion page" />
      <ApiKeyField label="Token" value={String(config.token ?? '')} onChange={(v) => onChange('token', v)} placeholder="Use {{secrets.NOTION_TOKEN}}" helpText="Integration token" oauthProvider="notion" />
      <ExpressionInput label="Page ID" value={String(config.pageId ?? '')} onChange={(e) => onChange('pageId', e.target.value)} placeholder="32-char hex or full Notion URL" />
      <ExpressionTextarea label="Blocks (JSON array)" value={String(config.blocks ?? '')} onChange={(e) => onChange('blocks', e.target.value)} placeholder='[{"object":"block","type":"paragraph","paragraph":{"rich_text":[{"type":"text","text":{"content":"Hello"}}]}}]' className="min-h-[140px] font-mono" autoResize />
    </div>
  )
}

export function NotionUpdatePageConfig({ config, onChange }: ConfigProps) {
  return (
    <div className="flex flex-col gap-3">
      <ServiceBanner icon={BookOpen} service="Notion Update Page" description="Modify properties on an existing page" />
      <ApiKeyField label="Token" value={String(config.token ?? '')} onChange={(v) => onChange('token', v)} placeholder="Use {{secrets.NOTION_TOKEN}}" helpText="Integration token" oauthProvider="notion" />
      <ExpressionInput label="Page ID" value={String(config.pageId ?? '')} onChange={(e) => onChange('pageId', e.target.value)} placeholder="32-char hex or full Notion URL" />
      <ExpressionTextarea label="Properties (JSON object)" value={String(config.properties ?? '')} onChange={(e) => onChange('properties', e.target.value)} placeholder='{"Status":{"select":{"name":"Done"}}}' className="min-h-[120px] font-mono" autoResize />
    </div>
  )
}
