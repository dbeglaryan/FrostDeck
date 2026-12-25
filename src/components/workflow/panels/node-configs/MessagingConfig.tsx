// ---------------------------------------------------------------------------
// FrostDeck  -  Messaging node config forms (placeholders)
// (discord, telegram, teams, sms, push-notification)
// ---------------------------------------------------------------------------

import { useState, useEffect } from 'react'
import {
  Switch,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui'
import { ExpressionInput } from '@/components/workflow/ExpressionInput'
import { ExpressionTextarea } from '@/components/workflow/ExpressionTextarea'
import { CredentialSelector } from '@/components/workflow/shared/CredentialSelector'
import { ResolutionPreview } from '@/components/workflow/ResolutionPreview'
import { useLivePreview } from '@/hooks/useLivePreview'
import { parseDiscordWebhook } from '@/lib/url-parsers'
import {
  MessageCircle,
  Send,
  Users,
  Phone,
  Bell,
} from 'lucide-react'
import { ServiceBanner } from '@/components/workflow/shared/ServiceBanner'

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

// ---------------------------------------------------------------------------
// Reusable: API key field with secrets hint
// ---------------------------------------------------------------------------

function ApiKeyField({
  label,
  value,
  onChange,
  placeholder,
  helpText,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder: string
  helpText: string
}) {
  const suggestedKey = placeholder
    .replace(/.*\{\{secrets\./, '')
    .replace(/\}\}.*/, '')
    .replace(/[^A-Z0-9_]/gi, '')
    .toUpperCase()
  return (
    <CredentialSelector
      label={label}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      serviceHint={helpText}
      suggestedKeyName={suggestedKey || undefined}
    />
  )
}

// ---------------------------------------------------------------------------
// Reusable: Test connection button (placeholder)
// ---------------------------------------------------------------------------

// TestConnectionButton removed — non-functional placeholder

// ---------------------------------------------------------------------------
// Reusable: Preview box
// ---------------------------------------------------------------------------

function PreviewBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-control bg-frost border border-edge px-3 py-2">
      <div className="text-small text-text-3 font-mono break-all">
        {children}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Service colors
// ---------------------------------------------------------------------------

const SERVICE_COLORS = {
  discord: 'var(--fr-text-2)',
  telegram: 'var(--fr-text-2)',
  teams: 'var(--fr-text-2)',
  twilio: 'var(--fr-text-2)',
  push: 'var(--fr-text-2)',
}

// ---------------------------------------------------------------------------
// Reusable: Discord webhook paste field (auto-fills webhookUrl, validates)
// ---------------------------------------------------------------------------

function DiscordWebhookPasteField({
  onResolved,
}: {
  onResolved: (webhookUrl: string) => void
}) {
  const [urlPaste, setUrlPaste] = useState('')
  // Returning null → error status; returning the trimmed URL → resolved status.
  const { status, result } = useLivePreview(
    urlPaste,
    (raw) => (parseDiscordWebhook(raw) !== null ? raw.trim() : null),
    { debounceMs: 250 },
  )

  useEffect(() => {
    if (result) onResolved(result)

  }, [result])

  return (
    <div className="flex flex-col gap-1">
      <ExpressionInput
        label="Paste Discord webhook URL"
        value={urlPaste}
        onChange={(e) => setUrlPaste(e.target.value)}
        placeholder="https://discord.com/api/webhooks/<id>/<token>"
        className="font-mono text-note"
      />
      <ResolutionPreview
        status={status}
        result={result}
        error="Not a valid Discord webhook URL."
        formatResult={() => 'Valid Discord webhook'}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// 1. DiscordSendMessageConfig
// ---------------------------------------------------------------------------

export function DiscordSendMessageConfig({ config, onChange }: ConfigProps) {
  const webhookUrl = (config.webhookUrl as string) ?? ''
  const message = (config.message as string) ?? ''
  const username = (config.username as string) ?? ''
  const avatarUrl = (config.avatarUrl as string) ?? ''
  const useEmbed = (config.useEmbed as boolean) ?? false
  const embedTitle = (config.embedTitle as string) ?? ''
  const embedDescription = (config.embedDescription as string) ?? ''
  const embedColor = (config.embedColor as string) ?? '#5865F2'

  return (
    <div className="flex flex-col gap-4">
      <ServiceBanner
        icon={MessageCircle}
        service="Discord - Send Message"
        description="Send a message via Discord webhook"
      />

      <DiscordWebhookPasteField
        onResolved={(validUrl) => onChange('webhookUrl', validUrl)}
      />

      <ExpressionInput
        label="Webhook URL"
        value={webhookUrl}
        onChange={(e) => onChange('webhookUrl', e.target.value)}
        placeholder="https://discord.com/api/webhooks/... or {{webhookUrl}}"
        className="font-mono text-note"
      />
      <p className="text-small text-text-3 -mt-2">
        Server Settings &gt; Integrations &gt; Webhooks
      </p>

      <ExpressionTextarea
        label="Message"
        value={message}
        onChange={(e) => onChange('message', e.target.value)}
        placeholder="Hello from FrostDeck! {{variable}}"
        className="min-h-[80px]"
        autoResize
      />

      <ExpressionInput
        label="Username override (optional)"
        value={username}
        onChange={(e) => onChange('username', e.target.value)}
        placeholder="FrostDeck Bot or {{username}}"
      />

      <ExpressionInput
        label="Avatar URL (optional)"
        value={avatarUrl}
        onChange={(e) => onChange('avatarUrl', e.target.value)}
        placeholder="https://example.com/avatar.png or {{avatarUrl}}"
      />

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div className="flex flex-col">
            <span className="text-note font-medium text-text-2">
              Rich embed
            </span>
            <span className="text-small text-text-3">
              Send as a rich embed message
            </span>
          </div>
          <Switch
            checked={useEmbed}
            onCheckedChange={(v) => onChange('useEmbed', v)}
          />
        </div>
        {useEmbed && (
          <div className="flex flex-col gap-3 rounded-small bg-frost border border-edge p-3">
            <ExpressionInput
              label="Embed title"
              value={embedTitle}
              onChange={(e) => onChange('embedTitle', e.target.value)}
              placeholder="Notification or {{embedTitle}}"
            />
            <ExpressionTextarea
              label="Embed description"
              value={embedDescription}
              onChange={(e) => onChange('embedDescription', e.target.value)}
              placeholder="Details here..."
              className="min-h-[60px]"
              autoResize
            />
            <ExpressionInput
              label="Embed color (hex)"
              value={embedColor}
              onChange={(e) => onChange('embedColor', e.target.value)}
              placeholder="#5865F2 or {{embedColor}}"
              className="font-mono text-note"
            />
          </div>
        )}
      </div>


      <PreviewBox>
        <span style={{ color: SERVICE_COLORS.discord, fontWeight: 600 }}>Discord</span>{' '}
        {useEmbed ? 'Embed' : 'Message'}: {message ? (message.length > 30 ? message.slice(0, 30) + '...' : message) : '...'}
        {username ? ` (as ${username})` : ''}
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 2. TelegramSendMessageConfig
// ---------------------------------------------------------------------------

export function TelegramSendMessageConfig({ config, onChange }: ConfigProps) {
  const botToken = (config.botToken as string) ?? ''
  const chatId = (config.chatId as string) ?? ''
  const message = (config.message as string) ?? ''
  const parseMode = (config.parseMode as string) ?? 'Markdown'
  const disableNotification = (config.disableNotification as boolean) ?? false

  return (
    <div className="flex flex-col gap-4">
      <ServiceBanner
        icon={Send}
        service="Telegram - Send Message"
        description="Send a message via Telegram Bot API"
      />

      <ApiKeyField
        label="Bot token"
        value={botToken}
        onChange={(v) => onChange('botToken', v)}
        placeholder="Use {{secrets.TELEGRAM_BOT_TOKEN}}"
        helpText="Get a bot token from @BotFather on Telegram"
      />

      <ExpressionInput
        label="Chat ID"
        value={chatId}
        onChange={(e) => onChange('chatId', e.target.value)}
        // Accepts numeric chat ID or @username
        placeholder="Accepts numeric chat ID or @username, e.g. -1001234567890, @channelname, or {{chatId}}"
        className="font-mono text-note"
      />
      <p className="text-small text-text-3 -mt-2">
        Use @userinfobot to find your chat ID
      </p>

      <ExpressionTextarea
        label="Message"
        value={message}
        onChange={(e) => onChange('message', e.target.value)}
        placeholder="Hello from FrostDeck! {{variable}}"
        className="min-h-[80px]"
        autoResize
      />

      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Parse mode
        </label>
        <div className="flex gap-1.5">
          {['Markdown', 'HTML'].map((mode) => {
            const active = parseMode === mode
            return (
              <button
                key={mode}
                type="button"
                onClick={() => onChange('parseMode', mode)}
                className={`
                  flex-1 px-2.5 py-1.5 rounded-check text-small font-medium border transition-all cursor-pointer
 ${active
                    ? 'text-text-2 border-edge'
                    : 'bg-transparent text-text-3 border-edge hover:border-control'
                  }
                `}
              >
                {mode}
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex items-center justify-between">
        <span className="text-note font-medium text-text-2">
          Disable notification
        </span>
        <Switch
          checked={disableNotification}
          onCheckedChange={(v) => onChange('disableNotification', v)}
        />
      </div>


      <PreviewBox>
        <span style={{ color: SERVICE_COLORS.telegram, fontWeight: 600 }}>Telegram</span>{' '}
        Send to {chatId || '...'}: {message ? (message.length > 25 ? message.slice(0, 25) + '...' : message) : '...'}
        {` [${parseMode}]`}
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 3. TeamsSendMessageConfig
// ---------------------------------------------------------------------------

export function TeamsSendMessageConfig({ config, onChange }: ConfigProps) {
  const webhookUrl = (config.webhookUrl as string) ?? ''
  const message = (config.message as string) ?? ''
  const useCard = (config.useCard as boolean) ?? false
  const cardTitle = (config.cardTitle as string) ?? ''
  const cardSubtitle = (config.cardSubtitle as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      <ServiceBanner
        icon={Users}
        service="Microsoft Teams - Send Message"
        description="Send a message via Teams webhook"
      />

      <ExpressionInput
        label="Webhook URL"
        value={webhookUrl}
        onChange={(e) => onChange('webhookUrl', e.target.value)}
        placeholder="https://outlook.office.com/webhook/... or {{webhookUrl}}"
        className="font-mono text-note"
      />
      <p className="text-small text-text-3 -mt-2">
        Channel &gt; Connectors &gt; Incoming Webhook
      </p>

      <ExpressionTextarea
        label="Message"
        value={message}
        onChange={(e) => onChange('message', e.target.value)}
        placeholder="Hello from FrostDeck! {{variable}}"
        className="min-h-[80px]"
        autoResize
      />

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div className="flex flex-col">
            <span className="text-note font-medium text-text-2">
              Adaptive card
            </span>
            <span className="text-small text-text-3">
              Send as a rich adaptive card
            </span>
          </div>
          <Switch
            checked={useCard}
            onCheckedChange={(v) => onChange('useCard', v)}
          />
        </div>
        {useCard && (
          <div className="flex flex-col gap-3 rounded-small bg-frost border border-edge p-3">
            <ExpressionInput
              label="Card title"
              value={cardTitle}
              onChange={(e) => onChange('cardTitle', e.target.value)}
              placeholder="Notification or {{cardTitle}}"
            />
            <ExpressionInput
              label="Card subtitle"
              value={cardSubtitle}
              onChange={(e) => onChange('cardSubtitle', e.target.value)}
              placeholder="From FrostDeck workflow or {{cardSubtitle}}"
            />
          </div>
        )}
      </div>


      <PreviewBox>
        <span style={{ color: SERVICE_COLORS.teams, fontWeight: 600 }}>Teams</span>{' '}
        {useCard ? 'Card' : 'Message'}: {message ? (message.length > 30 ? message.slice(0, 30) + '...' : message) : '...'}
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 4. SmsSendConfig
// ---------------------------------------------------------------------------

export function SmsSendConfig({ config, onChange }: ConfigProps) {
  const accountSid = (config.accountSid as string) ?? ''
  const authToken = (config.authToken as string) ?? ''
  const fromNumber = (config.fromNumber as string) ?? ''
  const toNumber = (config.toNumber as string) ?? ''
  const message = (config.message as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      <ServiceBanner
        icon={Phone}
        service="SMS - Send Message"
        description="Send an SMS via Twilio"
      />

      <ApiKeyField
        label="Account SID"
        value={accountSid}
        onChange={(v) => onChange('accountSid', v)}
        placeholder="Use {{secrets.TWILIO_ACCOUNT_SID}}"
        helpText="Find your SID at console.twilio.com"
      />

      <ApiKeyField
        label="Auth token"
        value={authToken}
        onChange={(v) => onChange('authToken', v)}
        placeholder="Use {{secrets.TWILIO_AUTH_TOKEN}}"
        helpText="Find your Auth Token in the Twilio console"
      />

      <div className="flex gap-3">
        <ExpressionInput
          label="From number"
          value={fromNumber}
          onChange={(e) => onChange('fromNumber', e.target.value)}
          placeholder="+15551234567 or {{fromNumber}}"
          wrapperClassName="flex-1"
          className="font-mono text-note"
        />
        <ExpressionInput
          label="To number"
          value={toNumber}
          onChange={(e) => onChange('toNumber', e.target.value)}
          placeholder="+15559876543 or {{toNumber}}"
          wrapperClassName="flex-1"
          className="font-mono text-note"
        />
      </div>

      <ExpressionTextarea
        label="Message"
        value={message}
        onChange={(e) => onChange('message', e.target.value)}
        placeholder="Your verification code is {{code}}"
        className="min-h-[60px]"
        autoResize
      />
      <p className="text-small text-text-3 -mt-2">
        SMS messages are limited to 1600 characters
      </p>


      <PreviewBox>
        <span style={{ color: SERVICE_COLORS.twilio, fontWeight: 600 }}>SMS</span>{' '}
        {fromNumber || '...'} -&gt; {toNumber || '...'}: {message ? (message.length > 25 ? message.slice(0, 25) + '...' : message) : '...'}
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 5. PushNotificationConfig
// ---------------------------------------------------------------------------

const PUSH_SERVICES = [
  { value: 'pushover', label: 'Pushover' },
  { value: 'pushbullet', label: 'Pushbullet' },
]

const PUSH_PRIORITIES = [
  { value: '-2', label: 'Lowest' },
  { value: '-1', label: 'Low' },
  { value: '0', label: 'Normal' },
  { value: '1', label: 'High' },
  { value: '2', label: 'Emergency' },
]

export function PushNotificationConfig({ config, onChange }: ConfigProps) {
  const service = (config.service as string) ?? 'pushover'
  const apiKey = (config.apiKey as string) ?? ''
  const userKey = (config.userKey as string) ?? ''
  const title = (config.title as string) ?? ''
  const message = (config.message as string) ?? ''
  const priority = (config.priority as string) ?? '0'
  const url = (config.url as string) ?? ''

  const serviceLabel = PUSH_SERVICES.find((s) => s.value === service)?.label ?? service
  const priorityLabel = PUSH_PRIORITIES.find((p) => p.value === priority)?.label ?? 'Normal'

  return (
    <div className="flex flex-col gap-4">
      <ServiceBanner
        icon={Bell}
        service="Push Notification"
        description="Send push notifications to your devices"
      />

      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Service
        </label>
        <div className="flex gap-1.5">
          {PUSH_SERVICES.map((s) => {
            const active = service === s.value
            return (
              <button
                key={s.value}
                type="button"
                onClick={() => onChange('service', s.value)}
                className={`
                  flex-1 px-2.5 py-1.5 rounded-check text-small font-medium border transition-all cursor-pointer
 ${active
                    ? 'text-warn border-edge'
                    : 'bg-transparent text-text-3 border-edge hover:border-control'
                  }
                `}
              >
                {s.label}
              </button>
            )
          })}
        </div>
      </div>

      <ApiKeyField
        label="API key / access token"
        value={apiKey}
        onChange={(v) => onChange('apiKey', v)}
        placeholder={`Use {{secrets.${service.toUpperCase()}_API_KEY}}`}
        helpText={
          service === 'pushover'
            ? 'Get your API token at pushover.net/apps/build'
            : 'Get your access token at pushbullet.com/#settings'
        }
      />

      {service === 'pushover' && (
        <ExpressionInput
          label="User key"
          type="password"
          value={userKey}
          onChange={(e) => onChange('userKey', e.target.value)}
          placeholder="Use {{secrets.PUSHOVER_USER_KEY}}"
          className="font-mono text-note"
        />
      )}

      <ExpressionInput
        label="Title"
        value={title}
        onChange={(e) => onChange('title', e.target.value)}
        placeholder="Workflow complete"
      />

      <ExpressionTextarea
        label="Message"
        value={message}
        onChange={(e) => onChange('message', e.target.value)}
        placeholder="Task finished successfully! {{result}}"
        className="min-h-[60px]"
        autoResize
      />

      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Priority
        </label>
        <Select value={priority} onValueChange={(v) => onChange('priority', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PUSH_PRIORITIES.map((p) => (
              <SelectItem key={p.value} value={p.value}>
                {p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <ExpressionInput
        label="URL (optional)"
        value={url}
        onChange={(e) => onChange('url', e.target.value)}
        placeholder="https://example.com/details or {{url}}"
      />


      <PreviewBox>
        <span style={{ color: SERVICE_COLORS.push, fontWeight: 600 }}>{serviceLabel}</span>{' '}
        [{priorityLabel}] {title || '(no title)'}: {message ? (message.length > 25 ? message.slice(0, 25) + '...' : message) : '...'}
      </PreviewBox>
    </div>
  )
}
