// ---------------------------------------------------------------------------
// FrostDeck  -  Developer Tool node config forms
// (run-npm, run-docker-compose, git-status, env-get, env-set, kill-port,
//  wait-for-port)
// ---------------------------------------------------------------------------

import {
  Input,
  Button,
  Switch,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui'
import { ExpressionInput } from '@/components/workflow/ExpressionInput'

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

// ---------------------------------------------------------------------------
// Shared: styled info / warning blocks
// ---------------------------------------------------------------------------

function InfoBlock({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-control bg-frost border border-edge px-3 py-3">
      <p className="text-small text-text-2 leading-relaxed">
        {children}
      </p>
    </div>
  )
}

function WarningBlock({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-control border border-edge px-3 py-3">
      <p className="text-small text-text-2 leading-relaxed">
        {children}
      </p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// DirectoryPicker — reusable cwd row
// ---------------------------------------------------------------------------

function DirectoryPicker({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string
  value: string
  onChange: (next: string) => void
  placeholder?: string
}) {
  return (
    <div className="flex items-end gap-2">
      <ExpressionInput
        label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        wrapperClassName="flex-1"
      />
      <Button
        variant="secondary"
        size="sm"
        type="button"
        className="shrink-0 h-9"
        onClick={async () => {
          if (window.api.dialog.openDirectory) {
            const result = await window.api.dialog.openDirectory({
              title: `Select ${label.toLowerCase()}`,
            })
            if (result) onChange(result)
          }
        }}
      >
        Browse
      </Button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// RunNpmConfig
// ---------------------------------------------------------------------------

const PACKAGE_MANAGERS = [
  { value: 'auto', label: 'Auto-detect' },
  { value: 'npm', label: 'npm' },
  { value: 'yarn', label: 'yarn' },
  { value: 'pnpm', label: 'pnpm' },
  { value: 'bun', label: 'bun' },
]

export function RunNpmConfig({ config, onChange }: ConfigProps) {
  const cwd = (config.cwd as string) ?? ''
  const command = (config.command as string) ?? 'install'
  const script = (config.script as string) ?? ''
  const packageManager = (config.packageManager as string) ?? 'auto'
  const timeout = (config.timeout as number | undefined)

  return (
    <div className="flex flex-col gap-4">
      <DirectoryPicker
        label="Working directory"
        value={cwd}
        onChange={(v) => onChange('cwd', v)}
        placeholder="Project root"
      />

      <Input
        label="Command"
        value={command}
        onChange={(e) => onChange('command', e.target.value)}
        placeholder="install / run / test / build"
      />

      <Input
        label="Script"
        value={script}
        onChange={(e) => onChange('script', e.target.value)}
        placeholder="Used when command is 'run'"
      />

      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Package manager
        </label>
        <Select value={packageManager} onValueChange={(v) => onChange('packageManager', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PACKAGE_MANAGERS.map((p) => (
              <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Input
        label="Timeout (ms)"
        type="number"
        min={0}
        value={timeout === undefined ? '' : String(timeout)}
        onChange={(e) =>
          onChange('timeout', e.target.value === '' ? undefined : Number(e.target.value))
        }
        placeholder="0 = no timeout"
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// RunDockerComposeConfig
// ---------------------------------------------------------------------------

const COMPOSE_ACTIONS = [
  { value: 'up', label: 'up' },
  { value: 'down', label: 'down' },
  { value: 'restart', label: 'restart' },
  { value: 'logs', label: 'logs' },
  { value: 'ps', label: 'ps' },
  { value: 'build', label: 'build' },
  { value: 'pull', label: 'pull' },
  { value: 'stop', label: 'stop' },
  { value: 'start', label: 'start' },
]

export function RunDockerComposeConfig({ config, onChange }: ConfigProps) {
  const cwd = (config.cwd as string) ?? ''
  const action = (config.action as string) ?? 'up'
  const detached = (config.detached as boolean) ?? true
  const build = (config.build as boolean) ?? false
  const servicesArr = Array.isArray(config.services) ? (config.services as unknown[]).map(String) : []
  const servicesText = servicesArr.join('\n')

  return (
    <div className="flex flex-col gap-4">
      <DirectoryPicker
        label="Working directory"
        value={cwd}
        onChange={(v) => onChange('cwd', v)}
        placeholder="Directory containing docker-compose.yml"
      />

      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Action
        </label>
        <Select value={action} onValueChange={(v) => onChange('action', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {COMPOSE_ACTIONS.map((a) => (
              <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex items-center justify-between">
        <span className="text-note font-medium text-text-2">
          Detached (-d)
        </span>
        <Switch
          checked={detached}
          onCheckedChange={(v) => onChange('detached', v)}
        />
      </div>

      {action === 'up' && (
        <div className="flex items-center justify-between">
          <span className="text-note font-medium text-text-2">
            Build before start (--build)
          </span>
          <Switch
            checked={build}
            onCheckedChange={(v) => onChange('build', v)}
          />
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Services
        </label>
        <textarea
          value={servicesText}
          onChange={(e) => {
            const lines = e.target.value.split('\n').map((l) => l.trim()).filter(Boolean)
            onChange('services', lines)
          }}
          placeholder="web&#10;db&#10;redis"
          className="min-h-[80px] rounded-control bg-frost border border-control px-3 py-2 text-note font-mono text-text"
        />
        <p className="text-small text-text-3">
          One service name per line; leave empty for all services.
        </p>
      </div>

      {!cwd && (
        <p className="text-small text-warn mt-1">&#9888; Working directory is required</p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// GitStatusConfig
// ---------------------------------------------------------------------------

export function GitStatusConfig({ config, onChange }: ConfigProps) {
  const cwd = (config.cwd as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      <DirectoryPicker
        label="Working directory"
        value={cwd}
        onChange={(v) => onChange('cwd', v)}
        placeholder="Current workflow working directory"
      />

      {!cwd && (
        <p className="text-small text-warn mt-1">&#9888; Working directory is required</p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// EnvGetConfig
// ---------------------------------------------------------------------------

const ENV_GET_SCOPES = [
  { value: 'process', label: 'Process' },
  { value: 'user', label: 'User' },
  { value: 'system', label: 'System' },
]

export function EnvGetConfig({ config, onChange }: ConfigProps) {
  const name = (config.name as string) ?? ''
  const scope = (config.scope as string) ?? 'process'

  return (
    <div className="flex flex-col gap-4">
      <Input
        label="Variable name"
        value={name}
        onChange={(e) => onChange('name', e.target.value)}
        placeholder="PATH"
      />

      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Scope
        </label>
        <Select value={scope} onValueChange={(v) => onChange('scope', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ENV_GET_SCOPES.map((s) => (
              <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <InfoBlock>
        user/system scopes are Windows-only.
      </InfoBlock>

      {!name && (
        <p className="text-small text-warn mt-1">&#9888; Variable name is required</p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// EnvSetConfig
// ---------------------------------------------------------------------------

const ENV_SET_SCOPES = [
  { value: 'process', label: 'Process' },
  { value: 'user', label: 'User' },
]

export function EnvSetConfig({ config, onChange }: ConfigProps) {
  const name = (config.name as string) ?? ''
  const value = (config.value as string) ?? ''
  const scope = (config.scope as string) ?? 'process'

  return (
    <div className="flex flex-col gap-4">
      <Input
        label="Variable name"
        value={name}
        onChange={(e) => onChange('name', e.target.value)}
        placeholder="MY_VAR"
      />

      <Input
        label="Value"
        value={value}
        onChange={(e) => onChange('value', e.target.value)}
        placeholder="value"
      />

      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Scope
        </label>
        <Select value={scope} onValueChange={(v) => onChange('scope', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ENV_SET_SCOPES.map((s) => (
              <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <WarningBlock>
        Process scope is in-memory only. User scope (Windows only) persists but takes effect in new processes.
      </WarningBlock>

      {!name && (
        <p className="text-small text-warn mt-1">&#9888; Variable name is required</p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// KillPortConfig
// ---------------------------------------------------------------------------

export function KillPortConfig({ config, onChange }: ConfigProps) {
  const port = (config.port as number | undefined)
  const force = (config.force as boolean) ?? true

  return (
    <div className="flex flex-col gap-4">
      <Input
        label="Port"
        type="number"
        min={1}
        max={65535}
        value={port === undefined ? '' : String(port)}
        onChange={(e) =>
          onChange('port', e.target.value === '' ? undefined : Number(e.target.value))
        }
        placeholder="3000"
      />

      <div className="flex items-center justify-between">
        <span className="text-note font-medium text-text-2">
          Force kill (SIGKILL)
        </span>
        <Switch
          checked={force}
          onCheckedChange={(v) => onChange('force', v)}
        />
      </div>

      {!port && (
        <p className="text-small text-warn mt-1">&#9888; Port is required</p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// WaitForPortConfig
// ---------------------------------------------------------------------------

export function WaitForPortConfig({ config, onChange }: ConfigProps) {
  const port = (config.port as number | undefined)
  const host = (config.host as string) ?? '127.0.0.1'
  const timeout = (config.timeout as number) ?? 60000
  const pollInterval = (config.pollInterval as number) ?? 500

  return (
    <div className="flex flex-col gap-4">
      <Input
        label="Port"
        type="number"
        min={1}
        max={65535}
        value={port === undefined ? '' : String(port)}
        onChange={(e) =>
          onChange('port', e.target.value === '' ? undefined : Number(e.target.value))
        }
        placeholder="3000"
      />

      <Input
        label="Host"
        value={host}
        onChange={(e) => onChange('host', e.target.value)}
        placeholder="127.0.0.1"
      />

      <div className="flex flex-col gap-1.5">
        <Input
          label="Timeout"
          type="number"
          min={100}
          value={String(timeout)}
          onChange={(e) =>
            onChange('timeout', e.target.value === '' ? 60000 : Number(e.target.value))
          }
        />
        <p className="text-small text-text-3">ms</p>
      </div>

      <div className="flex flex-col gap-1.5">
        <Input
          label="Poll interval"
          type="number"
          min={50}
          value={String(pollInterval)}
          onChange={(e) =>
            onChange('pollInterval', e.target.value === '' ? 500 : Number(e.target.value))
          }
        />
        <p className="text-small text-text-3">ms</p>
      </div>

      {!port && (
        <p className="text-small text-warn mt-1">&#9888; Port is required</p>
      )}
    </div>
  )
}
