import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  executeAiChatCompletion,
  executeGithubCreateIssue,
  executeNotionQueryDatabase,
  executeSheetsAppendRow,
} from './api-integration-executor'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('api integration executor', () => {
  it('creates GitHub issues with normalized labels and assignees', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        id: 10,
        number: 7,
        html_url: 'https://github.com/acme/app/issues/7',
        title: 'Bug',
      }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await executeGithubCreateIssue({
      token: 'token',
      owner: 'acme',
      repo: 'app',
      title: 'Bug',
      labels: 'bug, urgent',
      assignees: 'dan, lee',
    })

    expect(result.output).toMatchObject({
      id: 10,
      number: 7,
      title: 'Bug',
    })
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.github.com/repos/acme/app/issues',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          title: 'Bug',
          labels: ['bug', 'urgent'],
          assignees: ['dan', 'lee'],
        }),
      }),
    )
  })

  it('rejects invalid Sheets row JSON before fetch', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      executeSheetsAppendRow({
        apiKey: 'key',
        spreadsheetId: 'sheet',
        rowData: '{bad',
      }),
    ).rejects.toThrow(/invalid rowData JSON/)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('normalizes OpenAI chat completion responses', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        model: 'gpt-test',
        choices: [{ message: { content: 'hello' }, finish_reason: 'stop' }],
        usage: { total_tokens: 12 },
      }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await executeAiChatCompletion({
      apiKey: 'key',
      model: 'gpt-test',
      userMessage: 'hi',
      maxTokens: 64,
      temperature: 0.2,
    })

    expect(result.output).toMatchObject({
      content: 'hello',
      model: 'gpt-test',
      tokens: 12,
      finishReason: 'stop',
    })
  })

  it('rejects invalid Notion filter JSON before fetch', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      executeNotionQueryDatabase({
        apiKey: 'key',
        databaseId: 'db',
        filter: '{bad',
      }),
    ).rejects.toThrow(/invalid filter JSON/)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('routes claude-* models to the Anthropic API and normalizes the response', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        model: 'claude-3-5-haiku-20241022',
        content: [{ type: 'text', text: 'yo' }],
        usage: { input_tokens: 5, output_tokens: 3 },
        stop_reason: 'end_turn',
      }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await executeAiChatCompletion({
      apiKey: 'ant-key',
      model: 'claude-3-5-haiku-20241022',
      userMessage: 'hi',
    })

    expect(result.output).toMatchObject({
      content: 'yo',
      provider: 'anthropic',
      promptTokens: 5,
      completionTokens: 3,
      tokens: 8,
      finishReason: 'end_turn',
    })
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.anthropic.com/v1/messages',
      expect.objectContaining({
        headers: expect.objectContaining({
          'x-api-key': 'ant-key',
          'anthropic-version': '2023-06-01',
        }),
      }),
    )
  })

  it('routes provider=ollama to the local Ollama daemon without an API key', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        model: 'llama3.2',
        message: { content: 'local reply' },
        prompt_eval_count: 4,
        eval_count: 11,
        done_reason: 'stop',
      }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await executeAiChatCompletion({
      provider: 'ollama',
      baseUrl: 'http://localhost:11434',
      model: 'llama3.2',
      userMessage: 'hi',
      temperature: 0.5,
      maxTokens: 256,
    })

    expect(result.output).toMatchObject({
      content: 'local reply',
      provider: 'ollama',
      model: 'llama3.2',
      promptTokens: 4,
      completionTokens: 11,
      tokens: 15,
      finishReason: 'stop',
    })

    // Ollama call shape: /api/chat, no auth header, stream: false.
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('http://localhost:11434/api/chat')
    expect((init as { headers: Record<string, string> }).headers).not.toHaveProperty('Authorization')
    expect((init as { headers: Record<string, string> }).headers).not.toHaveProperty('x-api-key')
    const body = JSON.parse((init as { body: string }).body)
    expect(body).toMatchObject({
      model: 'llama3.2',
      stream: false,
      options: { temperature: 0.5, num_predict: 256 },
    })
  })

  it('strips trailing slashes from the Ollama baseUrl', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: { content: 'ok' }, model: 'llama3.2' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await executeAiChatCompletion({
      provider: 'ollama',
      baseUrl: 'http://localhost:11434///',
      model: 'llama3.2',
      userMessage: 'hi',
    })

    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:11434/api/chat')
  })

  it('reports a helpful error when the Ollama model is missing (404)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response('model "llama4" not found', { status: 404 }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await executeAiChatCompletion({
      provider: 'ollama',
      model: 'llama4',
      userMessage: 'hi',
    })

    expect(result.output).toMatchObject({ error: true })
    expect((result.output as { message: string }).message).toMatch(/ollama pull llama4/)
  })
})
