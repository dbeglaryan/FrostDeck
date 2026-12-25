// ---------------------------------------------------------------------------
// FrostDeck  -  Run Workflow (Subworkflow) config form
// ---------------------------------------------------------------------------

import { useEffect, useMemo, useState, useCallback } from 'react'
import {
  Input,
  Button,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Switch,
} from '@/components/ui'
import { ExpressionInput } from '@/components/workflow/ExpressionInput'
import { ExternalLink, Plus, Trash2 } from 'lucide-react'

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

interface WorkflowEntry {
  id: string
  name: string
  description?: string
  nodes?: unknown[]
}

function makeUniqueInputKey(existingKeys: string[], base = 'input'): string {
  let index = 1
  let candidate = `${base}_${index}`
  while (existingKeys.includes(candidate)) {
    index += 1
    candidate = `${base}_${index}`
  }
  return candidate
}

// ---------------------------------------------------------------------------
// RunWorkflowConfig
// ---------------------------------------------------------------------------

export function RunWorkflowConfig({ config, onChange }: ConfigProps) {
  const workflowId = (config.workflowId as string) ?? ''
  const waitForCompletion = (config.waitForCompletion as boolean) ?? true
  const inputVariables = (config.inputVariables as Record<string, string>) ?? {}

  const [workflows, setWorkflows] = useState<WorkflowEntry[]>([])
  const [loading, setLoading] = useState(true)
  const inputVarEntries = useMemo(() => Object.entries(inputVariables), [inputVariables])

  // Load all workflows for the dropdown
  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const all = (await window.api.workflows.getAll()) as WorkflowEntry[]
        if (!cancelled) {
          setWorkflows(all)
          setLoading(false)
        }
      } catch (err) {
        console.error('Failed to load workflows:', err)
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  const selectedWorkflow = useMemo(
    () => workflows.find((w) => w.id === workflowId),
    [workflows, workflowId],
  )
  const nodeCount = selectedWorkflow?.nodes?.length ?? 0
  const workflowSummary = useMemo(() => {
    if (!selectedWorkflow) return null
    return {
      title: selectedWorkflow.name,
      description: selectedWorkflow.description,
      nodeCount,
    }
  }, [selectedWorkflow, nodeCount])

  const addInputVar = useCallback(() => {
    const key = makeUniqueInputKey(Object.keys(inputVariables), 'input')
    onChange('inputVariables', { ...inputVariables, [key]: '' })
  }, [inputVariables, onChange])

  const removeInputVar = useCallback(
    (key: string) => {
      const updated = { ...inputVariables }
      delete updated[key]
      onChange('inputVariables', updated)
    },
    [inputVariables, onChange]
  )

  const updateInputVarKey = useCallback(
    (oldKey: string, newKey: string) => {
      const nextKey = newKey.trim() || oldKey
      const existingKeys = Object.keys(inputVariables).filter((key) => key !== oldKey)
      const uniqueKey = existingKeys.includes(nextKey)
        ? makeUniqueInputKey(existingKeys, nextKey)
        : nextKey

      const updated: Record<string, string> = {}
      for (const [k, v] of Object.entries(inputVariables)) {
        updated[k === oldKey ? uniqueKey : k] = v
      }
      onChange('inputVariables', updated)
    },
    [inputVariables, onChange]
  )

  const updateInputVarValue = useCallback(
    (key: string, value: string) => {
      onChange('inputVariables', { ...inputVariables, [key]: value })
    },
    [inputVariables, onChange]
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-panel border border-edge bg-frost px-3 py-3">
        <div className="flex items-start gap-3">
          <ExternalLink className="fr-icon mb-3 text-text-2" />
          <div className="min-w-0 flex-1">
            <p className="text-small font-semibold text-text-3">
              Subworkflow
            </p>
            <p className="mt-0.5 text-small text-text-2 leading-relaxed">
              Choose a workflow, decide whether to wait for it, and map the values it should receive.
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Target workflow
        </label>
        {loading ? (
          <p className="text-small text-text-3 italic">Loading workflows...</p>
        ) : workflows.length === 0 ? (
          <div className="rounded-control border border-dashed border-edge bg-frost px-3 py-3 text-small text-text-3">
            No saved workflows found. Create and save a workflow before using this node.
          </div>
        ) : (
          <Select value={workflowId} onValueChange={(v) => onChange('workflowId', v)}>
            <SelectTrigger className="w-full min-w-0">
              <SelectValue placeholder="Select a workflow..." />
            </SelectTrigger>
            <SelectContent>
              {workflows.map((w) => (
                <SelectItem key={w.id} value={w.id}>
                  {w.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {workflowSummary && (
        <div className="rounded-panel border border-edge bg-frost px-3 py-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-note font-semibold text-text">
                {workflowSummary.title}
              </p>
              {workflowSummary.description ? (
                <p className="mt-0.5 text-small text-text-3 leading-relaxed">
                  {workflowSummary.description}
                </p>
              ) : (
                <p className="mt-0.5 text-small text-text-3">
                  No workflow description
                </p>
              )}
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <span className="rounded-full bg-hover px-2 py-0.5 text-small font-medium text-text-2">
                {workflowSummary.nodeCount} node{workflowSummary.nodeCount !== 1 ? 's' : ''}
              </span>
              <a
                href={`#/workflow/${selectedWorkflow?.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-small text-accent hover:underline"
              >
                View workflow
              </a>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between rounded-panel border border-edge bg-frost px-3 py-3">
        <div className="min-w-0">
          <span className="text-note font-medium text-text-2">
            Wait for completion
          </span>
          <p className="mt-0.5 text-small text-text-3">
            {waitForCompletion
              ? 'Pause until the subworkflow finishes.'
              : 'Run the subworkflow in the background.'}
          </p>
        </div>
        <Switch
          checked={waitForCompletion}
          onCheckedChange={(v) => onChange('waitForCompletion', v)}
        />
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div>
            <label className="text-note font-medium text-text-2">
              Input variables
            </label>
            <p className="mt-0.5 text-small text-text-3">
              Map values into the selected workflow. Keys should be unique.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            type="button"
            className="h-7 px-2.5 text-small"
            onClick={addInputVar}
          >
            <Plus className="w-3 h-3" />
            Add variable
          </Button>
        </div>

        {inputVarEntries.length === 0 ? (
          <div className="rounded-panel border border-dashed border-edge bg-frost px-3 py-4 text-center">
            <p className="text-small text-text-3">
              No input variables yet
            </p>
            <p className="mt-0.5 text-small text-text-3">
              Add one to pass data, expressions, or workflow variables into the subworkflow.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {inputVarEntries.map(([key, value]) => (
              <div
                key={key}
                className="rounded-panel border border-edge bg-frost px-3 py-3"
              >
                <div className="grid gap-2 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.4fr)_auto]">
                  <div className="space-y-1">
                    <label className="text-small font-semibold text-text-3">
                      Key
                    </label>
                    <Input
                      value={key}
                      onChange={(e) => updateInputVarKey(key, e.target.value)}
                      placeholder="input_1"
                      className="font-mono text-small"
                      wrapperClassName="min-w-0"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-small font-semibold text-text-3">
                      Value
                    </label>
                    <ExpressionInput
                      value={value}
                      onChange={(e) => updateInputVarValue(key, e.target.value)}
                      placeholder="Use an expression, literal, or {{variable}}"
                      className="font-mono text-small"
                      wrapperClassName="min-w-0"
                    />
                  </div>

                  <div className="flex items-end">
                    <Button
                      variant="secondary"
                      size="sm"
                      type="button"
                      className="h-9 w-9 p-0"
                      onClick={() => removeInputVar(key)}
                      title="Remove variable"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-panel border border-edge bg-frost px-3 py-3 text-small text-text-3">
        <p>
          Run {selectedWorkflow ? `"${selectedWorkflow.name}"` : '(none selected)'}
          {waitForCompletion ? ' and wait for the result.' : ' in the background.'}
          {inputVarEntries.length > 0
            ? ` ${inputVarEntries.length} variable${inputVarEntries.length !== 1 ? 's' : ''} mapped.`
            : ' No variables mapped yet.'}
        </p>
      </div>
    </div>
  )
}
