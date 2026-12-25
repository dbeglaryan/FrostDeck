import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildJevQuestions, flattenDecisions, executeJevDecision } from './jev-executor'

afterEach(() => vi.unstubAllGlobals())

describe('buildJevQuestions', () => {
  it('converts choice/noul/score to Jev API shape', () => {
    const q = buildJevQuestions([
      { key: 'dept', type: 'choice', instructions: 'route it', options: [{ value: 'billing', description: 'money' }, { value: 'tech' }] },
      { key: 'urgent', type: 'noul', instructions: 'is it urgent' },
      { key: 'anger', type: 'score', instructions: 'how angry', levels: ['calm', 'annoyed', 'furious'] },
    ])
    expect(q.dept).toEqual({ type: 'choice', instructions: 'route it', criteria: { billing: 'money', tech: 'tech' } })
    expect(q.urgent).toEqual({ type: 'noul', instructions: 'is it urgent' })
    expect(q.anger).toEqual({ type: 'score', instructions: 'how angry', criteria: ['calm', 'annoyed', 'furious'] })
  })

  it('rejects empty, keyless, under-optioned, and duplicate questions', () => {
    expect(() => buildJevQuestions([])).toThrow(/no questions/i)
    expect(() => buildJevQuestions([{ type: 'noul', instructions: 'x' }])).toThrow(/needs a non-empty key/i)
    expect(() => buildJevQuestions([{ key: 'k', type: 'noul' }])).toThrow(/needs instructions/i)
    expect(() => buildJevQuestions([{ key: 'k', type: 'choice', instructions: 'x', options: [{ value: 'a' }] }])).toThrow(/at least 2 options/i)
    expect(() => buildJevQuestions([{ key: 'k', type: 'score', instructions: 'x', levels: ['only'] }])).toThrow(/at least 2 ordered levels/i)
    expect(() => buildJevQuestions([
      { key: 'k', type: 'noul', instructions: 'x' }, { key: 'k', type: 'noul', instructions: 'y' },
    ])).toThrow(/duplicate question key/i)
  })
})

describe('flattenDecisions', () => {
  it('reduces each answer to its primary value', () => {
    expect(flattenDecisions({
      dept: { type: 'choice', choice: 'tech' },
      urgent: { type: 'noul', noul: 1.0 },
      anger: { type: 'score', score: 1 },
    })).toEqual({ dept: 'tech', urgent: 1.0, anger: 1 })
  })
})

describe('executeJevDecision', () => {
  const okResponse = {
    model: 'jev-1.13.0',
    answers: {
      dept: { type: 'choice', choice: 'technical', confidence: 0.78, probabilities: { technical: 0.85, billing: 0.15 } },
      urgent: { type: 'noul', noul: 1.0 },
    },
    usage: { input_tokens: 392, output_tokens: 65 },
  }

  it('POSTs the correct request and returns answers + flattened decisions', async () => {
    const fetchSpy = vi.fn().mockResolvedValue(new Response(JSON.stringify(okResponse), { status: 200 }))
    vi.stubGlobal('fetch', fetchSpy)

    const result = await executeJevDecision({
      apiKey: 'ts_key_123',
      state: 'Stripe integration failing for 3 days',
      questions: [
        { key: 'dept', type: 'choice', instructions: 'route', options: [{ value: 'technical' }, { value: 'billing' }] },
        { key: 'urgent', type: 'noul', instructions: 'urgent?' },
      ],
    })

    expect(fetchSpy).toHaveBeenCalledOnce()
    const [url, init] = fetchSpy.mock.calls[0]
    expect(url).toBe('https://api.typesafe.ai/v1/systemone')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer ts_key_123')
    const sent = JSON.parse(init.body as string)
    expect(sent.model).toBe('jev-latest')
    expect(sent.state).toContain('Stripe')
    expect(sent.questions.dept.type).toBe('choice')

    const out = result.output as { answers: unknown; decisions: Record<string, unknown>; model: string }
    expect(out.decisions).toEqual({ dept: 'technical', urgent: 1.0 })
    expect(out.model).toBe('jev-1.13.0')
  })

  it('fails clearly without an API key or state', async () => {
    await expect(executeJevDecision({ state: 's', questions: [{ key: 'k', type: 'noul', instructions: 'i' }] }))
      .rejects.toThrow(/TYPESAFE_API_KEY/)
    await expect(executeJevDecision({ apiKey: 'k', questions: [{ key: 'k', type: 'noul', instructions: 'i' }] }))
      .rejects.toThrow(/no state/i)
  })

  it('surfaces an HTTP error body', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('unauthorized', { status: 401, statusText: 'Unauthorized' })))
    await expect(executeJevDecision({
      apiKey: 'bad', state: 's', questions: [{ key: 'k', type: 'noul', instructions: 'i' }],
    })).rejects.toThrow(/401/)
  })
})
