// ---------------------------------------------------------------------------
// FrostDeck  -  Output node config forms (Enhanced)
// (notification, log-output, write-output, clipboard-copy)
// ---------------------------------------------------------------------------

import { useState, useMemo } from 'react'
import {
  Info,
  AlertTriangle,
  XCircle,
  Bug,
  Volume2,
  Copy,
  Check,
} from 'lucide-react'
import {
  Input,
  Switch,
} from '@/components/ui'
import { ExpressionInput } from '@/components/workflow/ExpressionInput'
import { ExpressionTextarea } from '@/components/workflow/ExpressionTextarea'

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

export function NotificationConfig({ config, onChange }: ConfigProps) {
  const title = (config.title as string) ?? 'FrostDeck'
  const message = (config.message as string) ?? ''
  const urgency = (config.urgency as string) ?? 'normal'
  const timeout = (config.timeout as number) ?? 5000
  const sound = (config.sound as boolean) ?? true

  return (
    <div className="flex flex-col gap-4">
      <ExpressionInput
        label="Title"
        value={title}
        onChange={(e) => onChange('title', e.target.value)}
        placeholder="Notification title"
      />

      <ExpressionTextarea
        label="Message"
        value={message}
        onChange={(e) => onChange('message', e.target.value)}
        placeholder="Notification message... Use {{variable}} for dynamic values"
        className="min-h-[60px]"
        autoResize
      />

      <p className="text-small text-text-3 -mt-2">
        {timeout === 0 ? 'Notification stays until dismissed manually' : `Auto-dismiss after ${timeout / 1000}s`}
      </p>

      {/* Sound toggle */}
      <div className="flex items-center justify-between px-3 py-2 rounded-small bg-frost border border-edge">
        <div className="flex items-center gap-2">
          <Volume2 className="w-3.5 h-3.5 text-text-3" />
          <span className="text-note text-text-2">
            Play sound
          </span>
        </div>
        <Switch
          checked={sound}
          onCheckedChange={(v) => onChange('sound', v)}
        />
      </div>

      {/* Mini notification preview */}
      <div className="flex flex-col gap-1.5">
        <label className="text-small font-medium text-text-3">
          Preview
        </label>
        <div className={`
          rounded-control border px-3 py-2.5 space-y-1
 ${
            urgency === 'critical'
              ? 'border-danger'
              : 'bg-hover border-edge'
          }
        `}>
          <div className="flex items-center gap-1.5">
            {urgency === 'critical' && (
              <AlertTriangle className="w-3 h-3 text-danger" />
            )}
            <p className="text-small font-semibold text-text">
              {title || 'FrostDeck'}
            </p>
            <span className="ml-auto text-small text-text-3">
              {timeout > 0 ? `${timeout / 1000}s` : 'persistent'}
            </span>
          </div>
          <p className="text-small text-text-3 leading-relaxed">
            {message || 'Notification message...'}
          </p>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// LogOutputConfig — Enhanced
// ---------------------------------------------------------------------------

const LOG_LEVELS: {
  value: string
  label: string
  icon: React.ElementType
  color: string
  bg: string
  border: string
}[] = [
  {
    value: 'debug',
    label: 'DEBUG',
    icon: Bug,
    color: 'var(--fr-text-2)',
    bg: 'var(--fr-clear)',
    border: 'var(--fr-control)',
  },
  {
    value: 'info',
    label: 'INFO',
    icon: Info,
    color: 'var(--fr-text-2)',
    bg: 'var(--fr-clear)',
    border: 'var(--fr-control)',
  },
  {
    value: 'warn',
    label: 'WARN',
    icon: AlertTriangle,
    color: 'var(--fr-warn)',
    bg: 'var(--fr-clear)',
    border: 'var(--fr-control)',
  },
  {
    value: 'error',
    label: 'ERROR',
    icon: XCircle,
    color: 'var(--fr-danger)',
    bg: 'var(--fr-clear)',
    border: 'var(--fr-control)',
  },
]

export function LogOutputConfig({ config, onChange }: ConfigProps) {
  const message = (config.message as string) ?? ''
  const level = (config.level as string) ?? 'info'
  const includeTimestamp = (config.includeTimestamp as boolean) ?? true

  const levelConfig = LOG_LEVELS.find((l) => l.value === level) ?? LOG_LEVELS[1]
  // Count variable refs
  const varCount = useMemo(() => {
    const matches = message.match(/\{\{[^}]+\}\}/g)
    return matches ? matches.length : 0
  }, [message])

  return (
    <div className="flex flex-col gap-4">
      <ExpressionTextarea
        label="Message"
        value={message}
        onChange={(e) => onChange('message', e.target.value)}
        placeholder="Log message... Use {{variable}} for dynamic values"
        className="min-h-[80px] font-mono text-small"
        autoResize
      />

      {varCount > 0 && (
        <p className="text-small text-text-2 -mt-2">
          {varCount} variable reference{varCount !== 1 ? 's' : ''} detected
        </p>
      )}

      {/* Level selector as visual buttons */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Level
        </label>
        <div className="grid grid-cols-4 gap-1.5">
          {LOG_LEVELS.map((l) => {
            const active = level === l.value
            const Icon = l.icon
            return (
              <button
                key={l.value}
                type="button"
                onClick={() => onChange('level', l.value)}
                className={`
                  flex flex-col items-center gap-1 px-2 py-2 rounded-small text-small font-medium
                  border transition-all cursor-pointer
 ${
                    active
                      ? `border-[${l.border}]`
                      : 'bg-transparent text-text-3 border-edge hover:border-control'
                  }
                `}
                style={
                  active
                    ? {
                        backgroundColor: l.bg,
                        color: l.color,
                        borderColor: l.border,
                      }
                    : undefined
                }
              >
                <Icon className="w-3.5 h-3.5" />
                {l.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Console preview */}
      <div className="flex flex-col gap-1.5">
        <label className="text-small font-medium text-text-3">
          Console preview
        </label>
        <div
          className="rounded-small px-3 py-2 font-mono text-small border"
          style={{
            backgroundColor: levelConfig.bg,
            borderColor: levelConfig.border,
          }}
        >
          <span style={{ color: levelConfig.color }}>
            [{levelConfig.label}]
          </span>
          {includeTimestamp && (
            <span className="text-text-3"> {new Date().toLocaleTimeString()}</span>
          )}
          <span className="text-text-2">
            {' '}{message || 'Log message...'}
          </span>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// WriteOutputConfig — Enhanced
// ---------------------------------------------------------------------------

export function WriteOutputConfig({ config, onChange }: ConfigProps) {
  const key = (config.key as string) ?? 'result'
  const value = (config.value as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      <Input
        label="Output key"
        value={key}
        onChange={(e) => onChange('key', e.target.value)}
        placeholder="result"
      />
      <p className="text-small text-text-3 -mt-2 font-mono">
        Access as: {'{{'}nodeId.{key || '...'}{'}}'}
      </p>

      <ExpressionTextarea
        label="Value"
        value={value}
        onChange={(e) => onChange('value', e.target.value)}
        placeholder="{{variable}}, static value, or JSON"
        className="min-h-[60px] font-mono text-small"
        autoResize
      />

      {/* Preview */}
      <div className="rounded-control bg-frost border border-edge px-3 py-2">
        <p className="text-small text-text-3 mb-1">
          Output
        </p>
        <p className="text-small text-text-3 font-mono">
          output.{key || '...'} = {value || '...'}
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// ClipboardCopyConfig — Enhanced
// ---------------------------------------------------------------------------

export function ClipboardCopyConfig({ config, onChange }: ConfigProps) {
  const text = (config.text as string) ?? ''
  const [copied, setCopied] = useState(false)

  const charCount = text.length
  const lineCount = text.split('\n').length

  const handleTestCopy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {}
  }

  return (
    <div className="flex flex-col gap-4">
      <ExpressionTextarea
        label="Text to copy"
        value={text}
        onChange={(e) => onChange('text', e.target.value)}
        placeholder="Text to copy to clipboard... Use {{variable}} for dynamic values"
        className="min-h-[100px] font-mono text-small"
        autoResize
      />

      <div className="flex items-center justify-between text-small text-text-3 -mt-2">
        <span>{charCount} chars | {lineCount} line{lineCount !== 1 ? 's' : ''}</span>
        <button
          type="button"
          onClick={handleTestCopy}
          className="flex items-center gap-1 text-text-2 hover:text-text-2 transition-colors cursor-pointer"
        >
          {copied ? (
            <><Check className="w-3 h-3" /> Copied!</>
          ) : (
            <><Copy className="w-3 h-3" /> Test copy</>
          )}
        </button>
      </div>

      {/* Preview */}
      <div className="rounded-control bg-frost border border-edge px-3 py-2 flex items-center gap-2">
        <Copy className="w-3.5 h-3.5 text-ok" />
        <p className="text-small text-text-3 truncate">
          Copy to clipboard: {text ? `"${text.slice(0, 50)}${text.length > 50 ? '...' : ''}"` : '(empty)'}
        </p>
      </div>
    </div>
  )
}
