// ---------------------------------------------------------------------------
// FrostDeck  -  AI Workflow Builder
// ---------------------------------------------------------------------------
// Natural-language → full workflow JSON → saved + opened for editing.
//
// Uses the shared LLM client (main-process IPC) with structured JSON output
// and the compact prompt / schema from src/components/ai/prompts.ts, so
// the API key comes from Settings → AI automatically, the prompt is under
// ~500 tokens, and the response is schema-validated by the provider.
// ---------------------------------------------------------------------------

import { useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { nanoid } from 'nanoid'
import { Sparkles, Loader2, CheckCircle, AlertCircle, AlertTriangle, Info } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  WORKFLOW_SYSTEM_PROMPT, WORKFLOW_SCHEMA,
  resolveNodeCategory, resolveNodeDefaultConfig,
} from '@/components/ai/prompts'
import { nodeDefinitions } from '@/constants/node-definitions'
import type { Workflow, WorkflowNode, WorkflowEdge } from '@/types/workflow.types'
import { useAIProvider, warnIfSmallOllamaForStructuredOutput, type AIProviderId } from '@/hooks/useAIProvider'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem, Input, Dialog, DialogContent, DialogTitle } from '@/components/ui'

// ---------------------------------------------------------------------------
// Types the model returns (matches WORKFLOW_SCHEMA)
// ---------------------------------------------------------------------------

interface AINode {
  id: string
  type: string
  label: string
  config: Record<string, unknown>
  position: { x: number; y: number }
}

interface AIEdge {
  id: string
  source: string
  target: string
  /**
   * Which output handle the edge leaves from, for branching nodes:
   * if-else → 'true'|'false', loop → 'body'|'done', try-catch →
   * 'success'|'catch', switch-case → 'case-1'|'case-2'|'default',
   * parallel → 'path-1'|'path-2'|'path-3'. Omitted (or 'out') for a plain
   * linear edge.
   */
  branch?: string
}

interface GeneratedWorkflow {
  name: string
  nodes: AINode[]
  edges: AIEdge[]
}

interface AIWorkflowBuilderProps {
  onClose: () => void
}

type Status = 'idle' | 'generating' | 'preview' | 'creating' | 'error'

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function AIWorkflowBuilder({ onClose }: AIWorkflowBuilderProps) {
  const navigate = useNavigate()

  const [description, setDescription] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [errorMessage, setErrorMessage] = useState('')
  const [generatedWorkflow, setGeneratedWorkflow] = useState<GeneratedWorkflow | null>(null)

  // Provider + model (persisted per-feature so it's independent of tile builder)
  const {
    availability, provider, model, baseUrl,
    setProvider, setModel, setBaseUrl,
    modelOptions,
  } = useAIProvider({ feature: 'workflow-builder' })

  const smallModelWarning = warnIfSmallOllamaForStructuredOutput(provider, model)

  // -------------------------------------------------------------------------
  // Generate
  // -------------------------------------------------------------------------

  const handleGenerate = useCallback(async () => {
    const desc = description.trim()
    if (!desc) {
      setErrorMessage('Describe what you want to automate.')
      setStatus('error')
      return
    }
    if (!availability || (!availability.openai && !availability.anthropic && !availability.ollama)) {
      setErrorMessage('No AI provider available. Add an OpenAI/Anthropic API key, or install Ollama locally.')
      setStatus('error')
      return
    }
    if (!availability[provider]) {
      setErrorMessage(
        provider === 'ollama'
          ? `Ollama not reachable at ${baseUrl}. Start it with "ollama serve".`
          : `${provider} is selected but no API key is configured.`,
      )
      setStatus('error')
      return
    }

    setStatus('generating')
    setErrorMessage('')
    setGeneratedWorkflow(null)

    const api = (window as Window & {
      api?: { app?: { llm?: {
        completeStructured?: (req: unknown) => Promise<
          | { ok: true; data: unknown }
          | { ok: false; error: string; code: string }
        >
      } } }
    }).api

    const buildRequest = (extraSystemPrompt?: string) => ({
      provider,
      model,
      baseUrl: provider === 'ollama' ? baseUrl : undefined,
      messages: [
        {
          role: 'system' as const,
          content: extraSystemPrompt ? `${WORKFLOW_SYSTEM_PROMPT}\n\n${extraSystemPrompt}` : WORKFLOW_SYSTEM_PROMPT,
        },
        { role: 'user' as const, content: desc },
      ],
      schema: WORKFLOW_SCHEMA,
      schemaName: 'workflow',
      temperature: 0.3,
      maxTokens: 2500,
    })

    try {
      let res = await api?.app?.llm?.completeStructured?.(buildRequest())

      // Self-healing: retry once on parse error with a stricter instruction.
      if (res && !res.ok && res.code === 'parse-error') {
        res = await api?.app?.llm?.completeStructured?.(
          buildRequest('Your previous response was not valid JSON. Output ONLY the JSON object conforming to the schema, with no prose, code fences, or commentary.'),
        )
      }

      if (!res?.ok) {
        setErrorMessage(res?.error ?? 'AI request failed')
        setStatus('error')
        return
      }
      setGeneratedWorkflow(res.data as GeneratedWorkflow)
      setStatus('preview')
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err))
      setStatus('error')
    }
  }, [description, availability, provider, model, baseUrl])

  // -------------------------------------------------------------------------
  // Save the generated workflow to disk and open it.
  // -------------------------------------------------------------------------

  const handleCreate = useCallback(async () => {
    if (!generatedWorkflow) return
    setStatus('creating')

    try {
      const now = new Date().toISOString()
      const workflowId = nanoid(10)

      // Filter out any nodes whose type the AI hallucinated — they'd fail
      // at runtime with "Unknown node type". Warn the user so they know
      // the generated workflow was trimmed.
      const knownTypes = new Set(nodeDefinitions.map((d) => d.type))
      const droppedTypes: string[] = []
      const validNodes = generatedWorkflow.nodes.filter((n) => {
        if (knownTypes.has(n.type)) return true
        droppedTypes.push(n.type)
        return false
      })
      const validNodeIds = new Set(validNodes.map((n) => n.id))

      const nodes: WorkflowNode[] = validNodes.map((n) => ({
        id: n.id,
        type: n.type,
        category: resolveNodeCategory(n.type) as WorkflowNode['category'],
        label: n.label,
        description: '',
        config: { ...resolveNodeDefaultConfig(n.type), ...n.config },
        position: n.position,
        collapsed: false,
        disabled: false,
        breakpoint: false,
      }))

      const edges: WorkflowEdge[] = generatedWorkflow.edges
        // Drop edges that dangle after we removed invalid nodes
        .filter((e) => validNodeIds.has(e.source) && validNodeIds.has(e.target))
        .map((e) => ({
          id: e.id,
          source: e.source,
          target: e.target,
          // Branching nodes (if-else, loop, switch-case, try-catch, parallel)
          // route each edge from a named output handle. The runner dispatches
          // on sourceHandle, so an edge leaving one of those without the right
          // handle would go nowhere. Fall back to 'out' for plain edges.
          sourceHandle: e.branch || 'out',
          targetHandle: 'in',
        }))

      if (droppedTypes.length > 0) {
        console.warn('[AIWorkflowBuilder] Dropped unknown node types:', droppedTypes)
      }
      if (nodes.length === 0) {
        setErrorMessage('The generated workflow had no recognized node types. Try regenerating with a clearer description.')
        setStatus('error')
        return
      }

      const workflow: Workflow = {
        id: workflowId,
        name: generatedWorkflow.name || 'AI Generated Workflow',
        description: '',
        icon: { type: 'emoji', value: '✨' },
        tags: ['ai-generated'],
        nodes,
        edges,
        variables: [],
        viewport: { x: 0, y: 0, zoom: 1 },
        defaultView: 'canvas',
        errorHandling: 'stop',
        maxRetries: 0,
        runCount: 0,
        createdAt: now,
        updatedAt: now,
      }

      await window.api.workflows.create(workflow)
      onClose()
      navigate(`/workflow/${workflowId}`)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to create workflow')
      setStatus('error')
    }
  }, [generatedWorkflow, navigate, onClose])

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const hasAny = availability && (availability.openai || availability.anthropic || availability.ollama)
  const providerLabel = `${provider === 'openai' ? 'OpenAI' : provider === 'anthropic' ? 'Anthropic' : 'Ollama'} / ${model}`

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-w-lg flex-col p-0">
        <header className="px-8 pt-6">
          <DialogTitle>Build a workflow with AI</DialogTitle>
          <p className="mt-1 text-note text-text-2">Say in your own words what you want to automate.</p>
        </header>

        {/* Body */}
        <div className="flex flex-col gap-4 p-5">
          {/* Missing provider warning */}
          {availability && !hasAny && (
            <div className="flex items-start gap-2 px-3 py-2.5 rounded-control border border-edge text-small">
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-warn" />
              <span>
                No AI provider available. Add an OpenAI/Anthropic API key in <strong>Settings → AI</strong>, or install <a href="https://ollama.com" target="_blank" rel="noopener" className="underline">Ollama</a> locally.
              </span>
            </div>
          )}

          {/* Provider + model selector */}
          {hasAny && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <span className="text-small text-text-3 w-16 shrink-0">Provider</span>
                <div className="flex items-center gap-1.5 flex-1">
                  {(['openai', 'anthropic', 'ollama'] as const).map((p) => {
                    const active = provider === p
                    const enabled = !!availability?.[p]
                    const label = p === 'openai' ? 'OpenAI' : p === 'anthropic' ? 'Anthropic' : 'Ollama'
                    return (
                      <button
                        key={p}
                        type="button"
                        disabled={!enabled}
                        onClick={() => setProvider(p as AIProviderId)}
                        className={cn(
                          'rounded-small border px-2.5 py-1 text-small font-medium transition-colors',
                          active
                            ? 'border-edge text-text'
                            : enabled
                              ? 'border-edge bg-hover text-text-2 hover:bg-hover'
                              : 'border-edge bg-hover text-text-3 opacity-50 cursor-not-allowed',
                        )}
                        title={enabled ? '' : p === 'ollama' ? `Not reachable at ${baseUrl}` : 'No API key configured'}
                      >
                        {label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-small text-text-3 w-16 shrink-0">Model</span>
                <div className="flex-1">
                  <Select value={model} onValueChange={(v) => setModel(v)}>
                    <SelectTrigger className="h-7 text-small">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {modelOptions.map((m) => (
                        <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {provider === 'ollama' && (
                <div className="flex items-center gap-2">
                  <span className="text-small text-text-3 w-16 shrink-0">Base URL</span>
                  <Input
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    placeholder="http://localhost:11434"
                    className="flex-1 h-7 text-small font-mono"
                  />
                </div>
              )}
            </div>
          )}

          {smallModelWarning && (
            <div className="flex items-start gap-2 px-3 py-2 rounded-control border border-edge text-small text-text-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0 text-warn" />
              <span>{smallModelWarning}</span>
            </div>
          )}

          {/* Description */}
          <div className="flex flex-col gap-1.5">
            <label className="text-small font-medium text-text-2">
              What do you want to automate?
            </label>
            <textarea
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault()
                  void handleGenerate()
                }
              }}
              placeholder={'Every morning at 9am, fetch new GitHub issues from my repo and post unassigned ones to #triage on Slack.\n\nOr:\nWhen the clipboard changes, if it looks like a URL, write it to ~/Links.md.'}
              disabled={status === 'generating' || status === 'creating'}
              className={cn(
                'w-full resize-none rounded-control px-3 py-2.5',
                'bg-frost border border-edge text-note text-text placeholder:text-text-3',
                'focus:border-edge',
                'disabled:opacity-50 disabled:cursor-not-allowed',
                'transition-colors',
              )}
            />
            <p className="text-small text-text-3">
              {hasAny ? `Uses ${providerLabel}. Cmd/Ctrl+Enter to generate.` : 'Add an API key to enable'}
            </p>
          </div>

          {/* Error */}
          {status === 'error' && errorMessage && (
            <div className="flex items-start gap-2 px-3 py-2.5 rounded-control border border-danger text-danger text-small">
              <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Generating */}
          {status === 'generating' && (
            <div className="flex items-center gap-2.5 px-3 py-2.5 rounded-control border border-edge text-text-2 text-small">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>Designing workflow…</span>
            </div>
          )}

          {/* Preview */}
          {status === 'preview' && generatedWorkflow && (
            <div className="flex flex-col gap-2 px-3 py-3 rounded-control bg-frost border border-edge">
              <div className="flex items-center gap-2 text-ok text-small font-medium">
                <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                Workflow generated
              </div>
              <p className="text-note font-semibold text-text mt-0.5">
                {generatedWorkflow.name}
              </p>
              <p className="text-small text-text-3">
                {generatedWorkflow.nodes.length} node{generatedWorkflow.nodes.length !== 1 ? 's' : ''} ·{' '}
                {generatedWorkflow.edges.length} edge{generatedWorkflow.edges.length !== 1 ? 's' : ''}
              </p>
              <ul className="mt-1 flex flex-col gap-1 max-h-[180px] overflow-y-auto">
                {generatedWorkflow.nodes.map((node, i) => (
                  <li key={node.id} className="flex items-center gap-2 text-small text-text-2">
                    <span className="text-text-3 tabular-nums w-5 text-right">{i + 1}.</span>
                    <span className="text-text truncate">{node.label}</span>
                    <span className="text-text-3 truncate">({node.type})</span>
                  </li>
                ))}
              </ul>
              <p className="text-small text-text-3 mt-1">
                Click Create to save and open in the editor. You can tweak any node afterwards.
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-edge">
          <button
            onClick={onClose}
            disabled={status === 'creating'}
            className={cn(
              'px-3.5 py-1.5 rounded-control text-small font-medium transition-colors',
              'text-text-2 hover:text-text hover:bg-hover',
              'disabled:opacity-50 disabled:cursor-not-allowed',
            )}
          >
            Cancel
          </button>

          {status === 'preview' ? (
            <button
              onClick={handleCreate}
              disabled={status === 'creating' as Status}
              className={cn(
                'flex items-center gap-1.5 px-3.5 py-1.5 rounded-control text-small font-medium transition-colors',
                'bg-accent hover:bg-accent-hover text-on-accent',
                'disabled:opacity-50 disabled:cursor-not-allowed',
              )}
            >
              {(status as Status) === 'creating' ? (
                <><Loader2 className="w-3 h-3 animate-spin" /> Creating…</>
              ) : (
                <><CheckCircle className="w-3 h-3" /> Create workflow</>
              )}
            </button>
          ) : (
            <button
              onClick={handleGenerate}
              disabled={status === 'generating' || !description.trim() || !hasAny}
              className={cn(
                'flex items-center gap-1.5 px-3.5 py-1.5 rounded-control text-small font-medium transition-colors',
                'bg-accent hover:bg-accent-hover text-on-accent',
                'disabled:opacity-50 disabled:cursor-not-allowed',
              )}
            >
              {status === 'generating' ? (
                <><Loader2 className="w-3 h-3 animate-spin" /> Generating…</>
              ) : (
                <><Sparkles className="w-3 h-3" /> Generate workflow</>
              )}
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
