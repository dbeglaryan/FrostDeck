// ---------------------------------------------------------------------------
// FrostDeck  -  OAuth 2.0 Manager
// ---------------------------------------------------------------------------
//
// Handles OAuth 2.0 authorization code flows using a temporary localhost
// callback server. Opens a BrowserWindow for the provider's auth page,
// receives the authorization code, exchanges it for an access token, and
// stores the token in the secrets vault.
//

import { BrowserWindow } from 'electron'
import * as http from 'http'
import * as crypto from 'crypto'
import { setSecret } from './secrets-vault'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type OAuthProvider = 'slack' | 'github' | 'google' | 'notion'

/** Per-flow security parameters passed into the provider's auth URL builder. */
interface AuthUrlOptions {
  /** Opaque CSRF token echoed back by the provider and verified on callback. */
  state: string
  /** PKCE S256 code challenge (only present for providers that support PKCE). */
  codeChallenge?: string
}

interface ProviderConfig {
  authUrl: string
  tokenUrl: string
  scopes?: string
  secretKey: string
  /** Whether to run PKCE (S256) for this provider. Off unless the provider
   *  is known to support it — sending an unexpected challenge/verifier can
   *  break token exchange on providers that don't. */
  usePKCE?: boolean
  buildAuthUrl: (clientId: string, redirectUri: string, opts: AuthUrlOptions) => string
  exchangeToken: (
    code: string,
    clientId: string,
    clientSecret: string,
    redirectUri: string,
    codeVerifier?: string,
  ) => Promise<string>
}

// ---------------------------------------------------------------------------
// CSRF / PKCE helpers
// ---------------------------------------------------------------------------

/** A cryptographically-random URL-safe token (base64url, no padding). */
function randomUrlToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url')
}

/** Derive a PKCE verifier + S256 challenge pair (RFC 7636). */
function derivePkce(): { verifier: string; challenge: string } {
  const verifier = randomUrlToken(32)
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url')
  return { verifier, challenge }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Find a free TCP port by binding to port 0 and releasing it. */
function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = http.createServer()
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      if (!address || typeof address === 'string') {
        server.close()
        reject(new Error('Could not determine free port'))
        return
      }
      const port = address.port
      server.close(() => resolve(port))
    })
    server.on('error', reject)
  })
}

/**
 * Wait for the OAuth callback and return the authorization code. The returned
 * `state` MUST match the one we sent, or the request is rejected as a possible
 * CSRF / code-injection attempt.
 */
function waitForCallback(port: number, expectedState: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`)

        if (url.pathname !== '/callback') {
          res.writeHead(404)
          res.end()
          return
        }

        const code = url.searchParams.get('code')
        const error = url.searchParams.get('error')
        const returnedState = url.searchParams.get('state')

        // CSRF check first: reject a callback whose state does not match the
        // one this flow generated, before doing anything with the code.
        if (returnedState !== expectedState) {
          res.writeHead(400, { 'Content-Type': 'text/html' })
          res.end(
            '<html><body style="font-family:sans-serif;padding:24px">' +
              '<h2>Authorization failed</h2>' +
              '<p>State mismatch, the response did not match this request.</p>' +
              '<p>You can close this window.</p>' +
              '</body></html>',
          )
          server.close()
          reject(new Error('OAuth state mismatch, possible CSRF, aborting'))
          return
        }

        if (error) {
          res.writeHead(200, { 'Content-Type': 'text/html' })
          res.end(
            '<html><body style="font-family:sans-serif;padding:24px">' +
              '<h2>Authorization failed</h2>' +
              `<p>Error: ${error}</p>` +
              '<p>You can close this window.</p>' +
              '</body></html>',
          )
          server.close()
          reject(new Error(`OAuth error: ${error}`))
          return
        }

        if (!code) {
          res.writeHead(400)
          res.end('Missing authorization code')
          server.close()
          reject(new Error('No authorization code in callback'))
          return
        }

        res.writeHead(200, { 'Content-Type': 'text/html' })
        res.end(
          '<html><body style="font-family:sans-serif;padding:24px">' +
            '<h2 style="color:#22c55e">Authorization successful!</h2>' +
            '<p>Token saved. You can close this window and return to FrostDeck.</p>' +
            '<script>setTimeout(()=>window.close(),2000)</script>' +
            '</body></html>',
        )

        server.close()
        resolve(code)
      } catch (err) {
        res.writeHead(500)
        res.end('Internal error')
        server.close()
        reject(err)
      }
    })

    server.listen(port, '127.0.0.1')
    server.on('error', reject)

    // Timeout after 5 minutes if user never completes auth
    setTimeout(() => {
      server.close()
      reject(new Error('OAuth flow timed out after 5 minutes'))
    }, 5 * 60 * 1000)
  })
}

// ---------------------------------------------------------------------------
// Provider Configurations
// ---------------------------------------------------------------------------

export function getProviderConfig(provider: OAuthProvider): ProviderConfig {
  switch (provider) {
    case 'slack':
      return {
        authUrl: 'https://slack.com/oauth/v2/authorize',
        tokenUrl: 'https://slack.com/api/oauth.v2.access',
        scopes: 'chat:write,channels:read,files:write',
        secretKey: 'oauth_slack_access_token',
        buildAuthUrl(clientId, redirectUri, opts) {
          const params = new URLSearchParams({
            client_id: clientId,
            redirect_uri: redirectUri,
            scope: this.scopes ?? '',
            state: opts.state,
          })
          return `${this.authUrl}?${params.toString()}`
        },
        async exchangeToken(code, clientId, clientSecret, redirectUri) {
          const body = new URLSearchParams({
            code,
            client_id: clientId,
            client_secret: clientSecret,
            redirect_uri: redirectUri,
          })
          const response = await fetch('https://slack.com/api/oauth.v2.access', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: body.toString(),
          })
          const json = (await response.json()) as Record<string, unknown>
          if (!json.ok) {
            throw new Error(`Slack token exchange failed: ${json.error ?? 'unknown error'}`)
          }
          const token = json.access_token as string | undefined
          if (!token) throw new Error('No access_token in Slack response')
          return token
        },
      }

    case 'github':
      return {
        authUrl: 'https://github.com/login/oauth/authorize',
        tokenUrl: 'https://github.com/login/oauth/access_token',
        scopes: 'repo,issues:write',
        secretKey: 'oauth_github_access_token',
        buildAuthUrl(clientId, redirectUri, opts) {
          const params = new URLSearchParams({
            client_id: clientId,
            redirect_uri: redirectUri,
            scope: this.scopes ?? '',
            state: opts.state,
          })
          return `${this.authUrl}?${params.toString()}`
        },
        async exchangeToken(code, clientId, clientSecret, redirectUri) {
          const body = new URLSearchParams({
            code,
            client_id: clientId,
            client_secret: clientSecret,
            redirect_uri: redirectUri,
          })
          const response = await fetch('https://github.com/login/oauth/access_token', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
              Accept: 'application/json',
            },
            body: body.toString(),
          })
          const json = (await response.json()) as Record<string, unknown>
          if (json.error) {
            throw new Error(`GitHub token exchange failed: ${json.error_description ?? json.error}`)
          }
          const token = json.access_token as string | undefined
          if (!token) throw new Error('No access_token in GitHub response')
          return token
        },
      }

    case 'google':
      return {
        authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
        tokenUrl: 'https://oauth2.googleapis.com/token',
        scopes: 'https://www.googleapis.com/auth/drive.file',
        secretKey: 'oauth_google_access_token',
        usePKCE: true,
        buildAuthUrl(clientId, redirectUri, opts) {
          const params = new URLSearchParams({
            client_id: clientId,
            redirect_uri: redirectUri,
            response_type: 'code',
            scope: this.scopes ?? '',
            access_type: 'offline',
            state: opts.state,
          })
          if (opts.codeChallenge) {
            params.set('code_challenge', opts.codeChallenge)
            params.set('code_challenge_method', 'S256')
          }
          return `${this.authUrl}?${params.toString()}`
        },
        async exchangeToken(code, clientId, clientSecret, redirectUri, codeVerifier) {
          const body = new URLSearchParams({
            code,
            client_id: clientId,
            client_secret: clientSecret,
            redirect_uri: redirectUri,
            grant_type: 'authorization_code',
          })
          if (codeVerifier) body.set('code_verifier', codeVerifier)
          const response = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: body.toString(),
          })
          const json = (await response.json()) as Record<string, unknown>
          if (json.error) {
            throw new Error(`Google token exchange failed: ${json.error_description ?? json.error}`)
          }
          const token = json.access_token as string | undefined
          if (!token) throw new Error('No access_token in Google response')
          return token
        },
      }

    case 'notion':
      return {
        authUrl: 'https://api.notion.com/v1/oauth/authorize',
        tokenUrl: 'https://api.notion.com/v1/oauth/token',
        secretKey: 'oauth_notion_access_token',
        buildAuthUrl(clientId, redirectUri, opts) {
          const params = new URLSearchParams({
            client_id: clientId,
            redirect_uri: redirectUri,
            response_type: 'code',
            owner: 'user',
            state: opts.state,
          })
          return `${this.authUrl}?${params.toString()}`
        },
        async exchangeToken(code, clientId, clientSecret, redirectUri) {
          const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64')
          const response = await fetch('https://api.notion.com/v1/oauth/token', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Basic ${credentials}`,
            },
            body: JSON.stringify({
              grant_type: 'authorization_code',
              code,
              redirect_uri: redirectUri,
            }),
          })
          const json = (await response.json()) as Record<string, unknown>
          if (json.error) {
            throw new Error(`Notion token exchange failed: ${json.error}`)
          }
          const token = json.access_token as string | undefined
          if (!token) throw new Error('No access_token in Notion response')
          return token
        },
      }

    default: {
      const exhaustive: never = provider
      throw new Error(`Unsupported OAuth provider: ${exhaustive}`)
    }
  }
}

// ---------------------------------------------------------------------------
// Main export
// ---------------------------------------------------------------------------

export async function startOAuthFlow(
  provider: OAuthProvider,
  clientId: string,
  clientSecret: string,
): Promise<{ success: boolean; error?: string }> {
  let authWindow: BrowserWindow | null = null

  try {
    const config = getProviderConfig(provider)
    const port = await getFreePort()
    const redirectUri = `http://127.0.0.1:${port}/callback`

    // Per-flow CSRF state, plus PKCE for providers that support it.
    const state = randomUrlToken(32)
    const pkce = config.usePKCE ? derivePkce() : null

    // Start the callback server BEFORE opening the window so the port is
    // already listening when the provider redirects the user back. The server
    // rejects any callback whose state does not match `state`.
    const codePromise = waitForCallback(port, state)

    const authUrl = config.buildAuthUrl(clientId, redirectUri, {
      state,
      codeChallenge: pkce?.challenge,
    })

    // Open a dedicated auth window
    authWindow = new BrowserWindow({
      width: 600,
      height: 700,
      title: `Connect to ${provider.charAt(0).toUpperCase() + provider.slice(1)}`,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    })

    authWindow.loadURL(authUrl)

    // If the user closes the window manually, reject the pending promise
    const windowClosedPromise = new Promise<never>((_resolve, reject) => {
      authWindow!.on('closed', () => {
        reject(new Error('Auth window was closed by the user'))
      })
    })

    // Race: either we get the code, the window closes, or we time out
    const code = await Promise.race([codePromise, windowClosedPromise])

    // Close the auth window now that we have the code
    if (authWindow && !authWindow.isDestroyed()) {
      authWindow.close()
      authWindow = null
    }

    // Exchange the authorization code for an access token
    const token = await config.exchangeToken(code, clientId, clientSecret, redirectUri, pkce?.verifier)

    // Persist the token in the secrets vault
    setSecret(config.secretKey, token)

    console.log(`[OAuthManager] Token stored for provider "${provider}" under key "${config.secretKey}"`)

    return { success: true }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error(`[OAuthManager] Flow failed for provider "${provider}":`, message)

    // Make sure the auth window is cleaned up on failure
    if (authWindow && !authWindow.isDestroyed()) {
      authWindow.close()
    }

    return { success: false, error: message }
  }
}
