// ---------------------------------------------------------------------------
// FrostDeck  -  Provider Live-Picker IPC
// ---------------------------------------------------------------------------
//
// API-backed dropdowns for integration configs:
//   • providers:slack:list-channels  — Slack conversations.list
//   • providers:github:list-repos    — GitHub /user/repos
//   • providers:notion:list-databases — Notion /search filtered to databases
//
// Each handler returns either an array of entries or `{error: string}`.
// Failures (401, network, no token) are surfaced as typed errors so the
// renderer UI can show a friendly message instead of a generic crash.
// ---------------------------------------------------------------------------

import { defineTrustedHandler } from './_handler'

const TIMEOUT_MS = 8_000

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

export interface SlackChannelEntry {
  id: string
  name: string
  isPrivate: boolean
  memberCount: number
}
export interface GithubRepoEntry {
  fullName: string
  private: boolean
  stars: number
  updatedAt: string
}
export interface NotionDatabaseEntry {
  id: string
  title: string
  lastEditedAt: string
}

export type ProviderListResult<T> = T[] | { error: string }

async function listSlackChannels(token: string): Promise<ProviderListResult<SlackChannelEntry>> {
  const trimmed = token.trim()
  if (!trimmed) return { error: 'No Slack token provided' }
  try {
    const res = await fetchWithTimeout(
      'https://slack.com/api/conversations.list?limit=200&types=public_channel,private_channel',
      { headers: { Authorization: `Bearer ${trimmed}` } },
    )
    const body = (await res.json()) as {
      ok?: boolean
      error?: string
      channels?: Array<{ id: string; name: string; is_private?: boolean; num_members?: number }>
    }
    if (!body.ok) return { error: body.error ?? `Slack API error (HTTP ${res.status})` }
    return (body.channels ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      isPrivate: !!c.is_private,
      memberCount: c.num_members ?? 0,
    }))
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) }
  }
}

async function listGithubRepos(token: string): Promise<ProviderListResult<GithubRepoEntry>> {
  const trimmed = token.trim()
  if (!trimmed) return { error: 'No GitHub token provided' }
  try {
    const res = await fetchWithTimeout(
      'https://api.github.com/user/repos?per_page=100&sort=updated',
      {
        headers: {
          Authorization: `token ${trimmed}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'FrostDeck',
        },
      },
    )
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { message?: string }
      return { error: errBody.message ?? `GitHub API error (HTTP ${res.status})` }
    }
    const body = (await res.json()) as Array<{
      full_name: string
      private: boolean
      stargazers_count: number
      updated_at: string
    }>
    return body.map((r) => ({
      fullName: r.full_name,
      private: !!r.private,
      stars: r.stargazers_count ?? 0,
      updatedAt: r.updated_at,
    }))
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) }
  }
}

async function listNotionDatabases(token: string): Promise<ProviderListResult<NotionDatabaseEntry>> {
  const trimmed = token.trim()
  if (!trimmed) return { error: 'No Notion token provided' }
  try {
    const res = await fetchWithTimeout('https://api.notion.com/v1/search', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${trimmed}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ filter: { property: 'object', value: 'database' }, page_size: 100 }),
    })
    const body = (await res.json()) as {
      results?: Array<{
        id: string
        last_edited_time: string
        title?: Array<{ plain_text?: string }>
      }>
      message?: string
    }
    if (!res.ok) return { error: body.message ?? `Notion API error (HTTP ${res.status})` }
    return (body.results ?? []).map((d) => ({
      id: d.id,
      title: d.title?.map((t) => t.plain_text ?? '').join('') || '(untitled)',
      lastEditedAt: d.last_edited_time,
    }))
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) }
  }
}

export function registerProviderPickerIPC(): void {
  defineTrustedHandler('providers:slack:list-channels', (_e, token: string) => listSlackChannels(token))
  defineTrustedHandler('providers:github:list-repos', (_e, token: string) => listGithubRepos(token))
  defineTrustedHandler('providers:notion:list-databases', (_e, token: string) => listNotionDatabases(token))
}
