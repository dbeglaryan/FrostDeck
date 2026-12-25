// ---------------------------------------------------------------------------
// FrostDeck  -  Data node config forms
// (set-variable, transform-data, parse-json)
// ---------------------------------------------------------------------------

import {
  Input,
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
// SetVariableConfig
// ---------------------------------------------------------------------------

export function SetVariableConfig({ config, onChange }: ConfigProps) {
  const name = (config.name as string) ?? ''
  const value = (config.value as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      <Input
        label="Variable name"
        value={name}
        onChange={(e) => onChange('name', e.target.value)}
        placeholder="myVariable"
      />

      <ExpressionInput
        label="Value"
        value={value}
        onChange={(e) => onChange('value', e.target.value)}
        placeholder="Hello or {{otherVar}}"
      />

      {/* Preview */}
      <div className="rounded-control bg-frost border border-edge px-3 py-2">
        <p className="text-small text-text-3 font-mono">
          Set {`{{${name || '...'}}}`} = {value || '...'}
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// TransformDataConfig
// ---------------------------------------------------------------------------

const TRANSFORM_OPERATIONS = [
  { value: 'uppercase', label: 'Uppercase' },
  { value: 'lowercase', label: 'Lowercase' },
  { value: 'trim', label: 'Trim' },
  { value: 'split', label: 'Split' },
  { value: 'join', label: 'Join' },
  { value: 'length', label: 'Length' },
  { value: 'stringify', label: 'Stringify (JSON)' },
  { value: 'keys', label: 'Keys' },
  { value: 'values', label: 'Values' },
  { value: 'replace', label: 'Replace' },
  { value: 'regex-match', label: 'Regex match' },
  { value: 'regex-replace', label: 'Regex replace' },
]

const NEEDS_SEPARATOR = ['split', 'join']
const NEEDS_PATTERN = ['regex-match', 'regex-replace', 'replace']

export function TransformDataConfig({ config, onChange }: ConfigProps) {
  const expression = (config.expression as string) ?? ''
  const operation = (config.operation as string) ?? 'uppercase'
  const separator = (config.separator as string) ?? ''
  const pattern = (config.pattern as string) ?? ''
  const flags = (config.flags as string) ?? 'g'
  const replacement = (config.replacement as string) ?? ''
  const outputVariable = (config.outputVariable as string) ?? ''
  const opLabel = TRANSFORM_OPERATIONS.find((o) => o.value === operation)?.label ?? operation

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Operation
        </label>
        <Select value={operation} onValueChange={(v) => onChange('operation', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TRANSFORM_OPERATIONS.map((op) => (
              <SelectItem key={op.value} value={op.value}>
                {op.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <ExpressionInput
        label="Input"
        value={expression}
        onChange={(e) => onChange('expression', e.target.value)}
        placeholder="{{variable}} or value"
      />

      {NEEDS_SEPARATOR.includes(operation) && (
        <Input
          label="Separator"
          value={separator}
          onChange={(e) => onChange('separator', e.target.value)}
          placeholder={operation === 'split' ? ', or \\n' : ', '}
        />
      )}

      {NEEDS_PATTERN.includes(operation) && (
        <>
          <Input
            label={operation === 'replace' ? 'Search' : 'Pattern'}
            value={pattern}
            onChange={(e) => onChange('pattern', e.target.value)}
            placeholder={operation === 'replace' ? 'text to find' : '\\d+'}
            className="font-mono text-note"
          />
          {operation.startsWith('regex') && (
            <Input
              label="Flags"
              value={flags}
              onChange={(e) => onChange('flags', e.target.value)}
              placeholder="g, i, m"
              className="font-mono text-note"
            />
          )}
          {(operation === 'replace' || operation === 'regex-replace') && (
            <ExpressionInput
              label="Replacement"
              value={replacement}
              onChange={(e) => onChange('replacement', e.target.value)}
              placeholder="replacement text"
            />
          )}
        </>
      )}

      <Input
        label="Output variable"
        value={outputVariable}
        onChange={(e) => onChange('outputVariable', e.target.value)}
        placeholder="result"
      />

      {/* Preview */}
      <div className="rounded-control bg-frost border border-edge px-3 py-2">
        <p className="text-small text-text-3">
          {opLabel}({expression || '...'})
          {outputVariable ? ` -> {{${outputVariable}}}` : ''}
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// ParseJsonConfig
// ---------------------------------------------------------------------------

export function ParseJsonConfig({ config, onChange }: ConfigProps) {
  const input = (config.input as string) ?? ''
  const path = (config.path as string) ?? ''
  const outputVariable = (config.outputVariable as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      <ExpressionInput
        label="Input"
        value={input}
        onChange={(e) => onChange('input', e.target.value)}
        placeholder="{{jsonString}} or variable"
      />

      <Input
        label="JSON path"
        value={path}
        onChange={(e) => onChange('path', e.target.value)}
        placeholder="$.data.items[0].name"
        className="font-mono text-note"
      />

      <p className="text-small text-text-3 leading-relaxed -mt-2">
        Examples: $.name, $.users[0], $.data.items[*].id
      </p>

      <Input
        label="Output variable"
        value={outputVariable}
        onChange={(e) => onChange('outputVariable', e.target.value)}
        placeholder="parsed"
      />

      {/* Preview */}
      <div className="rounded-control bg-frost border border-edge px-3 py-2">
        <p className="text-small text-text-3 font-mono">
          parse({input || '...'})
          {path ? `[${path}]` : ''}
          {outputVariable ? ` -> {{${outputVariable}}}` : ''}
        </p>
      </div>
    </div>
  )
}
