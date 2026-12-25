import { describe, it, expect } from 'vitest'
import { parseCurl } from './curl-parser'

describe('parseCurl', () => {
  it('parses a plain GET URL', () => {
    expect(parseCurl('curl https://api.example.com/health')).toMatchObject({
      method: 'GET',
      url: 'https://api.example.com/health',
      headers: {},
      body: '',
    })
  })

  it('handles -X POST with -H headers and -d JSON body', () => {
    const cmd = `curl -X POST https://api.example.com/users \\
      -H 'Content-Type: application/json' \\
      -H 'X-API-Key: abc' \\
      -d '{"name":"Dan"}'`
    const out = parseCurl(cmd)
    expect(out).toMatchObject({
      method: 'POST',
      url: 'https://api.example.com/users',
      body: '{"name":"Dan"}',
    })
    expect(out.headers['Content-Type']).toBe('application/json')
    expect(out.headers['X-API-Key']).toBe('abc')
  })

  it('auto-upgrades to POST when -d is present without -X', () => {
    const out = parseCurl(`curl https://api.example.com/u -d 'x=1'`)
    expect(out.method).toBe('POST')
    expect(out.body).toBe('x=1')
  })

  it('joins multiple -d flags with &', () => {
    const out = parseCurl(`curl https://api.example.com/u -d a=1 -d b=2`)
    expect(out.method).toBe('POST')
    expect(out.body).toBe('a=1&b=2')
  })

  it('extracts query parameters from the URL into queryParams', () => {
    const out = parseCurl(`curl 'https://api.example.com/search?q=cat&page=2'`)
    expect(out.url).toBe('https://api.example.com/search')
    expect(out.queryParams).toMatchObject({ q: 'cat', page: '2' })
  })

  it('converts -u user:pass into Basic auth header', () => {
    const out = parseCurl(`curl -u 'alice:s3cret' https://api.example.com/me`)
    expect(out.headers['Authorization']).toMatch(/^Basic /)
  })

  it('ignores --compressed / -k / -L Chrome noise', () => {
    const cmd = `curl --compressed -L -k 'https://x.com' -H 'Accept: */*'`
    const out = parseCurl(cmd)
    expect(out.url).toBe('https://x.com/')
    expect(out.headers['Accept']).toBe('*/*')
  })

  it('accepts Chrome-style double-quoted cURL', () => {
    const cmd = `curl "https://api.example.com/v1/thing" \\
      -H "accept: application/json" \\
      -H "authorization: Bearer ABC"`
    const out = parseCurl(cmd)
    expect(out.url).toBe('https://api.example.com/v1/thing')
    expect(out.headers['accept']).toBe('application/json')
    expect(out.headers['authorization']).toBe('Bearer ABC')
  })

  it('tolerates input without the leading "curl" word', () => {
    const out = parseCurl(`https://api.example.com/hi`)
    expect(out.url).toBe('https://api.example.com/hi')
  })

  it('accepts --request as alias for -X', () => {
    const out = parseCurl(`curl --request DELETE https://api.example.com/u/1`)
    expect(out.method).toBe('DELETE')
  })
})
