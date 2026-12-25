// ---------------------------------------------------------------------------
// FrostDeck  -  CLI / Docker / Git / SSH / FTP / Data Utility node configs
// (run-cli, docker-exec, git-command, ssh-exec, ftp-transfer, json-merge,
//  string-builder, conditional-wait)
// ---------------------------------------------------------------------------

import { useMemo } from 'react'
import { Plus, X, AlertTriangle } from 'lucide-react'
import {
  Input,
  Button,
  Switch,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Slider,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui'
import { ExpressionInput } from '@/components/workflow/ExpressionInput'
import { ExpressionTextarea } from '@/components/workflow/ExpressionTextarea'

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

// ---------------------------------------------------------------------------
// Shared: Key-Value pair editor (for env vars etc.)
// ---------------------------------------------------------------------------

function KeyValuePairEditor({
  label,
  entries,
  onChange,
  addLabel = 'Add',
  keyIsExpression = false,
  keyPlaceholder = 'Key',
  valueIsExpression = true,
  valuePlaceholder = 'Value',
}: {
  label: string
  entries: Record<string, string>
  onChange: (entries: Record<string, string>) => void
  addLabel?: string
  keyIsExpression?: boolean
  keyPlaceholder?: string
  valueIsExpression?: boolean
  valuePlaceholder?: string
}) {
  const pairs = Object.entries(entries)

  const addPair = () => {
    onChange({ ...entries, '': '' })
  }

  const updateKey = (_oldKey: string, newKey: string, index: number) => {
    const newEntries: Record<string, string> = {}
    let i = 0
    for (const [k, v] of Object.entries(entries)) {
      if (i === index) {
        newEntries[newKey] = v
      } else {
        newEntries[k] = v
      }
      i++
    }
    onChange(newEntries)
  }

  const updateValue = (key: string, value: string) => {
    onChange({ ...entries, [key]: value })
  }

  const removePair = (_keyToRemove: string, index: number) => {
    const newEntries: Record<string, string> = {}
    let i = 0
    for (const [k, v] of Object.entries(entries)) {
      if (i !== index) {
        newEntries[k] = v
      }
      i++
    }
    onChange(newEntries)
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-note font-medium text-text-2">
        {label}
      </label>
      <div className="flex flex-col gap-2">
        {pairs.map(([key, value], i) => (
          <div key={i} className="flex items-center gap-1.5">
            {keyIsExpression ? (
              <ExpressionInput
                value={key}
                onChange={(e) => updateKey(key, e.target.value, i)}
                placeholder={keyPlaceholder}
                wrapperClassName="flex-1"
              />
            ) : (
              <Input
                value={key}
                onChange={(e) => updateKey(key, e.target.value, i)}
                placeholder={keyPlaceholder}
                wrapperClassName="flex-1"
              />
            )}
            {valueIsExpression ? (
              <ExpressionInput
                value={value}
                onChange={(e) => updateValue(key, e.target.value)}
                placeholder={valuePlaceholder}
                wrapperClassName="flex-1"
              />
            ) : (
              <Input
                value={value}
                onChange={(e) => updateValue(key, e.target.value)}
                placeholder={valuePlaceholder}
                wrapperClassName="flex-1"
              />
            )}
            <Button
              variant="ghost"
              size="sm"
              type="button"
              onClick={() => removePair(key, i)}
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
        onClick={addPair}
        className="w-full mt-1"
      >
        <Plus className="w-3.5 h-3.5" />
        {addLabel}
      </Button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// RunCLIConfig
// ---------------------------------------------------------------------------

export function RunCLIConfig({ config, onChange }: ConfigProps) {
  const command = (config.command as string) ?? ''
  const args = (config.args as string) ?? ''
  const cwd = (config.cwd as string) ?? ''
  const timeout = (config.timeout as number) ?? 30000
  // The runner passes `shell` straight to Node's spawn(), which only accepts a
  // boolean (run through the system shell, enabling pipes/globs/&&, or exec
  // directly). It cannot pick a named shell, so we expose a boolean toggle.
  const useShell = config.shell === true

  // Env vars are stored as a record (what the runner reads). Older workflows
  // stored a JSON string, so parse that shape too for back-compat.
  const envObj = useMemo<Record<string, string>>(() => {
    const raw = config.env
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      return raw as Record<string, string>
    }
    if (typeof raw === 'string' && raw.trim()) {
      try {
        const parsed = JSON.parse(raw)
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, string>
        }
      } catch { /* ignore malformed legacy value */ }
    }
    return {}
  }, [config.env])

  return (
    <div className="flex flex-col gap-4">
      {/* Command */}
      <ExpressionInput
        label="Command"
        value={command}
        onChange={(e) => onChange('command', e.target.value)}
        placeholder="npm, git, python, curl, or {{command}}"
        className="font-mono text-note"
      />

      {/* Arguments */}
      <ExpressionInput
        label="Arguments"
        value={args}
        onChange={(e) => onChange('args', e.target.value)}
        placeholder="install --save-dev, status, -V, or {{args}}"
        className="font-mono text-note"
      />

      {/* Working directory */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Working directory"
          value={cwd}
          onChange={(e) => onChange('cwd', e.target.value)}
          placeholder="Optional or {{cwd}}"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            if (window.api?.dialog?.openDirectory) {
              const result = await window.api.dialog.openDirectory({
                title: 'Select working directory',
              })
              if (result) onChange('cwd', result)
            }
          }}
        >
          Browse
        </Button>
      </div>

      {/* Run through system shell */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <label className="text-note font-medium text-text-2">
            Run through system shell
          </label>
          <span className="text-small text-text-3">
            Enables pipes, globs and <code>&amp;&amp;</code>. Off runs the command directly (safer).
          </span>
        </div>
        <Switch checked={useShell} onCheckedChange={(v) => onChange('shell', v)} />
      </div>

      {/* Environment variables */}
      <KeyValuePairEditor
        label="Environment variables"
        entries={envObj}
        onChange={(v) => onChange('env', v)}
        addLabel="Add Env Var"
        keyPlaceholder="VAR_NAME"
        valuePlaceholder="value or {{variable}}"
      />

      {/* Timeout */}
      <Input
        label="Timeout (ms)"
        type="number"
        min={0}
        value={String(timeout)}
        onChange={(e) =>
          onChange('timeout', e.target.value === '' ? 30000 : Number(e.target.value))
        }
      />

      {/* Validation */}
      {!command && (
        <p className="text-small text-warn mt-1">&#9888; Command is required</p>
      )}

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        {useShell ? '[shell] ' : ''}{command || '...'} {args}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// DockerExecConfig
// ---------------------------------------------------------------------------

const DOCKER_ACTIONS = [
  { value: 'run', label: 'Run container' },
  { value: 'build', label: 'Build image' },
  { value: 'compose', label: 'Compose up' },
  { value: 'exec', label: 'Exec in container' },
  { value: 'pull', label: 'Pull image' },
  { value: 'push', label: 'Push image' },
]

export function DockerExecConfig({ config, onChange }: ConfigProps) {
  const action = (config.action as string) ?? 'run'
  const image = (config.image as string) ?? ''
  const command = (config.command as string) ?? ''
  const flags = (config.flags as string) ?? ''
  const detached = (config.detached as boolean) ?? false

  const needsImage = ['run', 'build', 'pull', 'push'].includes(action)
  const needsCommand = ['run', 'exec'].includes(action)

  return (
    <div className="flex flex-col gap-4">
      {/* Action selector */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Action
        </label>
        <Select value={action} onValueChange={(v) => onChange('action', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DOCKER_ACTIONS.map((a) => (
              <SelectItem key={a.value} value={a.value}>
                {a.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Image */}
      {needsImage && (
        <ExpressionInput
          label="Image"
          value={image}
          onChange={(e) => onChange('image', e.target.value)}
          placeholder="nginx:latest, myapp:1.0, or {{image}}"
          className="font-mono text-note"
        />
      )}

      {/* Command */}
      {needsCommand && (
        <ExpressionInput
          label="Command"
          value={command}
          onChange={(e) => onChange('command', e.target.value)}
          placeholder="bash -c 'echo hello' or {{command}}"
          className="font-mono text-note"
        />
      )}

      {/* Flags */}
      <ExpressionInput
        label="Flags"
        value={flags}
        onChange={(e) => onChange('flags', e.target.value)}
        placeholder="-p 8080:80 --name mycontainer or {{flags}}"
        className="font-mono text-note"
      />

      {/* Detached toggle */}
      {action === 'run' && (
        <div className="flex items-center justify-between">
          <div className="flex flex-col">
            <span className="text-note font-medium text-text-2">
              Detached mode
            </span>
            <span className="text-small text-text-3">
              Run container in the background (-d)
            </span>
          </div>
          <Switch
            checked={detached}
            onCheckedChange={(v) => onChange('detached', v)}
          />
        </div>
      )}

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3 font-mono">
        docker {action} {flags} {detached && action === 'run' ? '-d ' : ''}{image} {command}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// GitCommandConfig
// ---------------------------------------------------------------------------

const GIT_ACTIONS = [
  { value: 'status', label: 'Status' },
  { value: 'pull', label: 'Pull' },
  { value: 'push', label: 'Push' },
  { value: 'commit', label: 'Commit' },
  { value: 'checkout', label: 'Checkout' },
  { value: 'branch', label: 'Branch' },
  { value: 'log', label: 'Log' },
  { value: 'diff', label: 'Diff' },
]

export function GitCommandConfig({ config, onChange }: ConfigProps) {
  const action = (config.action as string) ?? 'status'
  const repoPath = (config.repoPath as string) ?? ''
  const branch = (config.branch as string) ?? ''
  const message = (config.message as string) ?? ''
  const remote = (config.remote as string) ?? 'origin'

  const needsBranch = ['checkout', 'branch', 'pull', 'push'].includes(action)
  const needsMessage = action === 'commit'
  const needsRemote = ['pull', 'push'].includes(action)

  return (
    <div className="flex flex-col gap-4">
      {/* Action selector */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Action
        </label>
        <Select value={action} onValueChange={(v) => onChange('action', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {GIT_ACTIONS.map((a) => (
              <SelectItem key={a.value} value={a.value}>
                {a.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Repo path */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Repository path"
          value={repoPath}
          onChange={(e) => onChange('repoPath', e.target.value)}
          placeholder="C:\\projects\\my-repo or {{repoPath}}"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            if (window.api?.dialog?.openDirectory) {
              const result = await window.api.dialog.openDirectory({
                title: 'Select repository',
              })
              if (result) onChange('repoPath', result)
            }
          }}
        >
          Browse
        </Button>
      </div>

      {/* Branch */}
      {needsBranch && (
        <ExpressionInput
          label="Branch"
          value={branch}
          onChange={(e) => onChange('branch', e.target.value)}
          placeholder="main, feature/my-branch, or {{branch}}"
        />
      )}

      {/* Commit message */}
      {needsMessage && (
        <ExpressionTextarea
          label="Commit message"
          value={message}
          onChange={(e) => onChange('message', e.target.value)}
          placeholder="feat: add new feature or {{message}}"
          className="min-h-[60px]"
          autoResize
        />
      )}

      {/* Remote */}
      {needsRemote && (
        <ExpressionInput
          label="Remote"
          value={remote}
          onChange={(e) => onChange('remote', e.target.value)}
          placeholder="origin or {{remote}}"
        />
      )}

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3 font-mono">
        git {action}
        {needsRemote ? ` ${remote}` : ''}
        {needsBranch && branch ? ` ${branch}` : ''}
        {needsMessage && message ? ` -m "${message.length > 30 ? message.slice(0, 30) + '...' : message}"` : ''}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// SSHExecConfig
// ---------------------------------------------------------------------------

export function SSHExecConfig({ config, onChange }: ConfigProps) {
  const host = (config.host as string) ?? ''
  const port = (config.port as number) ?? 22
  const username = (config.username as string) ?? ''
  const authMethod = (config.authMethod as string) ?? 'key'
  const keyPath = (config.keyPath as string) ?? ''
  const command = (config.command as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      {/* Host */}
      <ExpressionInput
        label="Host"
        value={host}
        onChange={(e) => onChange('host', e.target.value)}
        placeholder="192.168.1.100, server.example.com, or {{host}}"
      />

      {/* Port */}
      <Input
        label="Port"
        type="number"
        min={1}
        max={65535}
        value={String(port)}
        onChange={(e) =>
          onChange('port', e.target.value === '' ? 22 : Number(e.target.value))
        }
      />

      {/* Username */}
      <ExpressionInput
        label="Username"
        value={username}
        onChange={(e) => onChange('username', e.target.value)}
        placeholder="root, ubuntu, admin, or {{username}}"
      />

      {/* Auth method */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Authentication method
        </label>
        <Tabs value={authMethod} onValueChange={(v) => onChange('authMethod', v)}>
          <TabsList className="w-full">
            <TabsTrigger value="key" className="flex-1 text-small">SSH key</TabsTrigger>
            <TabsTrigger value="password" className="flex-1 text-small">Password</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Key path */}
      {authMethod === 'key' && (
        <div className="flex items-end gap-2">
          <ExpressionInput
            label="Key path"
            value={keyPath}
            onChange={(e) => onChange('keyPath', e.target.value)}
            placeholder="~/.ssh/id_rsa or {{keyPath}}"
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
                  title: 'Select SSH key',
                  filters: [{ name: 'All Files', extensions: ['*'] }],
                })
                if (result) onChange('keyPath', result)
              }
            }}
          >
            Browse
          </Button>
        </div>
      )}

      {/* Command */}
      <ExpressionTextarea
        label="Command"
        value={command}
        onChange={(e) => onChange('command', e.target.value)}
        placeholder="ls -la /var/www or {{command}}"
        className="min-h-[80px] font-mono text-note"
        autoResize
      />

      {/* Validation */}
      {!host && (
        <p className="text-small text-warn mt-1">&#9888; Host is required</p>
      )}

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3 font-mono">
        ssh {username ? `${username}@` : ''}{host || '...'}:{port} {command ? `"${command.length > 40 ? command.slice(0, 40) + '...' : command}"` : ''}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// FTPTransferConfig
// ---------------------------------------------------------------------------

export function FTPTransferConfig({ config, onChange }: ConfigProps) {
  const protocol = (config.protocol as string) ?? 'sftp'
  const host = (config.host as string) ?? ''
  const port = (config.port as number) ?? 22
  const username = (config.username as string) ?? ''
  const remotePath = (config.remotePath as string) ?? ''
  const localPath = (config.localPath as string) ?? ''
  const direction = (config.direction as string) ?? 'download'

  return (
    <div className="flex flex-col gap-4">
      {/* Protocol */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Protocol
        </label>
        <Tabs value={protocol} onValueChange={(v) => {
          onChange('protocol', v)
          onChange('port', v === 'ftp' ? 21 : 22)
        }}>
          <TabsList className="w-full">
            <TabsTrigger value="sftp" className="flex-1 text-small">SFTP</TabsTrigger>
            <TabsTrigger value="ftp" className="flex-1 text-small">FTP</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Host */}
      <ExpressionInput
        label="Host"
        value={host}
        onChange={(e) => onChange('host', e.target.value)}
        placeholder="ftp.example.com or {{host}}"
      />

      {/* Port */}
      <Input
        label="Port"
        type="number"
        min={1}
        max={65535}
        value={String(port)}
        onChange={(e) =>
          onChange('port', e.target.value === '' ? (protocol === 'ftp' ? 21 : 22) : Number(e.target.value))
        }
      />

      {/* Username */}
      <ExpressionInput
        label="Username"
        value={username}
        onChange={(e) => onChange('username', e.target.value)}
        placeholder="ftp-user or {{username}}"
      />

      {/* Direction */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Direction
        </label>
        <Tabs value={direction} onValueChange={(v) => onChange('direction', v)}>
          <TabsList className="w-full">
            <TabsTrigger value="download" className="flex-1 text-small">Download</TabsTrigger>
            <TabsTrigger value="upload" className="flex-1 text-small">Upload</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Remote path */}
      <ExpressionInput
        label="Remote path"
        value={remotePath}
        onChange={(e) => onChange('remotePath', e.target.value)}
        placeholder="/var/www/files/data.csv or {{remotePath}}"
        className="font-mono text-note"
      />

      {/* Local path */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Local path"
          value={localPath}
          onChange={(e) => onChange('localPath', e.target.value)}
          placeholder="C:\\Downloads\\data.csv or {{localPath}}"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            if (direction === 'upload' && window.api?.dialog?.openFile) {
              const result = await window.api.dialog.openFile({
                title: 'Select file to upload',
              })
              if (result) onChange('localPath', result)
            } else if (direction === 'download' && window.api?.dialog?.openDirectory) {
              const result = await window.api.dialog.openDirectory({
                title: 'Select download directory',
              })
              if (result) onChange('localPath', result)
            }
          }}
        >
          Browse
        </Button>
      </div>

      {/* Validation */}
      {!host && (
        <p className="text-small text-warn mt-1">&#9888; Host is required</p>
      )}

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        {protocol.toUpperCase()} {direction === 'download' ? 'Download' : 'Upload'}: {host || '...'}:{port}{' '}
        {direction === 'download'
          ? `${remotePath || '...'} -> ${localPath || '...'}`
          : `${localPath || '...'} -> ${remotePath || '...'}`
        }
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// JsonMergeConfig
// ---------------------------------------------------------------------------

export function JsonMergeConfig({ config, onChange }: ConfigProps) {
  const sourcesRaw = (config.sources as string) ?? '[]'
  const strategy = (config.strategy as string) ?? 'deep'

  // Parse sources as string array
  const sources = useMemo<string[]>(() => {
    try {
      const parsed = JSON.parse(sourcesRaw)
      if (Array.isArray(parsed)) return parsed as string[]
    } catch { /* ignore */ }
    return []
  }, [sourcesRaw])

  const updateSources = (newSources: string[]) => {
    onChange('sources', JSON.stringify(newSources))
  }

  const addSource = () => {
    updateSources([...sources, ''])
  }

  const updateSource = (index: number, value: string) => {
    const newSources = [...sources]
    newSources[index] = value
    updateSources(newSources)
  }

  const removeSource = (index: number) => {
    updateSources(sources.filter((_, i) => i !== index))
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Strategy selector */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Merge strategy
        </label>
        <Select value={strategy} onValueChange={(v) => onChange('strategy', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="deep">Deep merge (recursive)</SelectItem>
            <SelectItem value="shallow">Shallow merge (Object.assign)</SelectItem>
            <SelectItem value="concat">Concat arrays</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Sources list */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          JSON sources
        </label>
        <div className="flex flex-col gap-2">
          {sources.map((source, i) => (
            <div key={i} className="flex items-start gap-1.5">
              <ExpressionTextarea
                value={source}
                onChange={(e) => updateSource(i, e.target.value)}
                placeholder={`{"key": "value"} or {{variable}}`}
                className="min-h-[50px] font-mono text-note flex-1"
                autoResize
              />
              <Button
                variant="ghost"
                size="sm"
                type="button"
                onClick={() => removeSource(i)}
                className="shrink-0 h-9 w-9 p-0 mt-0.5"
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
          onClick={addSource}
          className="w-full mt-1"
        >
          <Plus className="w-3.5 h-3.5" />
          Add JSON source
        </Button>
      </div>

      {/* Help text */}
      <p className="text-small text-text-3 mt-0.5">
        Each source can be a JSON string or a {`{{variable}}`} reference. Sources are merged left to right.
      </p>

      {/* Preview */}
      <div className="rounded-control bg-frost border border-edge px-3 py-2">
        <p className="text-small text-text-3">
          {strategy} merge of {sources.length} source{sources.length !== 1 ? 's' : ''}
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// StringBuilderConfig
// ---------------------------------------------------------------------------

export function StringBuilderConfig({ config, onChange }: ConfigProps) {
  const template = (config.template as string) ?? ''
  const variablesRaw = (config.variables as string) ?? '{}'

  // Parse variables for the editor
  const variablesObj = useMemo<Record<string, string>>(() => {
    try {
      const parsed = JSON.parse(variablesRaw)
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
        return parsed as Record<string, string>
      }
    } catch { /* ignore */ }
    return {}
  }, [variablesRaw])

  // Generate a preview by replacing {{key}} with values
  const preview = useMemo(() => {
    let result = template
    for (const [key, value] of Object.entries(variablesObj)) {
      if (key) {
        result = result.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value || `[${key}]`)
      }
    }
    return result
  }, [template, variablesObj])

  return (
    <div className="flex flex-col gap-4">
      {/* Template */}
      <ExpressionTextarea
        label="Template"
        value={template}
        onChange={(e) => onChange('template', e.target.value)}
        placeholder={'Hello {{name}}, your order #{{orderId}} is ready!'}
        className="min-h-[80px] font-mono text-note"
        autoResize
      />

      {/* Variable reference help */}
      <div className="rounded-small bg-frost border border-edge p-3">
        <label className="text-small font-medium text-text-3">
          Variable syntax
        </label>
        <p className="text-small text-text-3 leading-relaxed mt-1">
          Use {`{{variableName}}`} to insert dynamic values. Variables can reference workflow data or be defined below.
        </p>
      </div>

      {/* Variables editor */}
      <KeyValuePairEditor
        label="Variables"
        entries={variablesObj}
        onChange={(v) => onChange('variables', JSON.stringify(v))}
        addLabel="Add Variable"
        keyPlaceholder="name"
        valuePlaceholder="default value"
      />

      {/* Preview output */}
      <div className="flex flex-col gap-1.5">
        <label className="text-small font-medium text-text-3">
          Preview
        </label>
        <div className="rounded-control bg-frost border border-edge px-3 py-2">
          <p className="text-small text-text-3 break-all whitespace-pre-wrap">
            {preview || '(empty template)'}
          </p>
          <p className="text-small text-text-3 mt-1">
            Length: {preview.length} characters
          </p>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// ConditionalWaitConfig
// ---------------------------------------------------------------------------

const CONDITIONAL_OPERATORS = [
  { value: 'is-truthy', label: 'Is truthy' },
  { value: 'is-falsy', label: 'Is falsy' },
  { value: 'equals', label: 'Equals' },
  { value: 'not-equals', label: 'Not equals' },
  { value: 'contains', label: 'Contains' },
  { value: 'greater-than', label: 'Greater than' },
  { value: 'less-than', label: 'Less than' },
  { value: 'regex-match', label: 'Matches regex' },
]

const NEEDS_VALUE = ['equals', 'not-equals', 'contains', 'greater-than', 'less-than', 'regex-match']

export function ConditionalWaitConfig({ config, onChange }: ConfigProps) {
  const condition = (config.condition as string) ?? ''
  const operator = (config.operator as string) ?? 'is-truthy'
  const value = (config.value as string) ?? ''
  const pollInterval = (config.pollInterval as number) ?? 1000
  const timeout = (config.timeout as number) ?? 30000

  const operatorLabel = CONDITIONAL_OPERATORS.find((o) => o.value === operator)?.label ?? operator
  const needsValue = NEEDS_VALUE.includes(operator)

  // Estimated max iterations
  const maxIterations = timeout > 0 && pollInterval > 0
    ? Math.floor(timeout / pollInterval)
    : 0

  return (
    <div className="flex flex-col gap-4">
      {/* Condition */}
      <ExpressionInput
        label="Condition"
        value={condition}
        onChange={(e) => onChange('condition', e.target.value)}
        placeholder="{{variable}} or expression"
        className="font-mono text-note"
      />

      {/* Operator */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Operator
        </label>
        <Select value={operator} onValueChange={(v) => onChange('operator', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CONDITIONAL_OPERATORS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Value (only for comparison operators) */}
      {needsValue && (
        <ExpressionInput
          label="Value"
          value={value}
          onChange={(e) => onChange('value', e.target.value)}
          placeholder={operator === 'regex-match' ? '^ready$' : 'expected value'}
          className={operator === 'regex-match' ? 'font-mono text-note' : ''}
        />
      )}

      {/* Poll interval slider */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Poll interval
        </label>
        <Slider
          showValue
          min={100}
          max={10000}
          step={100}
          value={[pollInterval]}
          onValueChange={([v]) => onChange('pollInterval', v)}
        />
        <p className="text-small text-text-3">
          Check every {pollInterval >= 1000 ? `${(pollInterval / 1000).toFixed(1).replace(/\.0$/, '')}s` : `${pollInterval}ms`}
        </p>
      </div>

      {/* Timeout */}
      <Input
        label="Timeout (ms)"
        type="number"
        min={0}
        value={String(timeout)}
        onChange={(e) =>
          onChange('timeout', e.target.value === '' ? 30000 : Number(e.target.value))
        }
      />

      {/* Warning for long timeouts */}
      {timeout > 120000 && (
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-small border border-edge">
          <AlertTriangle className="w-3 h-3 text-warn shrink-0" />
          <span className="text-small text-warn">
            Long timeout ({(timeout / 1000).toFixed(0)}s). Consider if a trigger would be more appropriate.
          </span>
        </div>
      )}

      {/* Preview */}
      <div className="rounded-control bg-frost border border-edge px-3 py-2">
        <p className="text-small text-text-3">
          Wait until {condition || '...'} {operatorLabel.toLowerCase()}
          {needsValue ? ` "${value || '...'}"` : ''}
        </p>
        <p className="text-small text-text-3 mt-1">
          Max ~{maxIterations} checks over {timeout >= 1000 ? `${(timeout / 1000).toFixed(0)}s` : `${timeout}ms`}
        </p>
      </div>
    </div>
  )
}
