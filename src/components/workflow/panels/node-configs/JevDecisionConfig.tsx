// ---------------------------------------------------------------------------
// FrostDeck  -  Jev Decision node config
// ---------------------------------------------------------------------------
// Jev (TypeSafe) turns state + typed questions into typed, calibrated
// decisions. The panel authors the questions as a list; the executor converts
// them to Jev's API shape at run time.
// ---------------------------------------------------------------------------

import type { ReactNode } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import {
  Input,
  Button,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui'
import { ExpressionInput } from '@/components/workflow/ExpressionInput'
import { ExpressionTextarea } from '@/components/workflow/ExpressionTextarea'

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

type QType = 'choice' | 'noul' | 'score'
interface Question {
  key: string
  type: QType
  instructions: string
  options?: Array<{ value: string; description?: string }>
  levels?: string[]
}

const FieldLabel = ({ children }: { children: ReactNode }) => (
  <label className="text-note font-medium text-text-2">
    {children}
  </label>
)

export function JevDecisionConfig({ config, onChange }: ConfigProps) {
  const apiKey = (config.apiKey as string) ?? '{{secrets.TYPESAFE_API_KEY}}'
  const model = (config.model as string) ?? 'jev-latest'
  const state = (config.state as string) ?? ''
  const questions: Question[] = Array.isArray(config.questions) ? (config.questions as Question[]) : []

  const setQuestions = (next: Question[]) => onChange('questions', next)
  const patchQuestion = (i: number, patch: Partial<Question>) =>
    setQuestions(questions.map((q, idx) => (idx === i ? { ...q, ...patch } : q)))

  const addQuestion = () =>
    setQuestions([...questions, { key: `q${questions.length + 1}`, type: 'noul', instructions: '' }])

  return (
    <div className="flex flex-col gap-4">
      {/* API key */}
      <ExpressionInput
        label="TypeSafe API key"
        value={apiKey}
        onChange={(e) => onChange('apiKey', e.target.value)}
        placeholder="{{secrets.TYPESAFE_API_KEY}}"
      />
      <p className="-mt-2 text-small text-text-3">
        Keep the key in the Secrets vault and reference it as{' '}
        <code className="font-mono">{'{{secrets.TYPESAFE_API_KEY}}'}</code>.
      </p>

      {/* Model */}
      <Input label="Model" value={model} onChange={(e) => onChange('model', e.target.value)} placeholder="jev-latest" />

      {/* State */}
      <ExpressionTextarea
        label="State"
        value={state}
        onValueChange={(v) => onChange('state', v)}
        placeholder="The context Jev decides on, e.g. {{trigger.body.message}} or {{httpReq.json.text}}"
        rows={4}
      />

      {/* Questions */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <FieldLabel>Questions</FieldLabel>
          <Button variant="secondary" size="sm" type="button" onClick={addQuestion}>
            <Plus className="w-3.5 h-3.5" /> Add question
          </Button>
        </div>

        {questions.length === 0 && (
          <p className="text-small text-warn">Add at least one question for Jev to answer.</p>
        )}

        {questions.map((q, i) => (
          <div key={i} className="rounded-small border border-edge p-3 flex flex-col gap-2">
            <div className="grid grid-cols-[1fr_130px_auto] gap-2 items-end">
              <Input
                label="Key"
                value={q.key}
                onChange={(e) => patchQuestion(i, { key: e.target.value })}
                placeholder="department"
              />
              <div className="flex flex-col gap-1.5">
                <FieldLabel>Type</FieldLabel>
                <Select value={q.type} onValueChange={(v) => patchQuestion(i, { type: v as QType })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="choice">Choice</SelectItem>
                    <SelectItem value="noul">Yes / no</SelectItem>
                    <SelectItem value="score">Score</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <button
                type="button"
                onClick={() => setQuestions(questions.filter((_, idx) => idx !== i))}
                className="h-9 px-2 text-text-3 hover:text-danger"
                aria-label="Remove question"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <Input
              label="Instructions"
              value={q.instructions}
              onChange={(e) => patchQuestion(i, { instructions: e.target.value })}
              placeholder={q.type === 'noul' ? 'The message conveys urgency' : 'Which team should handle this'}
            />

            {q.type === 'choice' && (
              <ChoiceOptions
                options={q.options ?? []}
                onChange={(options) => patchQuestion(i, { options })}
              />
            )}
            {q.type === 'score' && (
              <ScoreLevels levels={q.levels ?? []} onChange={(levels) => patchQuestion(i, { levels })} />
            )}
          </div>
        ))}
      </div>

      {/* Output hint */}
      <div className="rounded-small bg-hover px-3 py-2 text-small text-text-3">
        Read a decision downstream as{' '}
        <code className="font-mono">{'{{' + '<thisNode>' + '.decisions.<key>}}'}</code> (the picked value) or{' '}
        <code className="font-mono">{'{{<thisNode>.answers.<key>.probabilities.<option>}}'}</code> for the full detail.
      </div>
    </div>
  )
}

function ChoiceOptions({
  options,
  onChange,
}: {
  options: Array<{ value: string; description?: string }>
  onChange: (o: Array<{ value: string; description?: string }>) => void
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <FieldLabel>Options</FieldLabel>
      {options.map((o, i) => (
        <div key={i} className="grid grid-cols-[1fr_1.4fr_auto] gap-1">
          <Input
            value={o.value}
            placeholder="billing"
            onChange={(e) => onChange(options.map((x, idx) => (idx === i ? { ...x, value: e.target.value } : x)))}
          />
          <Input
            value={o.description ?? ''}
            placeholder="Payment or subscription issues"
            onChange={(e) => onChange(options.map((x, idx) => (idx === i ? { ...x, description: e.target.value } : x)))}
          />
          <button
            type="button"
            onClick={() => onChange(options.filter((_, idx) => idx !== i))}
            className="px-2 text-text-3 hover:text-danger"
            aria-label="Remove option"
          >
            ×
          </button>
        </div>
      ))}
      <Button variant="secondary" size="sm" type="button" onClick={() => onChange([...options, { value: '', description: '' }])}>
        + Add option
      </Button>
    </div>
  )
}

function ScoreLevels({ levels, onChange }: { levels: string[]; onChange: (l: string[]) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <FieldLabel>Levels (low → high)</FieldLabel>
      {levels.map((l, i) => (
        <div key={i} className="grid grid-cols-[auto_1fr_auto] gap-1 items-center">
          <span className="text-small text-text-3 w-4 text-center">{i}</span>
          <Input
            value={l}
            placeholder={i === 0 ? 'Calm, just stating facts' : 'Very angry, strong language'}
            onChange={(e) => onChange(levels.map((x, idx) => (idx === i ? e.target.value : x)))}
          />
          <button
            type="button"
            onClick={() => onChange(levels.filter((_, idx) => idx !== i))}
            className="px-2 text-text-3 hover:text-danger"
            aria-label="Remove level"
          >
            ×
          </button>
        </div>
      ))}
      <Button variant="secondary" size="sm" type="button" onClick={() => onChange([...levels, ''])}>
        + Add level
      </Button>
    </div>
  )
}
