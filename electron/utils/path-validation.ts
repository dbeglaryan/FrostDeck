/**
 * Detect whether a URL targets a private/internal network address.
 * Blocks: file://, data://, localhost, loopback, RFC-1918, link-local,
 * IPv6 private (fc/fd, fe80, ::1), and 0.0.0.0.
 */
export function isPrivateUrl(urlString: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(urlString)
  } catch {
    return true // Unparseable → block
  }

  // Block non-http(s) schemes
  const proto = parsed.protocol.toLowerCase()
  if (proto === 'file:' || proto === 'data:') return true

  const hostname = parsed.hostname.toLowerCase()

  // Direct hostname checks
  if (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    hostname === '0.0.0.0' ||
    hostname === '[::]' ||
    hostname === '[::1]'
  ) {
    return true
  }

  // Suffix checks
  if (
    hostname.endsWith('.local') ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.internal')
  ) {
    return true
  }

  // IPv4 range checks
  const parts = hostname.split('.').map(Number)
  if (parts.length === 4 && parts.every((p) => !isNaN(p) && p >= 0 && p <= 255)) {
    if (parts[0] === 10) return true                                      // 10.0.0.0/8
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true // 172.16.0.0/12
    if (parts[0] === 192 && parts[1] === 168) return true                 // 192.168.0.0/16
    if (parts[0] === 127) return true                                     // 127.0.0.0/8
    if (parts[0] === 0) return true                                       // 0.0.0.0/8
    if (parts[0] === 169 && parts[1] === 254) return true                 // link-local
    if (parts[0] >= 224) return true                                      // multicast + reserved
  }

  // IPv6 checks (bracket-stripped)
  const bare = hostname.replace(/^\[|\]$/g, '')
  if (
    bare.startsWith('fe80:') ||
    bare.startsWith('fc') ||
    bare.startsWith('fd') ||
    bare === '::1' ||
    bare === '::'
  ) {
    return true
  }

  return false
}
