// ---------------------------------------------------------------------------
// FrostDeck  -  Step settings
// ---------------------------------------------------------------------------
// The editor and the code that runs a step grew apart, so some settings have
// two names. This turns what the editor saves into what the step reads.
// A name the step already knows always wins, so older workflows and workflows
// written by hand keep working.
// ---------------------------------------------------------------------------

type Settings = Record<string, unknown>

/** Per step type: the name the step reads, and the name the editor saves. */
const RENAMED: Record<string, Record<string, string>> = {
  'open-program': { cwd: 'workingDir' },
  'run-script': { cwd: 'workingDir', language: 'shell' },
  'transform-data': { input: 'expression', delimiter: 'separator' },
  'array-operations': { filterExpression: 'expression' },
  'text-replace': { replace: 'replaceWith', global: 'globalReplace' },
  'sms-send': { from: 'fromNumber', to: 'toNumber' },
  'github-list-issues': { labels: 'labelFilter' },
  'teams-send-message': { useAdaptiveCard: 'useCard' },
}

export function toStepSettings(type: string, settings: Settings): Settings {
  const result = { ...settings }

  for (const [name, saved] of Object.entries(RENAMED[type] ?? {})) {
    if ((result[name] === undefined || result[name] === '') && result[saved] !== undefined) result[name] = result[saved]
  }

  if (type === 'slack-send-message' && settings.useThread && settings.threadTs) {
    result.thread ??= settings.threadTs
  }
  if (type === 'notion-query-database' && !settings.sort && settings.sortProperty) {
    result.sort = JSON.stringify([
      { property: String(settings.sortProperty), direction: String(settings.sortDirection ?? 'ascending') },
    ])
  }

  return result
}

/** The workflow variable that keeps the result of a step, or null. */
export function resultVariable(settings: Settings): string | null {
  const name = String(settings.outputVariable ?? settings.responseVariable ?? '').trim()
  return name || null
}
