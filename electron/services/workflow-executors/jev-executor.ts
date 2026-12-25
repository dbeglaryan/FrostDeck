// ---------------------------------------------------------------------------
// FrostDeck  -  Jev decision node executor
// ---------------------------------------------------------------------------
// Jev (TypeSafe AI) is a "System One" model: it takes program state plus a set
// of TYPED questions and returns typed, calibrated decisions — a Choice (one
// option from a set, with per-option probabilities), a Noul (probability a
// yes/no condition holds), or a Score (position on an ordered scale) — in a
// single ~100 ms parallel pass.
//
// This makes it the decision layer a workflow graph acts on directly, instead
// of generating free text and brittle-parsing it. The node outputs `answers`
// (the full Jev response per question) and a flattened `decisions` map (the
// primary value per question) that downstream if-else / switch-case nodes read
// as {{node.decisions.<key>}}.
//
//   POST https://api.typesafe.ai/v1/systemone
//   Authorization: Bearer <TYPESAFE_API_KEY>
//   { state, model, questions: { <key>: { type, instructions, criteria? } } }
//
// Direct fetch (no secrets-vault import) so it stays testable in any Node/Vitest
// environment; the API key arrives already resolved from {{secrets.*}} by the
// runner before this executor runs.
// ---------------------------------------------------------------------------

import type { WorkflowExecutorResult } from './types'

const DEFAULT_ENDPOINT = 'https://api.typesafe.ai/v1/systemone'
const DEFAULT_MODEL = 'jev-latest'

type QuestionType = 'choice' | 'noul' | 'score'

interface JevQuestionConfig {
  key?: string
  type?: QuestionType
  instructions?: string
  /** Choice: the selectable options. */
  options?: Array<{ value?: string; description?: string }>
  /** Score: ordered scale levels, lowest to highest. */
  levels?: string[]
}

interface JevApiQuestion {
  type: QuestionType
  instructions: string
  criteria?: Record<string, string> | string[]
}

/** Build the Jev `questions` object from the node's UI-friendly array config. */
export function buildJevQuestions(raw: unknown): Record<string, JevApiQuestion> {
  const list = Array.isArray(raw) ? (raw as JevQuestionConfig[]) : []
  if (list.length === 0) throw new Error('Jev decision failed: no questions configured')

  const out: Record<string, JevApiQuestion> = {}
  for (const q of list) {
    const key = String(q.key ?? '').trim()
    if (!key) throw new Error('Jev decision failed: every question needs a non-empty key')
    if (out[key]) throw new Error(`Jev decision failed: duplicate question key "${key}"`)
    const type = (q.type ?? 'noul') as QuestionType
    const instructions = String(q.instructions ?? '').trim()
    if (!instructions) throw new Error(`Jev decision failed: question "${key}" needs instructions`)

    if (type === 'choice') {
      const opts = Array.isArray(q.options) ? q.options : []
      const criteria: Record<string, string> = {}
      for (const o of opts) {
        const value = String(o.value ?? '').trim()
        if (value) criteria[value] = String(o.description ?? value)
      }
      if (Object.keys(criteria).length < 2) {
        throw new Error(`Jev decision failed: choice question "${key}" needs at least 2 options`)
      }
      out[key] = { type: 'choice', instructions, criteria }
    } else if (type === 'score') {
      const levels = (Array.isArray(q.levels) ? q.levels : []).map((l) => String(l)).filter(Boolean)
      if (levels.length < 2) {
        throw new Error(`Jev decision failed: score question "${key}" needs at least 2 ordered levels`)
      }
      out[key] = { type: 'score', instructions, criteria: levels }
    } else {
      out[key] = { type: 'noul', instructions }
    }
  }
  return out
}

/** Reduce Jev's full answer object to the primary value per question. */
export function flattenDecisions(answers: Record<string, unknown>): Record<string, unknown> {
  const decisions: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(answers)) {
    const a = value as { type?: string; choice?: unknown; noul?: unknown; score?: unknown }
    decisions[key] = a.type === 'choice' ? a.choice : a.type === 'noul' ? a.noul : a.score
  }
  return decisions
}

export async function executeJevDecision(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const state = String(config.state ?? '')
  const model = String(config.model ?? DEFAULT_MODEL) || DEFAULT_MODEL
  const apiKey = String(config.apiKey ?? '').trim()
  const endpoint = String(config.endpoint ?? '').trim() || DEFAULT_ENDPOINT

  if (!apiKey) {
    throw new Error(
      'Jev decision failed: no TypeSafe API key configured. Set the API key to {{secrets.TYPESAFE_API_KEY}}.',
    )
  }
  if (!state.trim()) throw new Error('Jev decision failed: no state provided')

  const questions = buildJevQuestions(config.questions)

  let response: Response
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ state, model, questions }),
      signal: AbortSignal.timeout(30_000),
    })
  } catch (err) {
    throw new Error(`Jev decision failed: request error, ${err instanceof Error ? err.message : String(err)}`)
  }

  const text = await response.text()
  if (!response.ok) {
    throw new Error(`Jev decision failed: ${response.status} ${response.statusText} - ${text.slice(0, 300)}`)
  }

  let body: { model?: string; answers?: Record<string, unknown>; usage?: unknown }
  try {
    body = JSON.parse(text)
  } catch {
    throw new Error('Jev decision failed: response was not valid JSON')
  }

  const answers = (body.answers ?? {}) as Record<string, unknown>
  return {
    output: {
      answers,
      decisions: flattenDecisions(answers),
      model: body.model ?? model,
      usage: body.usage ?? null,
    },
    activeHandle: undefined,
  }
}
