// ---------------------------------------------------------------------------
// FrostDeck  -  Flow Control node config forms
// (if-else, loop, try-catch, switch-case, parallel, merge)
// ---------------------------------------------------------------------------

import { useState, useCallback, useMemo } from 'react'
import {
  Plus,
  X,
  GitFork,
  GitMerge,
  ChevronUp,
  ChevronDown,
  AlertTriangle,
  Zap,
  Play,
  Clock,
} from 'lucide-react'
import {
  Input,
  Button,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Slider,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Checkbox,
  Switch,
  Badge,
} from '@/components/ui'
import { ExpressionInput } from '@/components/workflow/ExpressionInput'

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

// ---------------------------------------------------------------------------
// Operator list
// ---------------------------------------------------------------------------

const OPERATORS = [
  { value: 'equals', label: 'equals' },
  { value: 'not-equals', label: 'not equals' },
  { value: 'contains', label: 'contains' },
  { value: 'not-contains', label: 'not contains' },
  { value: 'starts-with', label: 'starts with' },
  { value: 'ends-with', label: 'ends with' },
  { value: 'greater-than', label: 'greater than' },
  { value: 'greater-or-equal', label: 'greater or equal' },
  { value: 'less-than', label: 'less than' },
  { value: 'less-or-equal', label: 'less or equal' },
  { value: 'is-empty', label: 'is empty' },
  { value: 'is-not-empty', label: 'is not empty' },
  { value: 'is-truthy', label: 'is truthy' },
]

const UNARY_OPERATORS = ['is-empty', 'is-not-empty', 'is-truthy']

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface Condition {
  field: string
  operator: string
  value: string
  logic: 'and' | 'or'
}

// ---------------------------------------------------------------------------
// Shared Condition Builder
// ---------------------------------------------------------------------------

function ConditionBuilder({
  condition,
  operator,
  value,
  onChangeCondition,
  onChangeOperator,
  onChangeValue,
}: {
  condition: string
  operator: string
  value: string
  onChangeCondition: (v: string) => void
  onChangeOperator: (v: string) => void
  onChangeValue: (v: string) => void
}) {
  const isUnary = UNARY_OPERATORS.includes(operator)

  return (
    <>
      <ExpressionInput
        label="Left operand"
        value={condition}
        onChange={(e) => onChangeCondition(e.target.value)}
        placeholder="{{variable}}"
      />

      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Operator
        </label>
        <Select value={operator} onValueChange={onChangeOperator}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {OPERATORS.map((op) => (
              <SelectItem key={op.value} value={op.value}>
                {op.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {!isUnary && (
        <ExpressionInput
          label="Right operand"
          value={value}
          onChange={(e) => onChangeValue(e.target.value)}
          placeholder="value or {{variable}}"
        />
      )}
    </>
  )
}

// ---------------------------------------------------------------------------
// Test condition helper
// ---------------------------------------------------------------------------

function evaluateCondition(
  _field: string,
  operator: string,
  value: string,
  testValue: string
): boolean {
  const left = testValue
  const right = value
  switch (operator) {
    case 'equals': return left === right
    case 'not-equals': return left !== right
    case 'contains': return left.includes(right)
    case 'not-contains': return !left.includes(right)
    case 'starts-with': return left.startsWith(right)
    case 'ends-with': return left.endsWith(right)
    case 'greater-than': return Number(left) > Number(right)
    case 'greater-or-equal': return Number(left) >= Number(right)
    case 'less-than': return Number(left) < Number(right)
    case 'less-or-equal': return Number(left) <= Number(right)
    case 'is-empty': return left === ''
    case 'is-not-empty': return left !== ''
    case 'is-truthy': return Boolean(left) && left !== '0' && left !== 'false'
    default: return false
  }
}

// ---------------------------------------------------------------------------
// IfElseConfig
// ---------------------------------------------------------------------------

export function IfElseConfig({ config, onChange }: ConfigProps) {
  // Backward compat: support single condition mode
  const condition = (config.condition as string) ?? ''
  const operator = (config.operator as string) ?? 'equals'
  const value = (config.value as string) ?? ''

  // Compound conditions
  const conditions = (config.conditions as Condition[]) ?? []
  const useCompound = conditions.length > 0

  const isUnary = UNARY_OPERATORS.includes(operator)
  const opLabel = OPERATORS.find((o) => o.value === operator)?.label ?? operator

  // Test condition state
  const [testValue, setTestValue] = useState('')
  const [testResult, setTestResult] = useState<boolean | null>(null)

  const handleTestCondition = useCallback(() => {
    if (useCompound && conditions.length > 0) {
      let result = evaluateCondition(
        conditions[0].field,
        conditions[0].operator,
        conditions[0].value,
        testValue
      )
      for (let i = 1; i < conditions.length; i++) {
        const c = conditions[i]
        const partial = evaluateCondition(c.field, c.operator, c.value, testValue)
        if (c.logic === 'and') result = result && partial
        else result = result || partial
      }
      setTestResult(result)
    } else {
      setTestResult(evaluateCondition(condition, operator, value, testValue))
    }
  }, [useCompound, conditions, condition, operator, value, testValue])

  // Live-evaluated branch chip as the user types a Test value.
  const liveBranch = useMemo<boolean | null>(() => {
    if (!testValue) return null
    if (useCompound && conditions.length > 0) {
      let result = evaluateCondition(
        conditions[0].field,
        conditions[0].operator,
        conditions[0].value,
        testValue,
      )
      for (let i = 1; i < conditions.length; i++) {
        const c = conditions[i]
        const partial = evaluateCondition(c.field, c.operator, c.value, testValue)
        if (c.logic === 'and') result = result && partial
        else result = result || partial
      }
      return result
    }
    return evaluateCondition(condition, operator, value, testValue)
  }, [testValue, useCompound, conditions, condition, operator, value])

  const addCondition = () => {
    if (!useCompound) {
      // Migrate single condition to compound
      const initial: Condition[] = [
        { field: condition, operator, value, logic: 'and' },
        { field: '', operator: 'equals', value: '', logic: 'and' },
      ]
      onChange('conditions', initial)
    } else {
      onChange('conditions', [
        ...conditions,
        { field: '', operator: 'equals', value: '', logic: 'and' },
      ])
    }
  }

  const removeCondition = (index: number) => {
    const next = conditions.filter((_, i) => i !== index)
    if (next.length <= 1) {
      // Revert to single condition mode
      if (next.length === 1) {
        onChange('condition', next[0].field)
        onChange('operator', next[0].operator)
        onChange('value', next[0].value)
      }
      onChange('conditions', [])
    } else {
      onChange('conditions', next)
    }
  }

  const updateCondition = (
    index: number,
    key: keyof Condition,
    val: string
  ) => {
    const next = [...conditions]
    next[index] = { ...next[index], [key]: val }
    onChange('conditions', next)
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Single condition mode */}
      {!useCompound && (
        <ConditionBuilder
          condition={condition}
          operator={operator}
          value={value}
          onChangeCondition={(v) => onChange('condition', v)}
          onChangeOperator={(v) => onChange('operator', v)}
          onChangeValue={(v) => onChange('value', v)}
        />
      )}

      {/* Compound conditions */}
      {useCompound && (
        <div className="flex flex-col gap-3">
          <label className="text-note font-medium text-text-2">
            Conditions
          </label>
          {conditions.map((c, i) => {
            const cIsUnary = UNARY_OPERATORS.includes(c.operator)
            return (
              <div
                key={i}
                className="flex flex-col gap-2 rounded-small bg-frost border border-edge p-3"
              >
                {/* Logic connector (not shown for first) */}
                {i > 0 && (
                  <div className="flex items-center gap-2 -mt-1 mb-1">
                    <Select
                      value={c.logic}
                      onValueChange={(v) =>
                        updateCondition(i, 'logic', v)
                      }
                    >
                      <SelectTrigger className="w-20 h-7 text-small">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="and">AND</SelectItem>
                        <SelectItem value="or">OR</SelectItem>
                      </SelectContent>
                    </Select>
                    <div className="flex-1 h-px bg-line" />
                    <Button
                      variant="ghost"
                      size="sm"
                      type="button"
                      onClick={() => removeCondition(i)}
                      className="shrink-0 h-7 w-7 p-0"
                    >
                      <X className="w-3 h-3" />
                    </Button>
                  </div>
                )}
                {i === 0 && conditions.length > 1 && (
                  <div className="flex items-center justify-end -mt-1 mb-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      type="button"
                      onClick={() => removeCondition(i)}
                      className="shrink-0 h-7 w-7 p-0"
                    >
                      <X className="w-3 h-3" />
                    </Button>
                  </div>
                )}

                <ExpressionInput
                  value={c.field}
                  onChange={(e) =>
                    updateCondition(i, 'field', e.target.value)
                  }
                  placeholder="{{variable}}"
                />
                <Select
                  value={c.operator}
                  onValueChange={(v) =>
                    updateCondition(i, 'operator', v)
                  }
                >
                  <SelectTrigger className="h-9 text-small">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {OPERATORS.map((op) => (
                      <SelectItem key={op.value} value={op.value}>
                        {op.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {!cIsUnary && (
                  <ExpressionInput
                    value={c.value}
                    onChange={(e) =>
                      updateCondition(i, 'value', e.target.value)
                    }
                    placeholder="value or {{variable}}"
                  />
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Add Condition button */}
      <Button
        variant="secondary"
        size="sm"
        type="button"
        onClick={addCondition}
        className="w-full"
      >
        <Plus className="w-3.5 h-3.5" />
        Add condition
      </Button>

      {/* Variable hint */}
      <p className="text-small text-text-3 mt-0.5">
        Use {'{{variableName}}'} for dynamic variables. Supports AND/OR compound conditions.
      </p>

      {/* Help text */}
      {!useCompound && (
        <p className="text-small text-text-3 mt-0.5">
          {['equals', 'not-equals'].includes(operator) ? 'Comparison: checks exact value match' :
           ['contains', 'not-contains', 'starts-with', 'ends-with'].includes(operator) ? 'Text: checks string content' :
           ['greater-than', 'greater-or-equal', 'less-than', 'less-or-equal'].includes(operator) ? 'Numeric: compares numerical values' :
           'State: checks value presence or truthiness'}
        </p>
      )}

      {/* Test Condition */}
      <div className="flex flex-col gap-2 rounded-small bg-frost border border-edge p-3">
        <label className="text-small font-medium text-text-3">
          Test condition
        </label>
        <div className="flex items-end gap-2">
          <Input
            value={testValue}
            onChange={(e) => {
              setTestValue(e.target.value)
              setTestResult(null)
            }}
            placeholder="Enter a sample value..."
            wrapperClassName="flex-1"
          />
          <Button
            variant="secondary"
            size="sm"
            type="button"
            className="shrink-0 h-9"
            onClick={handleTestCondition}
          >
            <Play className="w-3 h-3" />
            Test
          </Button>
        </div>
        {testResult !== null && (
          <div
            className={`rounded-small px-3 py-1.5 text-small font-medium ${
              testResult
                ? 'text-ok'
                : 'text-danger'
            }`}
          >
            Would evaluate to: {testResult ? 'true' : 'false'}
          </div>
        )}
        {/* Live branch chip as user types */}
        {testResult === null && liveBranch !== null && (
          <div
            data-testid="live-branch-chip"
            className={`rounded-small px-3 py-1.5 text-small font-medium ${
              liveBranch
                ? 'text-ok'
                : 'text-danger'
            }`}
          >
            {liveBranch ? '\u2713 True branch will fire' : '\u2717 False branch will fire'}
          </div>
        )}
      </div>

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        {useCompound && conditions.length > 0 ? (
          <>
            If{' '}
            {conditions.map((c, i) => {
              const cOp =
                OPERATORS.find((o) => o.value === c.operator)?.label ??
                c.operator
              const cIsUnary = UNARY_OPERATORS.includes(c.operator)
              return (
                <span key={i}>
                  {i > 0 && (
                    <span className="text-text-3 opacity-60">
                      {' '}{c.logic.toUpperCase()}{' '}
                    </span>
                  )}
                  {c.field || '...'} {cOp}
                  {!cIsUnary && ` '${c.value || '...'}'`}
                </span>
              )
            })}
          </>
        ) : (
          <>
            If {condition || '...'} {opLabel}
            {!isUnary && ` '${value || '...'}'`}
          </>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// LoopConfig
// ---------------------------------------------------------------------------

export function LoopConfig({ config, onChange }: ConfigProps) {
  const mode = (config.mode as string) ?? 'count'
  const count = (config.count as number) ?? 5
  const items = (config.items as string) ?? ''
  const maxIterations = (config.maxIterations as number) ?? 10000

  // Condition-mode fields
  const condition = (config.condition as string) ?? ''
  const operator = (config.operator as string) ?? 'equals'
  const value = (config.value as string) ?? ''
  const opLabel = OPERATORS.find((o) => o.value === operator)?.label ?? operator
  const isUnary = UNARY_OPERATORS.includes(operator)
  const delayBetweenIterations = (config.delayBetweenIterations as number) ?? 0

  // Preview items for for-each mode. This mirrors what the runner would
  // iterate over — parsed against the literal expression string. Since
  // ConfigProps doesn't expose last-run nodeOutputs, if the expression is
  // a template like {{nodeId.field}} we fall back to an "unavailable" note.
  const previewItems = useMemo(() => {
    if (mode !== 'items' && mode !== 'for-each') return null
    if (!items) return null
    // If the expression is a template reference (e.g. {{nodeId.items}}),
    // we cannot evaluate it here without prior-run data.
    if (items.includes('{{')) return { templated: true }
    try {
      const parsed = JSON.parse(items)
      if (Array.isArray(parsed)) {
        return {
          total: parsed.length,
          preview: parsed.slice(0, 3).map((item: unknown) =>
            typeof item === 'object' ? JSON.stringify(item) : String(item)
          ),
          hasMore: parsed.length > 3,
        }
      }
    } catch {
      // Not JSON, try comma-separated
      const parts = items.split(',').map((s) => s.trim()).filter(Boolean)
      if (parts.length > 0) {
        return {
          total: parts.length,
          preview: parts.slice(0, 3),
          hasMore: parts.length > 3,
        }
      }
    }
    return null
  }, [mode, items])

  // Iteration count preview
  const iterationPreview = useMemo(() => {
    if (mode === 'count') return count
    if (
      (mode === 'items' || mode === 'for-each') &&
      previewItems &&
      'total' in previewItems
    )
      return previewItems.total
    return null
  }, [mode, count, previewItems])

  let preview = ''
  if (mode === 'count') preview = `Loop ${count} time${count !== 1 ? 's' : ''}`
  else if (mode === 'condition')
    preview = `Loop while ${condition || '...'} ${opLabel}${!isUnary ? ` '${value || '...'}'` : ''}`
  else if (mode === 'until-error')
    preview = 'Loop until the body throws (exits cleanly on first error)'
  else preview = `Loop over each item in ${items || '...'}`

  return (
    <div className="flex flex-col gap-4">
      <Tabs
        value={mode}
        onValueChange={(v) => onChange('mode', v)}
      >
        <TabsList className="w-full">
          <TabsTrigger value="count" className="flex-1">Count</TabsTrigger>
          <TabsTrigger value="condition" className="flex-1">While</TabsTrigger>
          <TabsTrigger value="items" className="flex-1">For-Each</TabsTrigger>
          <TabsTrigger value="until-error" className="flex-1">Until err</TabsTrigger>
        </TabsList>

        <TabsContent value="count">
          <div className="flex flex-col gap-4">
            <Input
              label="Iterations"
              type="number"
              min={1}
              value={String(count)}
              onChange={(e) =>
                onChange('count', e.target.value === '' ? 1 : Number(e.target.value))
              }
            />
          </div>
        </TabsContent>

        <TabsContent value="condition">
          <div className="flex flex-col gap-4">
            <ConditionBuilder
              condition={condition}
              operator={operator}
              value={value}
              onChangeCondition={(v) => onChange('condition', v)}
              onChangeOperator={(v) => onChange('operator', v)}
              onChangeValue={(v) => onChange('value', v)}
            />
          </div>
        </TabsContent>

        <TabsContent value="items">
          <div className="flex flex-col gap-4">
            <ExpressionInput
              label="Items"
              value={items}
              onChange={(e) => onChange('items', e.target.value)}
              placeholder="item1, item2, item3 or {{variable}}"
            />

            {/* Preview Items — literal array/CSV preview */}
            {previewItems?.preview && (
              <div className="rounded-small bg-frost border border-edge p-3">
                <label className="text-small font-medium text-text-3">
                  Would iterate {previewItems.total} time{previewItems.total !== 1 ? 's' : ''}
                </label>
                <div className="flex flex-col gap-1 mt-1.5">
                  {previewItems.preview.map((item, i) => (
                    <div
                      key={i}
                      className="text-small font-mono text-text-2 truncate"
                    >
                      <span className="text-text-3 mr-1.5">{i + 1}.</span>
                      {item}
                    </div>
                  ))}
                  {previewItems.hasMore && (
                    <span className="text-small text-text-3">
                      ...and {previewItems.total - 3} more
                    </span>
                  )}
                </div>
              </div>
            )}
            {/* Templated expression: no prior-run data to sample. */}
            {previewItems && 'templated' in previewItems && (
              <div className="rounded-small bg-frost border border-edge p-3 text-small text-text-3">
                No sample data yet, run the workflow once to preview how many iterations this expression would produce.
              </div>
            )}

          </div>
        </TabsContent>

        <TabsContent value="until-error">
          <div className="flex flex-col gap-3 rounded-small bg-frost border border-edge p-3">
            <p className="text-small text-text-2">
              Run the loop body repeatedly until it throws. The first error stops the
              loop cleanly (no workflow failure): the output sets{' '}
              <code className="font-mono">failureCaught: true</code> and the recorded
              error message.
            </p>
            <p className="text-small text-text-3">
              Tip: this is useful for polling loops where &quot;still trying&quot; is
              a thrown error and success means the loop body returned normally.
            </p>
          </div>
        </TabsContent>
      </Tabs>

      {/* Iteration counter preview */}
      {iterationPreview != null && (
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-small border border-edge">
          <Zap className="w-3 h-3 text-text-2" />
          <span className="text-small text-text-2">
            Will iterate {iterationPreview.toLocaleString()} time{iterationPreview !== 1 ? 's' : ''}
          </span>
        </div>
      )}

      {/* Delay between iterations */}
      <Input
        label="Delay between iterations (ms)"
        type="number"
        min={0}
        value={String(delayBetweenIterations)}
        onChange={(e) =>
          onChange(
            'delayBetweenIterations',
            e.target.value === '' ? 0 : Number(e.target.value)
          )
        }
        placeholder="0"
      />
      {delayBetweenIterations > 0 && (
        <p className="text-small text-text-3 -mt-2">
          <Clock className="w-3 h-3 inline mr-0.5 -mt-0.5" />
          Throttled: {delayBetweenIterations >= 1000
            ? `${(delayBetweenIterations / 1000).toFixed(1).replace(/\.0$/, '')}s`
            : `${delayBetweenIterations}ms`} between each iteration
        </p>
      )}

      <Input
        label="Max iterations (safety)"
        type="number"
        min={1}
        value={String(maxIterations)}
        onChange={(e) =>
          onChange(
            'maxIterations',
            e.target.value === '' ? 10000 : Number(e.target.value)
          )
        }
      />

      {/* Validations */}
      {mode === 'count' && count <= 0 && (
        <p className="text-small text-warn mt-1">&#9888; Count must be greater than 0</p>
      )}
      {maxIterations > 1000 && (
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-small border border-edge">
          <AlertTriangle className="w-3 h-3 text-warn" />
          <span className="text-small text-warn">
            Max iterations set to {maxIterations.toLocaleString()} - high values may cause performance issues
          </span>
        </div>
      )}
      {maxIterations > 100000 && (
        <p className="text-small text-warn mt-1">&#9888; Very high max iterations ({maxIterations.toLocaleString()}) may cause performance issues</p>
      )}

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        {preview}
        {delayBetweenIterations > 0 ? ` | ${delayBetweenIterations}ms delay` : ''}
      </div>
    </div>
  )
}

export function TryCatchConfig({ config, onChange }: ConfigProps) {
  const retries = (config.retries as number) ?? 0
  const retryDelay = (config.retryDelay as number) ?? 1000
  const backoffType = (config.backoffType as string) ?? 'constant'

  const delayStr =
    retryDelay >= 1000
      ? `${(retryDelay / 1000).toFixed(1).replace(/\.0$/, '')}s`
      : `${retryDelay}ms`

  // Compute a per-attempt delay based on backoffType for the timeline preview.
  const delayFor = (attemptIndex: number): number => {
    if (backoffType === 'exponential' || backoffType === 'exponential-jitter') {
      return retryDelay * Math.pow(2, attemptIndex)
    }
    return retryDelay
  }
  const formatDelay = (ms: number): string =>
    ms >= 1000 ? `${(ms / 1000).toFixed(1).replace(/\.0$/, '')}s` : `${ms}ms`

  // Build retry timeline
  const timeline = useMemo(() => {
    if (retries <= 0) return null
    const steps: string[] = ['Attempt 1']
    for (let i = 0; i < retries; i++) {
      const d = delayFor(i)
      const label =
        backoffType === 'exponential-jitter'
          ? `${formatDelay(d)} (\u00b110%) delay`
          : `${formatDelay(d)} delay`
      steps.push(label)
      steps.push(`Attempt ${i + 2}`)
    }
    return steps
  }, [retries, retryDelay, backoffType])

  return (
    <div className="flex flex-col gap-4">
      <Slider
        label="Retry count"
        showValue
        min={0}
        max={10}
        step={1}
        value={[retries]}
        onValueChange={([v]) => onChange('retries', v)}
      />

      {retries > 0 && (
        <>
          <Input
            label="Retry delay (ms)"
            type="number"
            min={0}
            value={String(retryDelay)}
            onChange={(e) =>
              onChange(
                'retryDelay',
                e.target.value === '' ? 0 : Number(e.target.value)
              )
            }
          />

          {/* Backoff type */}
          <div className="flex flex-col gap-1.5">
            <label className="text-note font-medium text-text-2">
              Backoff type
            </label>
            <Select value={backoffType} onValueChange={(v) => onChange('backoffType', v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="constant">Same delay every time</SelectItem>
                <SelectItem value="exponential">Doubles on each retry</SelectItem>
                <SelectItem value="exponential-jitter">Doubles, with 10% chance variation</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-small text-text-3">
              {backoffType === 'constant'
                ? `Each retry waits ${delayStr}.`
                : backoffType === 'exponential'
                  ? `Delay doubles on each retry (${delayStr}, ${formatDelay(retryDelay * 2)}, ${formatDelay(retryDelay * 4)}, ...).`
                  : `Exponential backoff plus \u00b110% random jitter.`}
            </p>
          </div>

          {/* Visual retry timeline */}
          {timeline && (
            <div className="flex flex-col gap-1.5">
              <label className="text-small font-medium text-text-3">
                Retry timeline
              </label>
              <div className="flex items-center gap-1 flex-wrap px-3 py-2 rounded-small bg-frost border border-edge">
                {timeline.map((step, i) => (
                  <span key={i} className="flex items-center gap-1">
                    {i > 0 && (
                      <span className="text-text-3">{'\u2192'}</span>
                    )}
                    <span
                      className={`text-small ${
                        step.includes('Attempt')
                          ? 'text-text-2 font-medium'
                          : 'text-text-3'
                      }`}
                    >
                      {step}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Help text */}
      <p className="text-small text-text-3 mt-0.5">
        {retries === 0
          ? 'If the try block fails, execution moves to the catch branch immediately.'
          : `On failure, retries up to ${retries} time${retries !== 1 ? 's' : ''} with ${delayStr} between each attempt before moving to catch.`}
      </p>

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        {retries === 0
          ? 'Try (no retries)'
          : `Try with ${retries} retr${retries === 1 ? 'y' : 'ies'} (${delayStr} delay)`}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// SwitchCaseConfig
// ---------------------------------------------------------------------------

const CASE_TYPES = [
  { value: 'exact', label: 'Exact match' },
  { value: 'contains', label: 'Contains' },
  { value: 'regex', label: 'Regex' },
  { value: 'numeric-range', label: 'Numeric range' },
  { value: 'is-type', label: 'Is type' },
]

// Inline evaluator that mirrors the runner's switchCaseMatches() helper.
function switchCaseMatchesLocal(
  expression: string,
  caseValue: string,
  matchType: string,
): boolean {
  switch (matchType) {
    case 'regex': {
      try {
        return new RegExp(caseValue).test(expression)
      } catch {
        return false
      }
    }
    case 'contains':
      return expression.includes(caseValue)
    case 'numeric-range': {
      const n = Number(expression)
      if (Number.isNaN(n)) return false
      const trimmed = caseValue.trim()
      const comp = trimmed.match(/^(>=|<=|==|=|>|<)\s*(-?\d+(?:\.\d+)?)$/)
      if (comp) {
        const op = comp[1]
        const t = Number(comp[2])
        if (op === '>=') return n >= t
        if (op === '<=') return n <= t
        if (op === '>') return n > t
        if (op === '<') return n < t
        return n === t
      }
      const range = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*-\s*(-?\d+(?:\.\d+)?)$/)
      if (range) {
        return n >= Number(range[1]) && n <= Number(range[2])
      }
      const s = Number(trimmed)
      return !Number.isNaN(s) && n === s
    }
    case 'is-type': {
      const t = caseValue.trim().toLowerCase()
      const raw = expression
      if (t === 'null') return raw === '' || raw === 'null' || raw === 'undefined'
      if (t === 'boolean') return raw === 'true' || raw === 'false'
      if (t === 'number') return raw !== '' && !Number.isNaN(Number(raw))
      if (t === 'array') {
        const r = raw.trim()
        if (!r.startsWith('[') || !r.endsWith(']')) return false
        try { return Array.isArray(JSON.parse(r)) } catch { return false }
      }
      if (t === 'object') {
        const r = raw.trim()
        if (!r.startsWith('{') || !r.endsWith('}')) return false
        try { const p = JSON.parse(r); return typeof p === 'object' && p !== null && !Array.isArray(p) } catch { return false }
      }
      if (t === 'string') {
        if (raw === '' || raw === 'null' || raw === 'undefined') return false
        if (raw === 'true' || raw === 'false') return false
        if (!Number.isNaN(Number(raw)) && raw.trim() !== '') return false
        return true
      }
      return false
    }
    case 'exact':
    default:
      return expression === caseValue
  }
}

// A case entry may be a plain string (legacy) or {value, matchType}.
type CaseEntry = { value: string; matchType?: string }

function normalizeCase(c: unknown): CaseEntry {
  if (typeof c === 'string') return { value: c }
  if (typeof c === 'object' && c !== null && 'value' in c) {
    const o = c as Record<string, unknown>
    return {
      value: String(o.value ?? ''),
      matchType: typeof o.matchType === 'string' ? o.matchType : undefined,
    }
  }
  return { value: '' }
}

export function SwitchCaseConfig({ config, onChange }: ConfigProps) {
  const expression = (config.expression as string) ?? ''
  const rawCases = (config.cases as unknown[]) ?? ['value1', 'value2']
  const hasDefault = (config.hasDefault as boolean) ?? true
  const caseSensitive = (config.caseSensitive as boolean) ?? true
  const defaultCaseType = (config.caseType as string) ?? 'exact'

  const cases: CaseEntry[] = useMemo(
    () => rawCases.map((c) => normalizeCase(c)),
    [rawCases],
  )

  // Test value input (live) — highlights the matching case.
  const [testValue, setTestValue] = useState('')
  const matchedIndex = useMemo(() => {
    if (!testValue) return null
    for (let i = 0; i < cases.length; i++) {
      const c = cases[i]
      const mt = c.matchType ?? defaultCaseType
      if (switchCaseMatchesLocal(testValue, c.value, mt)) return i
    }
    return -1 // will hit default
  }, [testValue, cases, defaultCaseType])

  const writeCases = (next: CaseEntry[]) => {
    // Preserve plain string when matchType is the default, otherwise emit obj.
    const serialised = next.map((c) =>
      c.matchType && c.matchType !== defaultCaseType
        ? { value: c.value, matchType: c.matchType }
        : c.value,
    )
    onChange('cases', serialised)
  }

  const addCase = () => writeCases([...cases, { value: '' }])

  const removeCase = (index: number) => {
    const next = cases.filter((_, i) => i !== index)
    writeCases(next.length > 0 ? next : [{ value: '' }])
  }

  const updateCase = (index: number, value: string) => {
    const next = cases.map((c, i) => (i === index ? { ...c, value } : c))
    writeCases(next)
  }

  const updateCaseMatchType = (index: number, matchType: string) => {
    const next = cases.map((c, i) => (i === index ? { ...c, matchType } : c))
    writeCases(next)
  }

  const moveCase = (index: number, direction: 'up' | 'down') => {
    const swapIndex = direction === 'up' ? index - 1 : index + 1
    if (swapIndex < 0 || swapIndex >= cases.length) return
    const next = [...cases]
    const temp = next[index]
    next[index] = next[swapIndex]
    next[swapIndex] = temp
    writeCases(next)
  }

  return (
    <div className="flex flex-col gap-4">
      <ExpressionInput
        label="Expression"
        value={expression}
        onChange={(e) => onChange('expression', e.target.value)}
        placeholder="{{variable}} or expression"
      />

      {/* Test value input — live-highlights matching case */}
      <div className="flex flex-col gap-1.5 rounded-small bg-frost border border-edge p-3">
        <label className="text-small font-medium text-text-3">
          Test value
        </label>
        <Input
          value={testValue}
          onChange={(e) => setTestValue(e.target.value)}
          placeholder="Type a value to find the matching case..."
          data-testid="switch-test-value"
        />
        {testValue && (
          <div
            data-testid="switch-live-match"
            className={`rounded-small px-2.5 py-1 text-small font-medium ${
              matchedIndex === null || matchedIndex === -1
                ? 'bg-hover text-text-3'
                : 'text-ok'
            }`}
          >
            {matchedIndex === -1
              ? 'Matches default branch'
              : matchedIndex !== null
                ? `Matches case ${matchedIndex + 1}`
                : ''}
          </div>
        )}
      </div>

      {/* Default case type selector */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Default match type
        </label>
        <Select value={defaultCaseType} onValueChange={(v) => onChange('caseType', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CASE_TYPES.map((ct) => (
              <SelectItem key={ct.value} value={ct.value}>
                {ct.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-small text-text-3">
          {defaultCaseType === 'exact' ? 'Values must match exactly' :
           defaultCaseType === 'contains' ? 'Expression must contain the case value' :
           defaultCaseType === 'regex' ? 'Case values are regular expressions' :
           defaultCaseType === 'numeric-range' ? 'Case values are numeric ranges (e.g. 1-10 or >=50)' :
           'Case values name a type (string/number/boolean/null/array/object)'}
        </p>
      </div>

      {/* Case sensitive toggle */}
      <div className="flex items-center justify-between">
        <span className="text-note font-medium text-text-2">
          Case sensitive
        </span>
        <Switch
          checked={caseSensitive}
          onCheckedChange={(v) => onChange('caseSensitive', v)}
        />
      </div>

      {/* Cases with reorder + per-case matchType */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Cases
        </label>
        <div className="flex flex-col gap-2">
          {cases.map((c, i) => {
            const effectiveType = c.matchType ?? defaultCaseType
            const isMatched = matchedIndex === i
            return (
              <div
                key={i}
                className={`flex flex-col gap-1.5 group rounded-small p-1.5 border transition-colors ${
                  isMatched
                    ? 'border-edge'
                    : 'bg-hover border-edge hover:border-control'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  {/* Reorder controls */}
                  <div className="flex flex-col shrink-0">
                    <button
                      type="button"
                      disabled={i === 0}
                      onClick={() => moveCase(i, 'up')}
                      className="text-text-3 hover:text-text-3 disabled:opacity-20 disabled:cursor-not-allowed h-3.5"
                    >
                      <ChevronUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={i === cases.length - 1}
                      onClick={() => moveCase(i, 'down')}
                      className="text-text-3 hover:text-text-3 disabled:opacity-20 disabled:cursor-not-allowed h-3.5"
                    >
                      <ChevronDown className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Output handle badge */}
                  <Badge
                    className="shrink-0 text-small px-1.5 py-0"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--fr-text-2) 12%, transparent)',
                      color: 'var(--fr-text-2)',
                      borderColor: 'color-mix(in srgb, var(--fr-text-2) 25%, transparent)',
                    }}
                  >
                    {i + 1}
                  </Badge>

                  <ExpressionInput
                    value={c.value}
                    onChange={(e) => updateCase(i, e.target.value)}
                    placeholder={
                      effectiveType === 'regex'
                        ? `Pattern ${i + 1} (e.g. ^error.*)`
                        : effectiveType === 'numeric-range'
                          ? `Range ${i + 1} (e.g. 1-10 or >=50)`
                          : effectiveType === 'is-type'
                            ? `Type ${i + 1} (string/number/boolean/null/array/object)`
                            : `Case ${i + 1} value`
                    }
                    wrapperClassName="flex-1"
                  />

                  {cases.length > 1 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      type="button"
                      onClick={() => removeCase(i)}
                      className="shrink-0 h-8 w-8 p-0 opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <X className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>

                {/* Per-case matchType override */}
                <div className="flex items-center gap-1.5 pl-6">
                  <span className="text-small text-text-3">
                    match
                  </span>
                  <Select
                    value={effectiveType}
                    onValueChange={(v) => updateCaseMatchType(i, v)}
                  >
                    <SelectTrigger className="h-6 text-small w-[140px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CASE_TYPES.map((ct) => (
                        <SelectItem key={ct.value} value={ct.value}>
                          {ct.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )
          })}
        </div>
        <Button
          variant="secondary"
          size="sm"
          type="button"
          onClick={addCase}
          className="mt-1 w-full"
        >
          <Plus className="w-3.5 h-3.5" />
          Add case
        </Button>
      </div>

      {/* Default case */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Checkbox
            label="Include default case"
            checked={hasDefault}
            onCheckedChange={(v) => onChange('hasDefault', v === true)}
          />
          {hasDefault && (
            <Badge
              className="text-small px-1.5 py-0"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--fr-text) 6%, transparent)',
                color: 'color-mix(in srgb, var(--fr-text) 40%, transparent)',
                borderColor: 'color-mix(in srgb, var(--fr-text) 10%, transparent)',
              }}
            >
              {cases.length + 1}
            </Badge>
          )}
        </div>
      </div>

      {/* Output handle map */}
      <div className="flex flex-col gap-1 rounded-small bg-frost border border-edge p-3">
        <label className="text-small font-medium text-text-3 mb-1">
          Output handle map
        </label>
        {cases.map((c, i) => (
          <div key={i} className="flex items-center gap-2 text-small">
            <Badge
              className="shrink-0 text-small px-1.5 py-0"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--fr-text-2) 12%, transparent)',
                color: 'var(--fr-text-2)',
                borderColor: 'color-mix(in srgb, var(--fr-text-2) 25%, transparent)',
              }}
            >
              {i + 1}
            </Badge>
            <span className="text-text-3 truncate">
              {c.value || '(empty)'}
            </span>
            <span className="text-small text-text-3">
              [{c.matchType ?? defaultCaseType}]
            </span>
          </div>
        ))}
        {hasDefault && (
          <div className="flex items-center gap-2 text-small">
            <Badge
              className="shrink-0 text-small px-1.5 py-0"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--fr-text) 6%, transparent)',
                color: 'color-mix(in srgb, var(--fr-text) 40%, transparent)',
                borderColor: 'color-mix(in srgb, var(--fr-text) 10%, transparent)',
              }}
            >
              {cases.length + 1}
            </Badge>
            <span className="text-text-3">default</span>
          </div>
        )}
      </div>

      {/* Validation */}
      {cases.some((c) => c.value.trim() === '') && (
        <p className="text-small text-warn mt-1">&#9888; One or more cases are empty</p>
      )}

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        Switch on {expression || '...'} ({defaultCaseType}) with {cases.length} case
        {cases.length !== 1 ? 's' : ''}
        {hasDefault ? ' + default' : ''} ({cases.length + (hasDefault ? 1 : 0)} total branches)
        {!caseSensitive ? ' [case-insensitive]' : ''}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// ParallelConfig
// ---------------------------------------------------------------------------

export function ParallelConfig({ config, onChange }: ConfigProps) {
  const pathCount = (config.pathCount as number) ?? 2
  // Back-compat: legacy 'mode' was 'all' | 'race'. New field is 'completeWhen'.
  const legacyMode = (config.mode as string) ?? 'all'
  const completeWhen =
    ((config.completeWhen as string) ??
      (legacyMode === 'race' ? 'first' : 'all')) as 'all' | 'first' | 'count-N'
  const completeCount = Math.max(
    1,
    Math.min(pathCount, Number(config.completeCount ?? 1)),
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Number of paths
        </label>
        <Slider
          label="Parallel paths"
          showValue
          min={2}
          max={5}
          step={1}
          value={[pathCount]}
          onValueChange={([v]) => onChange('pathCount', v)}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Complete when
        </label>
        <Select
          value={completeWhen}
          onValueChange={(v) => onChange('completeWhen', v)}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All paths complete</SelectItem>
            <SelectItem value="first">First path to complete</SelectItem>
            <SelectItem value="count-N">Count, first N paths</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {completeWhen === 'count-N' && (
        <Input
          label="Complete after N paths"
          type="number"
          min={1}
          max={pathCount}
          value={String(completeCount)}
          onChange={(e) =>
            onChange(
              'completeCount',
              e.target.value === '' ? 1 : Number(e.target.value),
            )
          }
        />
      )}

      {/* Help text */}
      <p className="text-small text-text-3 mt-0.5">
        {completeWhen === 'all'
          ? 'All parallel paths execute simultaneously; downstream resumes once every path finishes.'
          : completeWhen === 'first'
            ? 'Paths execute simultaneously; downstream resumes when the first finishes. Remaining paths are cancelled.'
            : `Downstream resumes once ${completeCount} path${completeCount !== 1 ? 's' : ''} finish. Remaining paths are cancelled.`}
      </p>

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3 flex items-center gap-2">
        <GitFork className="w-3.5 h-3.5 shrink-0" />
        Split into {pathCount} parallel path{pathCount !== 1 ? 's' : ''} (
        {completeWhen === 'all'
          ? 'wait for all'
          : completeWhen === 'first'
            ? 'first wins'
            : `${completeCount} of ${pathCount}`}
        )
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// MergeConfig
// ---------------------------------------------------------------------------

export function MergeConfig({ config, onChange }: ConfigProps) {
  const mode = (config.mode as string) ?? 'wait-all'
  const timeoutMs = (config.timeoutMs as number | undefined) ?? 0
  const [timeoutUnit, setTimeoutUnit] = useState<'ms' | 's'>(
    timeoutMs >= 1000 && timeoutMs % 1000 === 0 ? 's' : 'ms',
  )

  const displayValue =
    timeoutUnit === 's' ? String(Math.round(timeoutMs / 1000)) : String(timeoutMs)

  const handleTimeoutChange = (raw: string) => {
    const n = raw === '' ? 0 : Number(raw)
    onChange('timeoutMs', timeoutUnit === 's' ? n * 1000 : n)
  }

  return (
    <div className="flex flex-col gap-4">

      {/* Timeout (DurationInput-style) */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Timeout (optional)
        </label>
        <div className="flex items-stretch gap-1.5">
          <Input
            type="number"
            min={0}
            value={displayValue}
            onChange={(e) => handleTimeoutChange(e.target.value)}
            placeholder="0"
            wrapperClassName="flex-1"
          />
          <div className="flex rounded-small overflow-hidden border border-edge shrink-0">
            <button
              type="button"
              onClick={() => setTimeoutUnit('ms')}
              className={`px-2 text-small ${
                timeoutUnit === 'ms'
                  ? 'text-text-2'
                  : 'text-text-3'
              }`}
            >
              ms
            </button>
            <button
              type="button"
              onClick={() => setTimeoutUnit('s')}
              className={`px-2 text-small ${
                timeoutUnit === 's'
                  ? 'text-text-2'
                  : 'text-text-3'
              }`}
            >
              s
            </button>
          </div>
        </div>
        <p className="text-small text-text-3">
          When set, the merge resolves after the timeout even if some paths have not
          arrived. Output sets <code className="font-mono">allComplete: false</code>{' '}
          with only the arrived paths populated.
        </p>
      </div>

      {/* Help text */}
      <p className="text-small text-text-3 mt-0.5">
        {mode === 'wait-all'
          ? 'Waits until every connected input path has completed before continuing.'
          : mode === 'wait-any'
            ? 'Continues as soon as any one connected input path completes.'
            : 'Continues as soon as the first input path completes, ignoring all others.'}
      </p>

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3 flex items-center gap-2">
        <GitMerge className="w-3.5 h-3.5 shrink-0" />
        Merge:{' '}
        {mode === 'wait-all'
          ? 'wait for all paths'
          : mode === 'wait-any'
            ? 'wait for any path'
            : 'wait for first path'}
        {timeoutMs > 0 ? ` (timeout ${timeoutMs >= 1000 ? `${Math.round(timeoutMs / 1000)}s` : `${timeoutMs}ms`})` : ''}
      </div>
    </div>
  )
}
