// ---------------------------------------------------------------------------
// FrostDeck  -  Process / Service node config forms (Enhanced)
// (list-processes, kill-process, start-service, system-info)
// ---------------------------------------------------------------------------

import {
  Cpu,
  HardDrive,
  MemoryStick,
  Wifi,
  AlertTriangle,
  Activity,
  Play,
  Square,
  RefreshCw,
  Skull,
  List,
} from 'lucide-react'
import {
  Input,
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
// ListProcessesConfig — Enhanced
// ---------------------------------------------------------------------------

const SORT_OPTIONS = [
  { value: 'name', label: 'Name' },
  { value: 'pid', label: 'PID' },
  { value: 'cpu', label: 'CPU usage' },
  { value: 'memory', label: 'Memory usage' },
]

export function ListProcessesConfig({ config, onChange }: ConfigProps) {
  const filter = (config.filter as string) ?? ''
  const sortBy = (config.sortBy as string) ?? 'name'
  const maxResults = (config.maxResults as number) ?? 0
  const includeDetails = (config.includeDetails as boolean) ?? true

  return (
    <div className="flex flex-col gap-4">
      <ExpressionInput
        label="Filter by name"
        value={filter}
        onChange={(e) => onChange('filter', e.target.value)}
        placeholder="e.g. chrome, node, python (optional)"
      />
      <p className="text-small text-text-3 -mt-2">
        Leave empty to list all. Supports partial matching and {'{{variable}}'} references.
      </p>

      {/* Sort by */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Sort by
        </label>
        <Select value={sortBy} onValueChange={(v) => onChange('sortBy', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SORT_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Max results */}
      <Input
        label="Max results (0 = all)"
        type="number"
        min={0}
        value={String(maxResults)}
        onChange={(e) => onChange('maxResults', e.target.value === '' ? 0 : Number(e.target.value))}
      />

      {/* Output format hint */}
      <div className="rounded-small bg-frost border border-edge px-3 py-2">
        <p className="text-small font-medium text-text-3 mb-1">
          Output format
        </p>
        <pre className="text-small font-mono text-text-3">
{`[{ pid, name, cpu%, memory${includeDetails ? ', cmd, user' : ''} }]`}
        </pre>
      </div>

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3 flex items-center gap-2">
        <List className="w-3.5 h-3.5 shrink-0 text-text-2" />
        List processes{filter ? ` matching "${filter}"` : ' (all)'}
        {' '} sorted by {sortBy}
        {maxResults > 0 ? ` (max ${maxResults})` : ''}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// KillProcessConfig — Enhanced
// ---------------------------------------------------------------------------

export function KillProcessConfig({ config, onChange }: ConfigProps) {
  const match = (config.match as string) ?? ''
  const matchBy = (config.matchBy as string) ?? 'name'
  const force = (config.force as boolean) ?? false
  const killChildren = (config.killChildren as boolean) ?? false
  const gracePeriod = (config.gracePeriod as number) ?? 5000

  return (
    <div className="flex flex-col gap-4">
      <ExpressionInput
        label={matchBy === 'pid' ? 'Process ID' : 'Process name'}
        value={match}
        onChange={(e) => onChange('match', e.target.value)}
        placeholder={matchBy === 'pid' ? 'e.g. 1234 or {{variable}}' : 'e.g. notepad or {{variable}}'}
      />

      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Match by
        </label>
        <div className="grid grid-cols-2 gap-2">
          {(['name', 'pid'] as const).map((opt) => {
            const active = matchBy === opt
            return (
              <button
                key={opt}
                type="button"
                onClick={() => onChange('matchBy', opt)}
                className={`
                  px-3 py-2 rounded-small text-small font-medium border transition-all cursor-pointer text-center
 ${
                    active
                      ? 'text-text-2 border-edge'
                      : 'bg-transparent text-text-3 border-edge hover:border-control'
                  }
                `}
              >
                {opt === 'name' ? 'Process name' : 'Process ID (PID)'}
              </button>
            )
          })}
        </div>
      </div>

      {/* Options */}
      <div className="flex flex-col gap-2 rounded-small bg-frost border border-edge p-3">
        <div className="flex items-center justify-between">
          <div className="flex flex-col">
            <span className="text-note text-text-2">
              Force kill
            </span>
            <span className="text-small text-text-3">
              SIGKILL instead of SIGTERM
            </span>
          </div>
          <Switch
            checked={force}
            onCheckedChange={(v) => onChange('force', v)}
          />
        </div>
      </div>

      {/* Warnings */}
      {force && (
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-small border border-danger">
          <AlertTriangle className="w-3 h-3 text-danger shrink-0" />
          <span className="text-small text-danger">
            Force kill may cause unsaved data loss
          </span>
        </div>
      )}

      {!match && (
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-small border border-edge">
          <AlertTriangle className="w-3 h-3 text-warn shrink-0" />
          <span className="text-small text-warn">
            Process {matchBy === 'pid' ? 'ID' : 'name'} is required
          </span>
        </div>
      )}

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3 flex items-center gap-2">
        <Skull className="w-3.5 h-3.5 shrink-0 text-danger" />
        {force ? 'Force kill' : 'Kill'} process by {matchBy}: {match || '(not set)'}
        {killChildren ? ' + children' : ''}
        {!force && gracePeriod > 0 ? ` (${gracePeriod / 1000}s grace)` : ''}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// StartServiceConfig — Enhanced
// ---------------------------------------------------------------------------

const SERVICE_ACTIONS = [
  { value: 'start', label: 'Start', icon: Play, color: 'var(--fr-text-2)' },
  { value: 'stop', label: 'Stop', icon: Square, color: 'var(--fr-text-2)' },
  { value: 'restart', label: 'Restart', icon: RefreshCw, color: 'var(--fr-text-2)' },
]

export function StartServiceConfig({ config, onChange }: ConfigProps) {
  const serviceName = (config.serviceName as string) ?? ''
  const action = (config.action as string) ?? 'start'
  const waitForCompletion = (config.waitForCompletion as boolean) ?? true
  const timeout = (config.timeout as number) ?? 30000

  const actionConfig = SERVICE_ACTIONS.find((a) => a.value === action) ?? SERVICE_ACTIONS[0]

  return (
    <div className="flex flex-col gap-4">
      <ExpressionInput
        label="Service name"
        value={serviceName}
        onChange={(e) => onChange('serviceName', e.target.value)}
        placeholder="e.g. wuauserv, Spooler, nginx, or {{serviceName}}"
      />

      {/* Action buttons */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Action
        </label>
        <div className="grid grid-cols-3 gap-2">
          {SERVICE_ACTIONS.map((a) => {
            const active = action === a.value
            const Icon = a.icon
            return (
              <button
                key={a.value}
                type="button"
                onClick={() => onChange('action', a.value)}
                className={`
                  flex items-center justify-center gap-1.5 px-3 py-2 rounded-small text-small font-medium
                  border transition-all cursor-pointer
 ${
                    active
                      ? 'border-opacity-30'
                      : 'bg-transparent text-text-3 border-edge hover:border-control'
                  }
                `}
                style={
                  active
                    ? {
                        color: a.color,
                        borderColor: 'var(--fr-control)',
                      }
                    : undefined
                }
              >
                <Icon className="w-3 h-3" />
                {a.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Validation */}
      {!serviceName && (
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-small border border-edge">
          <AlertTriangle className="w-3 h-3 text-warn shrink-0" />
          <span className="text-small text-warn">
            Service name is required
          </span>
        </div>
      )}

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3 flex items-center gap-2">
        {(() => {
          const Icon = actionConfig.icon
          return <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: actionConfig.color }} />
        })()}
        {action.charAt(0).toUpperCase() + action.slice(1)} service: {serviceName || '(not set)'}
        {waitForCompletion ? ` (wait up to ${timeout / 1000}s)` : ''}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// SystemInfoConfig — Enhanced
// ---------------------------------------------------------------------------

const METRIC_OPTIONS = [
  {
    value: 'all',
    label: 'All metrics',
    icon: Activity,
    color: 'var(--fr-text-2)',
    desc: 'CPU, memory, disk, network, uptime',
  },
  {
    value: 'cpu',
    label: 'CPU',
    icon: Cpu,
    color: 'var(--fr-text-2)',
    desc: 'Usage %, cores, model, speed',
  },
  {
    value: 'memory',
    label: 'Memory',
    icon: MemoryStick,
    color: 'var(--fr-text-2)',
    desc: 'Total, used, free, percentage',
  },
  {
    value: 'disk',
    label: 'Disk',
    icon: HardDrive,
    color: 'var(--fr-text-2)',
    desc: 'Total, used, free per drive',
  },
  {
    value: 'network',
    label: 'Network',
    icon: Wifi,
    color: 'var(--fr-text-2)',
    desc: 'Interfaces, IPs, speed',
  },
]

export function SystemInfoConfig({ config, onChange }: ConfigProps) {
  const metric = (config.metric as string) ?? 'all'
  const outputVariable = (config.outputVariable as string) ?? ''

  const metricConfig = METRIC_OPTIONS.find((m) => m.value === metric) ?? METRIC_OPTIONS[0]

  return (
    <div className="flex flex-col gap-4">
      {/* Metric selector as visual cards */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Metric
        </label>
        <div className="flex flex-col gap-1.5">
          {METRIC_OPTIONS.map((m) => {
            const active = metric === m.value
            const Icon = m.icon
            return (
              <button
                key={m.value}
                type="button"
                onClick={() => onChange('metric', m.value)}
                className={`
                  flex items-center gap-3 px-3 py-2.5 rounded-small text-left
                  border transition-all cursor-pointer
 ${
                    active
                      ? 'border-opacity-30'
                      : 'bg-transparent border-edge hover:border-control'
                  }
                `}
                style={
                  active
                    ? {
                        borderColor: 'var(--fr-control)',
                      }
                    : undefined
                }
              >
                <Icon
                  className="w-4 h-4 shrink-0"
                  style={{ color: active ? m.color : 'var(--fr-text-3)' }}
                />
                <div className="min-w-0">
                  <span
                    className="text-small font-medium block"
                    style={{
                      color: active ? m.color : 'var(--fr-text-2)',
                    }}
                  >
                    {m.label}
                  </span>
                  <span className="text-small text-text-3">
                    {m.desc}
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Output variable */}
      <Input
        label="Output variable (optional)"
        value={outputVariable}
        onChange={(e) => onChange('outputVariable', e.target.value)}
        placeholder="sysInfo"
      />

      {/* Output format hint */}
      <div className="rounded-small bg-frost border border-edge px-3 py-2">
        <p className="text-small font-medium text-text-3 mb-1">
          Output fields
        </p>
        <div className="text-small font-mono text-text-3">
          {metric === 'all' || metric === 'cpu' ? (
            <div>
              <span style={{ color: 'var(--fr-text-2)' }}>cpu</span>: usage, cores, model, speed
            </div>
          ) : null}
          {metric === 'all' || metric === 'memory' ? (
            <div>
              <span style={{ color: 'var(--fr-text-2)' }}>memory</span>: total, used, free, pct
            </div>
          ) : null}
          {metric === 'all' || metric === 'disk' ? (
            <div>
              <span style={{ color: 'var(--fr-text-2)' }}>disk</span>: drives[], total, used, free
            </div>
          ) : null}
          {metric === 'all' || metric === 'network' ? (
            <div>
              <span style={{ color: 'var(--fr-text-2)' }}>network</span>: interfaces[], ip, speed
            </div>
          ) : null}
        </div>
      </div>

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3 flex items-center gap-2">
        {(() => {
          const Icon = metricConfig.icon
          return <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: metricConfig.color }} />
        })()}
        Get system info: {metric === 'all' ? 'all metrics' : metric}
        {outputVariable ? ` -> {{${outputVariable}}}` : ''}
      </div>
    </div>
  )
}
