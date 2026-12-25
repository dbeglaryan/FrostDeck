# Security Policy

## Supported versions

| Version | Supported |
|---------|-----------|
| Latest | Yes |
| Older | No |

## Reporting a vulnerability

**Please do not open a public GitHub issue for security vulnerabilities.**

Report it privately with **GitHub private vulnerability reporting**: use the "Security" tab on this repo → "Report a vulnerability".

Include:
- A clear description of the vulnerability.
- Steps to reproduce (proof-of-concept code if available).
- The potential impact you believe it has.

This is a small project. You get an answer as soon as possible, but there is no fixed time.
We name you in the release notes unless you prefer not to be named.

## Scope

**In scope:**
- IPC validation bypass (renderer sending malformed data to main process)
- Remote code execution via workflow nodes
- Secret / API key exfiltration via log files or IPC
- CSP bypass enabling arbitrary script execution
- Unsafe `shell.openExternal` / `shell.openPath` calls on attacker-controlled input

**Out of scope:**
- Denial-of-service against the local FrostDeck process
- Issues requiring physical access to the machine
- Social engineering
- Bugs in third-party Electron itself (report to the Electron project)

## How FrostDeck handles your data

- No telemetry and no analytics leave the computer. The program asks GitHub for updates.
- Secrets on the Secrets page are encrypted with Windows (DPAPI, through Electron `safeStorage`). They are
  decrypted in the main process when a step needs them, and shown on the Secrets page when you ask for it.
- **What you type straight into a step is stored as plain text** in the database, and it goes into the file when you
  export the workflow. Use `{{secrets.NAME}}` for passwords and keys.
- **Export on the Secrets page writes a file that is not encrypted.**
- Any workflow can read any secret. Look at a workflow from somebody else before you run it: a workflow can run
  programs and scripts with your rights.
- The windows run with `contextIsolation` on and `nodeIntegration` off, with a strict Content-Security-Policy, and the
  main process checks who is calling.
- The webhook server is off until you start it. It listens on this computer only. It refuses to listen on the network
  without a token. Without a token it also refuses web pages, which could otherwise reach it through your browser.
  Requests are limited in size and number.
- The installer is not signed yet, so Windows warns about it. Updates are checked by their SHA-512 hash.
