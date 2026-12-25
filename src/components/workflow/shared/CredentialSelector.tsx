// ---------------------------------------------------------------------------
// FrostDeck  -  CredentialSelector  (secret / API key input with dropdown)
// Lists available secrets from the vault so users can pick instead of typing.
// ---------------------------------------------------------------------------

import { useState, useEffect, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { Lock, ChevronDown, Plus, Key, Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input, Button } from '@/components/ui'

type OAuthProvider = 'slack' | 'github' | 'google' | 'notion'

const OAUTH_PROVIDER_LABEL: Record<OAuthProvider, string> = {
  slack: 'Connect with Slack',
  github: 'Connect with GitHub',
  google: 'Connect with Google',
  notion: 'Connect with Notion',
}

export interface CredentialSelectorProps {
  label?: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  /** Hint for where to get the key, e.g. "Slack", "GitHub" */
  serviceHint?: string
  /** Suggested secret key name, e.g. "SLACK_TOKEN" */
  suggestedKeyName?: string
  /** If provided, shows an OAuth "Connect with X" button for the given provider */
  oauthProvider?: OAuthProvider
}

export function CredentialSelector({
  label = 'API Key / Secret',
  value,
  onChange,
  placeholder,
  serviceHint,
  suggestedKeyName,
  oauthProvider,
}: CredentialSelectorProps) {
  const [secrets, setSecrets] = useState<string[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [showAddForm, setShowAddForm] = useState(false)
  const [newKeyName, setNewKeyName] = useState(suggestedKeyName ?? '')
  const [newKeyValue, setNewKeyValue] = useState('')
  const triggerRef = useRef<HTMLDivElement>(null)
  const [dropdownPos, setDropdownPos] = useState({ top: 0, left: 0, width: 0 })

  // OAuth flow state
  const [showOAuthForm, setShowOAuthForm] = useState(false)
  const [oauthClientId, setOAuthClientId] = useState('')
  const [oauthClientSecret, setOAuthClientSecret] = useState('')
  const [oauthLoading, setOAuthLoading] = useState(false)
  const [oauthStatus, setOAuthStatus] = useState<{ success: boolean; message: string } | null>(null)

  const handleOAuthAuthorize = useCallback(async () => {
    if (!oauthProvider || !oauthClientId.trim() || !oauthClientSecret.trim()) return
    setOAuthLoading(true)
    setOAuthStatus(null)
    try {
      const result = await window.api?.oauth?.start?.(
        oauthProvider,
        oauthClientId.trim(),
        oauthClientSecret.trim(),
      )
      if (result?.success) {
        const secretKey = `oauth_${oauthProvider}_access_token`
        setOAuthStatus({ success: true, message: `Connected! Token saved as \`${secretKey}\`` })
        onChange(`{{secrets.${secretKey}}}`)
        setShowOAuthForm(false)
        setOAuthClientId('')
        setOAuthClientSecret('')
      } else {
        setOAuthStatus({ success: false, message: result?.error ?? 'Authorization failed' })
      }
    } catch (err) {
      setOAuthStatus({
        success: false,
        message: err instanceof Error ? err.message : 'Unknown error',
      })
    } finally {
      setOAuthLoading(false)
    }
  }, [oauthProvider, oauthClientId, oauthClientSecret, onChange])

  // Load available secrets
  useEffect(() => {
    window.api?.secrets?.list?.()
      .then((keys: string[]) => setSecrets(keys ?? []))
      .catch(() => {})
  }, [isOpen])

  // Position dropdown
  useEffect(() => {
    if (isOpen && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect()
      setDropdownPos({
        top: rect.bottom + 4,
        left: rect.left,
        width: rect.width,
      })
    }
  }, [isOpen])

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return
    const handler = (e: MouseEvent) => {
      if (triggerRef.current && !triggerRef.current.contains(e.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [isOpen])

  const isSecretRef = value.startsWith('{{secrets.')
  const currentSecretKey = isSecretRef
    ? value.replace('{{secrets.', '').replace('}}', '')
    : null

  const filteredSecrets = secrets.filter((s) =>
    s.toLowerCase().includes(search.toLowerCase())
  )

  const handleSelectSecret = useCallback(
    (key: string) => {
      onChange(`{{secrets.${key}}}`)
      setIsOpen(false)
      setSearch('')
    },
    [onChange]
  )

  const handleAddSecret = useCallback(async () => {
    if (!newKeyName.trim() || !newKeyValue.trim()) return
    try {
      await window.api?.secrets?.set?.(newKeyName.trim(), newKeyValue.trim())
      onChange(`{{secrets.${newKeyName.trim()}}}`)
      setNewKeyName('')
      setNewKeyValue('')
      setShowAddForm(false)
      setIsOpen(false)
    } catch {}
  }, [newKeyName, newKeyValue, onChange])

  const handleClearSecret = () => {
    onChange('')
    setIsOpen(false)
  }

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label className="text-note font-medium text-text-2">
          {label}
        </label>
      )}

      <div ref={triggerRef} className="relative">
        {/* Current value display / selector trigger */}
        {isSecretRef ? (
          // Show selected secret as a pill
          <button
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            className={cn(
              'w-full flex items-center gap-2 h-9 px-3 rounded-control',
              'bg-clear border border-control',
              'text-note text-left cursor-pointer transition-all',
              'hover:border-control'
            )}
          >
            <Key className="w-3.5 h-3.5 text-accent" />
            <span className="flex-1 font-mono text-accent truncate">
              {currentSecretKey}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-accent" />
          </button>
        ) : (
          // Manual input + dropdown trigger
          <div className="flex gap-1.5">
            <Input
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder={placeholder ?? 'Enter value or select from vault...'}
              prefix={<Lock className="w-3.5 h-3.5 text-text-3" />}
              wrapperClassName="flex-1"
            />
            <Button
              variant="secondary"
              size="sm"
              type="button"
              onClick={() => setIsOpen(!isOpen)}
              className="shrink-0 h-9 px-2"
              title="Select from vault"
            >
              <Key className="w-3.5 h-3.5" />
              <ChevronDown className="w-3 h-3 ml-0.5" />
            </Button>
          </div>
        )}

        {/* Dropdown portal */}
        {isOpen &&
          createPortal(
            <AnimatePresence>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="fixed z-[100] rounded-control border border-edge bg-over shadow-over overflow-hidden"
                style={{
                  top: dropdownPos.top,
                  left: dropdownPos.left,
                  width: Math.max(dropdownPos.width, 280),
                  maxHeight: 320,
                }}
                onMouseDown={(e) => e.stopPropagation()}
              >
                {/* Search */}
                <div className="px-2 pt-2 pb-1">
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search secrets..."
                    className="h-7 text-small"
                    autoFocus
                  />
                </div>

                {/* Secret list */}
                <div className="overflow-y-auto max-h-[180px]">
                  {filteredSecrets.length > 0 ? (
                    filteredSecrets.map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleSelectSecret(key)}
                        className={cn(
                          'w-full flex items-center gap-2 px-3 py-1.5 text-left transition-colors',
                          currentSecretKey === key
                            ? 'bg-clear'
                            : 'hover:bg-hover'
                        )}
                      >
                        <Key className="w-3 h-3 text-text-3 shrink-0" />
                        <span className="text-small font-mono text-text truncate flex-1">
                          {key}
                        </span>
                        {currentSecretKey === key && (
                          <Check className="w-3 h-3 text-accent shrink-0" />
                        )}
                      </button>
                    ))
                  ) : (
                    <p className="px-3 py-2 text-small text-text-3">
                      {secrets.length === 0 ? 'No secrets stored yet' : 'No matching secrets'}
                    </p>
                  )}
                </div>

                {/* Divider */}
                <div className="h-px bg-line" />

                {/* Add new secret */}
                {!showAddForm ? (
                  <div className="flex items-center gap-2 p-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddForm(true)
                        setNewKeyName(suggestedKeyName ?? '')
                      }}
                      className="flex items-center gap-1.5 text-small text-accent hover:underline cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      Add new secret
                    </button>
                    {isSecretRef && (
                      <button
                        type="button"
                        onClick={handleClearSecret}
                        className="ml-auto text-small text-text-3 hover:text-danger cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="p-2 flex flex-col gap-1.5">
                    <Input
                      value={newKeyName}
                      onChange={(e) => setNewKeyName(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''))}
                      placeholder="KEY_NAME"
                      className="h-7 text-small font-mono"
                    />
                    <Input
                      value={newKeyValue}
                      onChange={(e) => setNewKeyValue(e.target.value)}
                      placeholder="Secret value..."
                      type="password"
                      className="h-7 text-small"
                    />
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        type="button"
                        onClick={handleAddSecret}
                        disabled={!newKeyName.trim() || !newKeyValue.trim()}
                        className="flex-1 h-7 text-small"
                      >
                        Save & use
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        type="button"
                        onClick={() => setShowAddForm(false)}
                        className="h-7 text-small"
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>,
            document.body
          )}
      </div>

      {/* OAuth connect button + inline form */}
      {oauthProvider && (
        <div className="flex flex-col gap-1.5">
          {!showOAuthForm ? (
            <button
              type="button"
              onClick={() => {
                setShowOAuthForm(true)
                setOAuthStatus(null)
              }}
              className="fr-button fr-button-small"
            >
              {OAUTH_PROVIDER_LABEL[oauthProvider]}
            </button>
          ) : (
            <div className="flex flex-col gap-1.5 p-2.5 rounded-control border border-edge bg-over">
              <p className="text-small text-text-3 font-medium">
                Enter your {OAUTH_PROVIDER_LABEL[oauthProvider].replace('Connect with ', '')} OAuth app credentials
              </p>
              <Input
                value={oauthClientId}
                onChange={(e) => setOAuthClientId(e.target.value)}
                placeholder="Client ID"
                className="h-7 text-small"
                disabled={oauthLoading}
              />
              <Input
                value={oauthClientSecret}
                onChange={(e) => setOAuthClientSecret(e.target.value)}
                placeholder="Client secret"
                type="password"
                className="h-7 text-small"
                disabled={oauthLoading}
              />
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  type="button"
                  onClick={handleOAuthAuthorize}
                  disabled={oauthLoading || !oauthClientId.trim() || !oauthClientSecret.trim()}
                  className="flex-1"
                >
                  {oauthLoading ? 'Authorizing...' : 'Authorize'}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  onClick={() => {
                    setShowOAuthForm(false)
                    setOAuthStatus(null)
                  }}
                  disabled={oauthLoading}
                  className="h-7 text-small"
                >
                  Cancel
                </Button>
              </div>
              {oauthStatus && (
                <p
                  className={cn(
                    'text-small font-mono break-all',
                    oauthStatus.success
                      ? 'text-ok'
                      : 'text-danger',
                  )}
                >
                  {oauthStatus.message}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Service hint */}
      {serviceHint && (
        <p className="text-small text-text-3">
          Get your key from {serviceHint}
        </p>
      )}
    </div>
  )
}
