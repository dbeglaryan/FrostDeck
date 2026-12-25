import { describe, expect, it, vi } from 'vitest'

// oauth-manager imports electron (BrowserWindow) at module load; stub it since
// these tests only exercise the pure provider-config URL builders.
vi.mock('electron', () => ({ BrowserWindow: class {} }))
vi.mock('./secrets-vault', () => ({ setSecret: vi.fn() }))

import { getProviderConfig, type OAuthProvider } from './oauth-manager'

const REDIRECT = 'http://127.0.0.1:12345/callback'
const ALL: OAuthProvider[] = ['slack', 'github', 'google', 'notion']

describe('OAuth provider security params', () => {
  it.each(ALL)('includes the CSRF state in the %s auth URL', (provider) => {
    const config = getProviderConfig(provider)
    const url = new URL(
      config.buildAuthUrl('client-id', REDIRECT, { state: 'the-state-token' }),
    )
    expect(url.searchParams.get('state')).toBe('the-state-token')
  })

  it('adds PKCE S256 challenge for Google when a challenge is provided', () => {
    const config = getProviderConfig('google')
    expect(config.usePKCE).toBe(true)
    const url = new URL(
      config.buildAuthUrl('client-id', REDIRECT, {
        state: 's',
        codeChallenge: 'the-challenge',
      }),
    )
    expect(url.searchParams.get('code_challenge')).toBe('the-challenge')
    expect(url.searchParams.get('code_challenge_method')).toBe('S256')
  })

  it('does not enable PKCE for providers that do not support it', () => {
    for (const provider of ['slack', 'github', 'notion'] as OAuthProvider[]) {
      expect(getProviderConfig(provider).usePKCE).toBeFalsy()
    }
  })

  it('never emits a code_challenge when none is supplied', () => {
    for (const provider of ALL) {
      const url = new URL(
        getProviderConfig(provider).buildAuthUrl('client-id', REDIRECT, { state: 's' }),
      )
      expect(url.searchParams.has('code_challenge')).toBe(false)
    }
  })
})
