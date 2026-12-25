// ---------------------------------------------------------------------------
// FrostDeck  -  Email node config form (send-email)
// ---------------------------------------------------------------------------

import { Input, Switch } from '@/components/ui'
import { ExpressionInput } from '@/components/workflow/ExpressionInput'
import { ExpressionTextarea } from '@/components/workflow/ExpressionTextarea'

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

// ---------------------------------------------------------------------------
// SendEmailConfig
// ---------------------------------------------------------------------------

export function SendEmailConfig({ config, onChange }: ConfigProps) {
  const smtpHost = (config.smtpHost as string) ?? ''
  const smtpPort = (config.smtpPort as string) ?? '587'
  const smtpUser = (config.smtpUser as string) ?? ''
  const smtpPass = (config.smtpPass as string) ?? ''
  const to = (config.to as string) ?? ''
  const subject = (config.subject as string) ?? ''
  const body = (config.body as string) ?? ''
  const isHtml = (config.isHtml as boolean) ?? false

  return (
    <div className="flex flex-col gap-4">
      {/* SMTP Settings */}
      <p className="text-small font-semibold text-text-2">
        SMTP server
      </p>

      <div className="flex gap-2">
        <ExpressionInput
          label="Host"
          value={smtpHost}
          onChange={(e) => onChange('smtpHost', e.target.value)}
          placeholder="smtp.gmail.com"
          wrapperClassName="flex-[3]"
        />
        <Input
          label="Port"
          type="number"
          value={smtpPort}
          onChange={(e) => onChange('smtpPort', e.target.value)}
          placeholder="587"
          wrapperClassName="flex-1"
        />
      </div>

      <ExpressionInput
        label="Username"
        value={smtpUser}
        onChange={(e) => onChange('smtpUser', e.target.value)}
        placeholder="user@example.com"
      />

      <Input
        label="Password"
        type="password"
        value={smtpPass}
        onChange={(e) => onChange('smtpPass', e.target.value)}
        placeholder="App password or SMTP password"
      />

      {/* Message */}
      <p className="text-small font-semibold text-text-2 mt-2">
        Message
      </p>

      <ExpressionInput
        label="To"
        value={to}
        onChange={(e) => onChange('to', e.target.value)}
        placeholder="recipient@example.com"
      />
      {to && !to.includes('@') && (
        <p className="text-small text-warn mt-1">&#9888; This doesn't look like a valid email address</p>
      )}

      <ExpressionInput
        label="CC"
        value={(config.cc as string) ?? ''}
        onChange={(e) => onChange('cc', e.target.value)}
        placeholder="cc@example.com (comma-separated)"
      />

      <ExpressionInput
        label="BCC"
        value={(config.bcc as string) ?? ''}
        onChange={(e) => onChange('bcc', e.target.value)}
        placeholder="bcc@example.com (comma-separated)"
      />

      <ExpressionInput
        label="Subject"
        value={subject}
        onChange={(e) => onChange('subject', e.target.value)}
        placeholder="Email subject line"
      />

      <ExpressionTextarea
        label="Body"
        value={body}
        onChange={(e) => onChange('body', e.target.value)}
        placeholder="Email body content... Use {{variable}} for dynamic values"
        className="min-h-[100px]"
        autoResize
      />

      {/* HTML toggle */}
      <div className="flex items-center justify-between">
        <span className="text-note font-medium text-text-2">
          Send as HTML
        </span>
        <Switch
          checked={isHtml}
          onCheckedChange={(v) => onChange('isHtml', v)}
        />
      </div>
      <p className="text-small text-text-3 -mt-2">
        {isHtml
          ? 'Body will be sent as HTML content'
          : 'Body will be sent as plain text'}
      </p>

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        Send to: {to || '(no recipient)'} | Subject: {subject || '(no subject)'}
      </div>
    </div>
  )
}
