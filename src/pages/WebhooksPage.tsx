// ---------------------------------------------------------------------------
// FrostDeck  -  Webhooks Page
// ---------------------------------------------------------------------------

import { useState, useEffect, useCallback } from 'react'
import { motion } from 'framer-motion'
import {
  Plus,
  Globe,
  Pencil,
  Trash2,
  Play,
  X as XIcon,
  Server,
} from 'lucide-react'
import {
  pageTransition,
  listItemVariants,
} from '@/design-system/animations'
import {
  GlassPanel,
  Button,
  Input,
  Textarea,
  Badge,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Switch,
} from '@/components/ui'
import {
  useWebhookStore,
  type WebhookConfig,
  type HttpMethod,
  type AuthType,
} from '@/stores/webhookStore'
import { useToast } from '@/components/ui/Toast'
import { useSettingsStore } from '@/stores/settingsStore'

// ---------------------------------------------------------------------------
// Method badge color mapping
// ---------------------------------------------------------------------------

const methodVariant: Record<HttpMethod, 'success' | 'info' | 'warning' | 'error' | 'default'> = {
  GET: 'default',
  POST: 'default',
  PUT: 'default',
  DELETE: 'default',
  PATCH: 'default',
}

// Specific background overrides for PATCH (purple) since Badge doesn't have a purple variant
const methodClassName: Record<HttpMethod, string> = {
  GET: '',
  POST: '',
  PUT: '',
  DELETE: '',
  PATCH: 'text-text-2 border-edge',
}

// ---------------------------------------------------------------------------
// Header Key-Value Editor
// ---------------------------------------------------------------------------

function HeaderEditor({
  headers,
  onChange,
}: {
  headers: Record<string, string>
  onChange: (headers: Record<string, string>) => void
}) {
  const entries = Object.entries(headers)

  const handleAdd = () => {
    onChange({ ...headers, '': '' })
  }

  const handleRemove = (key: string) => {
    const next = { ...headers }
    delete next[key]
    onChange(next)
  }

  const handleKeyChange = (oldKey: string, newKey: string) => {
    const next: Record<string, string> = {}
    for (const [k, v] of Object.entries(headers)) {
      next[k === oldKey ? newKey : k] = v
    }
    onChange(next)
  }

  const handleValueChange = (key: string, value: string) => {
    onChange({ ...headers, [key]: value })
  }

  return (
    <div className="flex flex-col gap-2">
      <label className="text-note font-medium text-text-2">
        Headers
      </label>
      {entries.map(([key, value], i) => (
        <div key={i} className="flex items-center gap-2">
          <Input
            placeholder="Header name"
            value={key}
            onChange={(e) => handleKeyChange(key, e.target.value)}
            wrapperClassName="flex-1"
          />
          <Input
            placeholder="Value"
            value={value}
            onChange={(e) => handleValueChange(key, e.target.value)}
            wrapperClassName="flex-1"
          />
          <Button variant="ghost" size="icon" className="shrink-0" onClick={() => handleRemove(key)}>
            <XIcon className="h-3.5 w-3.5" />
          </Button>
        </div>
      ))}
      <Button variant="ghost" size="sm" onClick={handleAdd} className="self-start">
        <Plus className="h-3.5 w-3.5" />
        Add header
      </Button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Webhook Dialog (Add / Edit)
// ---------------------------------------------------------------------------

interface WebhookDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  webhook?: WebhookConfig | null
}

function WebhookDialog({ open, onOpenChange, webhook }: WebhookDialogProps) {
  const addWebhook = useWebhookStore((s) => s.addWebhook)
  const updateWebhook = useWebhookStore((s) => s.updateWebhook)

  const [name, setName] = useState(webhook?.name ?? '')
  const [url, setUrl] = useState(webhook?.url ?? '')
  const [method, setMethod] = useState<HttpMethod>(webhook?.method ?? 'GET')
  const [headers, setHeaders] = useState<Record<string, string>>(webhook?.headers ?? {})
  const [body, setBody] = useState(webhook?.body ?? '')
  const [authType, setAuthType] = useState<AuthType>(webhook?.authType ?? 'none')
  // Never prefill the credential — the read path no longer sends it. A stored
  // credential is signalled by webhook.hasAuth; a blank field keeps it.
  const [authValue, setAuthValue] = useState('')

  const isEdit = !!webhook
  const originalAuthType = webhook?.authType ?? 'none'
  // Offer "leave blank to keep" only when a credential is stored AND the auth
  // type is unchanged; changing the type requires entering a fresh value.
  const authIsSet = isEdit && !!webhook?.hasAuth && authType === originalAuthType

  const handleSave = () => {
    if (!name.trim() || !url.trim()) return

    const trimmedAuth = authValue.trim()
    // Optimistic local hasAuth so the form re-opens with the right hint before
    // the next bootstrap refresh. The repo ignores this field on the wire.
    const nextHasAuth =
      authType === 'none' ? false
      : trimmedAuth ? true
      : authType === originalAuthType ? !!webhook?.hasAuth
      : false

    const data = {
      name: name.trim(),
      url: url.trim(),
      method,
      headers,
      body: body.trim() || undefined,
      authType,
      hasAuth: nextHasAuth,
      // Only send a credential when the user typed a NEW one; blank = keep the
      // stored secret (or, on a type change, the repo clears it).
      ...(authType !== 'none' && trimmedAuth ? { authValue: trimmedAuth } : {}),
    }

    if (isEdit) {
      updateWebhook(webhook.id, data)
    } else {
      addWebhook(data)
    }
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit webhook' : 'New webhook'}</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-4 py-4 max-h-[60vh] overflow-y-auto">
          <Input
            label="Name"
            placeholder="My webhook"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          <div className="grid grid-cols-[120px_1fr] gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-note font-medium text-text-2">
                Method
              </label>
              <Select value={method} onValueChange={(v) => setMethod(v as HttpMethod)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="GET">GET</SelectItem>
                  <SelectItem value="POST">POST</SelectItem>
                  <SelectItem value="PUT">PUT</SelectItem>
                  <SelectItem value="DELETE">DELETE</SelectItem>
                  <SelectItem value="PATCH">PATCH</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Input
              label="URL"
              placeholder="https://api.example.com/webhook"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </div>

          <HeaderEditor headers={headers} onChange={setHeaders} />

          {(method !== 'GET') && (
            <Textarea
              label="Body"
              placeholder='{"key": "value"}'
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="min-h-[80px] font-mono text-note"
              autoResize={false}
            />
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-note font-medium text-text-2">
                Auth type
              </label>
              <Select value={authType} onValueChange={(v) => setAuthType(v as AuthType)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  <SelectItem value="bearer">Bearer token</SelectItem>
                  <SelectItem value="basic">Basic auth</SelectItem>
                  <SelectItem value="api-key">API key</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {authType !== 'none' && (
              <Input
                label={authType === 'bearer' ? 'Token' : authType === 'basic' ? 'Credentials' : 'API Key'}
                placeholder={authIsSet ? 'Credential set, leave blank to keep' : authType === 'basic' ? 'user:password' : 'Enter value'}
                type="password"
                value={authValue}
                onChange={(e) => setAuthValue(e.target.value)}
              />
            )}
          </div>
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost" size="sm">Cancel</Button>
          </DialogClose>
          <Button size="sm" onClick={handleSave} disabled={!name.trim() || !url.trim()}>
            {isEdit ? 'Save changes' : 'Create webhook'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Delete Dialog
// ---------------------------------------------------------------------------

function DeleteDialog({
  open,
  onOpenChange,
  onConfirm,
  name,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  name: string
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Delete webhook</DialogTitle>
        </DialogHeader>
        <p className="text-note text-text-2 py-2">
          Are you sure you want to delete <strong className="text-text">{name}</strong>?
          This action cannot be undone.
        </p>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost" size="sm">Cancel</Button>
          </DialogClose>
          <Button variant="danger-final" size="sm" onClick={onConfirm}>Delete</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Webhook Server Status Bar
// ---------------------------------------------------------------------------

function WebhookServerStatusBar() {
  const [running, setRunning] = useState(false)
  const [port, setPort] = useState<number | null>(null)
  const [portInput, setPortInput] = useState('8765')
  const [loading, setLoading] = useState(false)
  const [lanBound, setLanBound] = useState(false)
  const [lanUrls, setLanUrls] = useState<Array<{ interface: string; url: string }>>([])
  const [showPhoneGuide, setShowPhoneGuide] = useState(false)

  // Pull from settings store so toggles persist across restarts.
  const { addToast } = useToast()
  const bindLan = useSettingsStore((s) => s.settings.webhookBindLan ?? false)
  const authToken = useSettingsStore((s) => s.settings.webhookAuthToken ?? '')
  const updateSetting = useSettingsStore((s) => s.updateSetting)

  const loadStatus = useCallback(async () => {
    try {
      const status = await window.api.webhookServer.status()
      setRunning(status.running)
      setPort(status.port)
      setLanBound(!!status.lanBound)
      if (status.port !== null) setPortInput(String(status.port))
      if (status.running && status.lanBound) {
        const urls = await window.api.webhookServer.getLanUrls()
        setLanUrls(urls)
      } else {
        setLanUrls([])
      }
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => { void loadStatus() }, [loadStatus])

  const showProblem = useCallback((err: unknown) => {
    const text = err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']*': (Error: )?/, '') : String(err)
    addToast({ variant: 'error', title: 'The webhook server is off', description: text })
  }, [addToast])

  const handleStart = useCallback(async () => {
    const p = parseInt(portInput, 10)
    if (isNaN(p) || p < 1 || p > 65535) return
    setLoading(true)
    try {
      await window.api.webhookServer.start(p, {
        bind: bindLan ? 'lan' : 'localhost',
        authToken: authToken || undefined,
      })
      await loadStatus()
    } catch (err) { showProblem(err) }
    finally { setLoading(false) }
  }, [portInput, bindLan, authToken, loadStatus, showProblem])

  const handleStop = useCallback(async () => {
    setLoading(true)
    try { await window.api.webhookServer.stop(); await loadStatus() }
    catch { /* ignore */ }
    finally { setLoading(false) }
  }, [loadStatus])

  /** Restart with the new token, or with `lan` right after the switch was flipped. */
  const handleRestart = useCallback(async (lan: boolean) => {
    setLoading(true)
    try {
      await window.api.webhookServer.stop()
      const p = parseInt(portInput, 10)
      if (!isNaN(p) && p >= 1 && p <= 65535) {
        await window.api.webhookServer.start(p, {
          bind: lan ? 'lan' : 'localhost',
          authToken: authToken || undefined,
        })
      }
    } catch (err) { showProblem(err) }
    finally { await loadStatus(); setLoading(false) }
  }, [portInput, authToken, loadStatus, showProblem])

  const generateToken = useCallback(() => {
    // 24-char base62 token — short enough to paste into a phone shortcut,
    // long enough to be unguessable.
    const alpha = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
    const buf = crypto.getRandomValues(new Uint8Array(24))
    const token = Array.from(buf, (b) => alpha[b % alpha.length]).join('')
    updateSetting('webhookAuthToken', token)
  }, [updateSetting])

  const copyUrl = useCallback((url: string) => {
    navigator.clipboard.writeText(url).catch(() => {})
  }, [])

  return (
    <div className="mx-7 mb-3 rounded-control bg-frost border border-edge overflow-hidden">
      {/* Status row */}
      <div className="flex items-center gap-3 px-4 py-2.5 border-b border-line">
        <Server className="h-4 w-4 text-text-3 shrink-0" />
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <span className={`inline-block h-2 w-2 rounded-full shrink-0 ${running ? 'bg-accent' : 'bg-text-3'}`} />
          <span className="text-note text-text-2">
            {running && port !== null
              ? `Server: Running on port ${port} · ${lanBound ? 'LAN-reachable' : 'localhost only'}`
              : 'Server: Stopped'}
          </span>
        </div>
        {!running && (
          <input
            type="number" min={1} max={65535}
            value={portInput}
            onChange={(e) => setPortInput(e.target.value)}
            className="w-20 px-2 py-1 text-small rounded-small bg-frost border border-control text-text-2 text-center focus:border-accent"
          />
        )}
        <button
          onClick={running ? handleStop : handleStart}
          disabled={loading}
          className="px-3 py-1 text-small font-medium rounded-small border transition-colors disabled:opacity-50 border-edge bg-frost hover:bg-hover text-text-2"
        >
          {loading ? '...' : running ? 'Stop' : 'Start'}
        </button>
      </div>

      {/* Phone-trigger section */}
      <div className="px-4 py-2.5">
        <div className="flex items-center justify-between">
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-2">
              <span className="text-note font-medium text-text">
                Allow phone / LAN devices
              </span>
              {lanBound && running && (
                <span className="text-small px-1.5 py-0.5 rounded-check bg-clear text-accent">
                  On
                </span>
              )}
            </div>
            <p className="text-small text-text-3">
              Bind to <span className="font-mono">0.0.0.0</span> so devices on the same Wi-Fi (phones, tablets, other computers) can trigger workflows.
            </p>
          </div>
          <Switch
            checked={bindLan}
            aria-label="Allow other devices on this network"
            onCheckedChange={(on) => {
              updateSetting('webhookBindLan', on)
              if (running) void handleRestart(on)
            }}
          />
        </div>

        {bindLan && (
          <div className="mt-2.5 flex flex-col gap-2">
            {/* Auth token row */}
            <div className="flex items-center gap-2">
              <span className="text-small text-text-3 w-20 shrink-0">
                Auth token
              </span>
              <input
                type="text"
                value={authToken}
                onChange={(e) => updateSetting('webhookAuthToken', e.target.value)}
                placeholder="Needed for other devices. Press Generate"
                className="flex-1 px-2 py-1 text-small font-mono rounded-small bg-frost border border-control text-text focus:border-accent"
              />
              <button
                onClick={generateToken}
                className="px-2 py-1 text-small rounded-small border border-edge hover:bg-hover text-text-2"
                title="Generate a random 24-char token"
              >
                Generate
              </button>
              {authToken && running && (
                <button
                  onClick={() => void handleRestart(bindLan)}
                  disabled={loading}
                  className="px-2 py-1 text-small rounded-small border border-control bg-clear text-accent hover:bg-hover"
                >
                  Apply
                </button>
              )}
            </div>

            {/* LAN URLs */}
            {running && lanUrls.length > 0 && (
              <div className="flex flex-col gap-1">
                <span className="text-small text-text-3">
                  Reachable URLs
                </span>
                {lanUrls.map((u) => {
                  const exampleUrl = `${u.url}/webhook${authToken ? `?token=${authToken}` : ''}`
                  return (
                    <div key={u.url} className="flex items-center gap-2 text-small">
                      <span className="font-mono truncate flex-1 text-text">
                        {exampleUrl}
                      </span>
                      <span className="text-small text-text-3">({u.interface})</span>
                      <button
                        onClick={() => copyUrl(exampleUrl)}
                        className="px-1.5 py-0.5 text-small rounded-check border border-edge hover:bg-hover text-text-2"
                      >
                        Copy
                      </button>
                    </div>
                  )
                })}
              </div>
            )}

            {/* How-to */}
            <button
              onClick={() => setShowPhoneGuide((v) => !v)}
              className="text-left text-small text-accent hover:underline"
            >
              {showPhoneGuide ? '− Hide' : '+ Show'} setup guide for iOS Shortcuts / Android
            </button>
            {showPhoneGuide && <PhoneSetupGuide urls={lanUrls} token={authToken} />}
          </div>
        )}
      </div>
    </div>
  )
}

function PhoneSetupGuide({ urls, token }: {
  urls: Array<{ interface: string; url: string }>
  token: string
}) {
  const exampleUrl = urls[0]
    ? `${urls[0].url}/webhook${token ? `?token=${token}` : ''}`
    : 'http://<your-computer-ip>:8765/webhook'

  return (
    <div className="mt-2 rounded-small border border-control bg-clear px-3 py-2.5 text-small text-text-2 space-y-2">
      <p className="font-medium text-text">
        Tap your phone → run a workflow on this computer → see the result
      </p>
      <ol className="list-decimal list-inside space-y-1 pl-1">
        <li>
          In the workflow, add a <strong>Webhook trigger</strong> step, set its <em>Method</em> to{' '}
          <span className="font-mono">GET</span> and its <em>Response</em> to
          <span className="font-mono"> Return result</span>, and pick the step whose output you want your phone to see.
        </li>
        <li>
          <strong>iOS</strong>: open Shortcuts → New → add <em>Get contents of URL</em> → paste{' '}
          <span className="font-mono text-accent">{exampleUrl}</span> → add{' '}
          <em>Show result</em>. Tap <em>Add to Home Screen</em> to get a one-tap icon.
        </li>
        <li>
          <strong>Android</strong>: install <em>HTTP shortcuts</em> (free, open-source) → new shortcut →
          paste the URL above → enable <em>Show response</em>.
        </li>
        <li>
          For HTTPS + remote access (outside your Wi-Fi), point something like Tailscale or Cloudflare Tunnel
          at port {urls[0]?.url.match(/:(\d+)/)?.[1] ?? '8765'}.
        </li>
      </ol>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Webhooks Page
// ---------------------------------------------------------------------------

export default function WebhooksPage() {
  const webhooks = useWebhookStore((s) => s.webhooks)
  const deleteWebhook = useWebhookStore((s) => s.deleteWebhook)
  const testWebhook = useWebhookStore((s) => s.testWebhook)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingWebhook, setEditingWebhook] = useState<WebhookConfig | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<WebhookConfig | null>(null)

  const handleEdit = (webhook: WebhookConfig) => {
    setEditingWebhook(webhook)
    setDialogOpen(true)
  }

  const handleAdd = () => {
    setEditingWebhook(null)
    setDialogOpen(true)
  }

  const handleDelete = () => {
    if (deleteTarget) {
      deleteWebhook(deleteTarget.id)
      setDeleteTarget(null)
    }
  }

  const formatTimestamp = (iso?: string) => {
    if (!iso) return null
    const d = new Date(iso)
    return d.toLocaleString()
  }

  return (
    <motion.div
      variants={pageTransition}
      initial="initial"
      animate="animate"
      exit="exit"
      className="flex flex-col h-full"
    >
      {/* Header */}
      <div className="px-7 pb-4 pt-[22px] shrink-0 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-hero">Webhooks</h1>
          <p className="text-note text-text-3 mt-0.5">
            Configure and test HTTP webhook integrations
          </p>
        </div>
        <Button size="sm" onClick={handleAdd}>
          <Plus className="h-4 w-4" />
          New webhook
        </Button>
      </div>

      {/* Webhook server status bar */}
      <WebhookServerStatusBar />

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-7 pb-6">
        <div>
          {webhooks.length > 0 && (
            <motion.div initial="initial" animate="animate">
              {webhooks.map((webhook) => (
                <motion.div key={webhook.id} variants={listItemVariants}>
                  <GlassPanel variant="tile" className="rounded-control p-4 mb-2">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <Badge
                          variant={methodVariant[webhook.method]}
                          className={`font-mono font-semibold text-small min-w-[52px] justify-center ${methodClassName[webhook.method]}`}
                        >
                          {webhook.method}
                        </Badge>
                        <div className="min-w-0 flex-1">
                          <div className="text-note font-semibold text-text">
                            {webhook.name}
                          </div>
                          <div className="text-small text-text-3 font-mono truncate">
                            {webhook.url}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                        {/* Last tested info */}
                        {webhook.lastTestedAt && (
                          <div className="flex flex-wrap items-center gap-1.5 mr-2">
                            <Badge variant={webhook.lastStatus && webhook.lastStatus < 400 ? 'success' : 'error'}>
                              {webhook.lastStatus ?? '???'}
                            </Badge>
                            <span className="text-small text-text-3">
                              {formatTimestamp(webhook.lastTestedAt)}
                            </span>
                          </div>
                        )}

                        <Button variant="ghost" size="icon" onClick={() => testWebhook(webhook.id)} title="Test webhook">
                          <Play className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => handleEdit(webhook)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => setDeleteTarget(webhook)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </GlassPanel>
                </motion.div>
              ))}
            </motion.div>
          )}

          {/* Empty state */}
          {webhooks.length === 0 && (
            <GlassPanel variant="tile" className="rounded-panel p-10 flex flex-col items-center justify-center text-center">
              <Globe className="fr-icon mb-3 text-text-2" />
              <h3 className="text-body font-semibold text-text mb-1">
                No webhooks configured
              </h3>
              <p className="text-note text-text-3 mb-4 max-w-sm">
                Set up HTTP webhooks to integrate FrostDeck with external services and APIs.
              </p>
              <Button size="sm" onClick={handleAdd}>
                <Plus className="h-4 w-4" />
                New webhook
              </Button>
            </GlassPanel>
          )}
        </div>
      </div>

      {/* Dialogs */}
      <WebhookDialog
        // A new form each time, filled with what is being edited
        key={`${dialogOpen}-${editingWebhook?.id ?? 'new'}`}
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open)
          if (!open) setEditingWebhook(null)
        }}
        webhook={editingWebhook}
      />
      <DeleteDialog
        open={!!deleteTarget}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null) }}
        onConfirm={handleDelete}
        name={deleteTarget?.name ?? ''}
      />
    </motion.div>
  )
}
