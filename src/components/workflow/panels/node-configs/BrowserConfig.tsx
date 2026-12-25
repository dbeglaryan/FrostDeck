// ---------------------------------------------------------------------------
// FrostDeck  -  Browser node config forms
// (open-url-in, browser-bookmarks, tab-control, url-title-lookup,
//  get-active-url)
// ---------------------------------------------------------------------------

import {
  Input,
  Switch,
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
// Shared: muted info block
// ---------------------------------------------------------------------------

function InfoBlock({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-control bg-frost border border-edge px-3 py-3">
      <p className="text-small text-text-2 leading-relaxed">
        {children}
      </p>
    </div>
  )
}

function WarningBlock({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-control border border-edge px-3 py-3">
      <p className="text-small text-text-2 leading-relaxed">
        {children}
      </p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// OpenUrlInConfig
// ---------------------------------------------------------------------------

const BROWSERS = [
  { value: 'default', label: 'Default browser' },
  { value: 'chrome', label: 'Chrome' },
  { value: 'firefox', label: 'Firefox' },
  { value: 'edge', label: 'Edge' },
  { value: 'brave', label: 'Brave' },
  { value: 'safari', label: 'Safari' },
]

export function OpenUrlInConfig({ config, onChange }: ConfigProps) {
  const url = (config.url as string) ?? ''
  const browser = (config.browser as string) ?? 'default'
  const incognito = (config.incognito as boolean) ?? false
  const profile = (config.profile as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      <ExpressionInput
        label="URL"
        value={url}
        onChange={(e) => onChange('url', e.target.value)}
        placeholder="https://example.com"
      />

      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Open in
        </label>
        <Select value={browser} onValueChange={(v) => onChange('browser', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {BROWSERS.map((b) => (
              <SelectItem key={b.value} value={b.value}>{b.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {browser !== 'default' && (
        <>
          <div className="flex items-center justify-between">
            <span className="text-note font-medium text-text-2">
              Incognito / private
            </span>
            <Switch
              checked={incognito}
              onCheckedChange={(v) => onChange('incognito', v)}
            />
          </div>

          <Input
            label="Profile"
            value={profile}
            onChange={(e) => onChange('profile', e.target.value)}
            placeholder="Leave empty for the default profile"
          />
        </>
      )}

      {!url && (
        <p className="text-small text-warn mt-1">&#9888; URL is required</p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// BrowserBookmarksConfig
// ---------------------------------------------------------------------------

const BOOKMARK_BROWSERS = [
  { value: 'chrome', label: 'Chrome' },
  { value: 'edge', label: 'Edge' },
  { value: 'brave', label: 'Brave' },
]

const BOOKMARK_ACTIONS = [
  { value: 'list', label: 'List all' },
  { value: 'search', label: 'Search' },
]

export function BrowserBookmarksConfig({ config, onChange }: ConfigProps) {
  const browser = (config.browser as string) ?? 'chrome'
  const action = (config.action as string) ?? 'list'
  const query = (config.query as string) ?? ''
  const profile = (config.profile as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Browser
        </label>
        <Select value={browser} onValueChange={(v) => onChange('browser', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {BOOKMARK_BROWSERS.map((b) => (
              <SelectItem key={b.value} value={b.value}>{b.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Action
        </label>
        <Select value={action} onValueChange={(v) => onChange('action', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {BOOKMARK_ACTIONS.map((a) => (
              <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {action === 'search' && (
        <Input
          label="Query"
          value={query}
          onChange={(e) => onChange('query', e.target.value)}
          placeholder="Search by title or URL"
        />
      )}

      <Input
        label="Profile"
        value={profile}
        onChange={(e) => onChange('profile', e.target.value)}
        placeholder="Default"
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// TabControlConfig
// ---------------------------------------------------------------------------

const TAB_ACTIONS = [
  { value: 'new', label: 'New tab' },
  { value: 'close', label: 'Close tab' },
  { value: 'duplicate', label: 'Duplicate tab' },
  { value: 'reload', label: 'Reload' },
  { value: 'hard-reload', label: 'Hard reload' },
  { value: 'next', label: 'Next tab' },
  { value: 'prev', label: 'Previous tab' },
  { value: 'last', label: 'Last tab' },
  { value: 'reopen', label: 'Reopen closed tab' },
  { value: 'devtools', label: 'Toggle DevTools' },
]

export function TabControlConfig({ config, onChange }: ConfigProps) {
  const action = (config.action as string) ?? 'new'

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Action
        </label>
        <Select value={action} onValueChange={(v) => onChange('action', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TAB_ACTIONS.map((a) => (
              <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <WarningBlock>
        Sends the browser's native hotkey - the browser window must be focused when this node runs.
      </WarningBlock>
    </div>
  )
}

// ---------------------------------------------------------------------------
// UrlTitleLookupConfig
// ---------------------------------------------------------------------------

export function UrlTitleLookupConfig({ config, onChange }: ConfigProps) {
  const url = (config.url as string) ?? ''
  const timeout = (config.timeout as number) ?? 5000

  return (
    <div className="flex flex-col gap-4">
      <ExpressionInput
        label="URL"
        value={url}
        onChange={(e) => onChange('url', e.target.value)}
        placeholder="https://example.com"
      />

      <Input
        label="Timeout (ms)"
        type="number"
        min={0}
        value={String(timeout)}
        onChange={(e) =>
          onChange('timeout', e.target.value === '' ? 5000 : Number(e.target.value))
        }
      />

      {!url && (
        <p className="text-small text-warn mt-1">&#9888; URL is required</p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// GetActiveUrlConfig — no config
// ---------------------------------------------------------------------------

export function GetActiveUrlConfig(_props: ConfigProps) {
  return (
    <div className="flex flex-col gap-4">
      <InfoBlock>
        Reads the focused window's title to extract the browser + page title. URL is only returned if visible in the title bar.
      </InfoBlock>
    </div>
  )
}
