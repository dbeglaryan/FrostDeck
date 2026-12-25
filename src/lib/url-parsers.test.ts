import { describe, it, expect } from 'vitest'
import {
  parseGithubUrl,
  parseNotionUrl,
  parseS3Url,
  parseGDriveUrl,
  parseDiscordWebhook,
  parseWikipediaUrl,
  stripToDomain,
} from './url-parsers'

describe('parseGithubUrl', () => {
  it('parses a plain repo URL', () => {
    expect(parseGithubUrl('https://github.com/acme/widgets')).toEqual({
      owner: 'acme',
      repo: 'widgets',
    })
  })

  it('parses an issue URL', () => {
    expect(parseGithubUrl('https://github.com/acme/widgets/issues/42')).toEqual({
      owner: 'acme',
      repo: 'widgets',
      issueNumber: 42,
    })
  })

  it('parses a pull request URL', () => {
    expect(parseGithubUrl('https://github.com/acme/widgets/pull/99')).toEqual({
      owner: 'acme',
      repo: 'widgets',
      prNumber: 99,
    })
  })

  it('strips trailing .git on HTTPS', () => {
    expect(parseGithubUrl('https://github.com/acme/widgets.git')).toEqual({
      owner: 'acme',
      repo: 'widgets',
    })
  })

  it('accepts SSH URLs', () => {
    expect(parseGithubUrl('git@github.com:acme/widgets.git')).toEqual({
      owner: 'acme',
      repo: 'widgets',
    })
  })

  it('passes through owner/repo', () => {
    expect(parseGithubUrl('acme/widgets')).toEqual({ owner: 'acme', repo: 'widgets' })
  })

  it('returns null for empty input', () => {
    expect(parseGithubUrl('')).toBeNull()
    expect(parseGithubUrl('   ')).toBeNull()
  })

  it('returns null for non-github URLs', () => {
    expect(parseGithubUrl('https://gitlab.com/acme/widgets')).toBeNull()
  })

  it('handles trailing slash and www.', () => {
    expect(parseGithubUrl('https://www.github.com/acme/widgets/')).toEqual({
      owner: 'acme',
      repo: 'widgets',
    })
  })
})

describe('parseNotionUrl', () => {
  const uuid = '0123456789abcdef0123456789abcdef'

  it('parses a page URL with title prefix', () => {
    const url = `https://notion.so/My-Page-${uuid}`
    expect(parseNotionUrl(url)).toEqual({ pageId: uuid })
  })

  it('parses a www.notion.so workspace page', () => {
    const url = `https://www.notion.so/myworkspace/${uuid}`
    expect(parseNotionUrl(url)).toEqual({ pageId: uuid })
  })

  it('detects a database URL via ?v=', () => {
    const url = `https://www.notion.so/myworkspace/${uuid}?v=deadbeefdeadbeefdeadbeefdeadbeef`
    expect(parseNotionUrl(url)).toEqual({ databaseId: uuid })
  })

  it('passes through a bare 32-hex id', () => {
    expect(parseNotionUrl(uuid)).toEqual({ pageId: uuid })
  })

  it('returns null for non-notion URLs', () => {
    expect(parseNotionUrl('https://google.com')).toBeNull()
  })

  it('returns null for empty input', () => {
    expect(parseNotionUrl('')).toBeNull()
  })
})

describe('parseS3Url', () => {
  it('parses s3:// scheme', () => {
    expect(parseS3Url('s3://my-bucket/path/to/file.txt')).toEqual({
      bucket: 'my-bucket',
      key: 'path/to/file.txt',
    })
  })

  it('parses virtual-hosted style with no region', () => {
    expect(parseS3Url('https://my-bucket.s3.amazonaws.com/path/to/file.txt')).toEqual({
      bucket: 'my-bucket',
      key: 'path/to/file.txt',
    })
  })

  it('parses virtual-hosted style with region', () => {
    expect(parseS3Url('https://my-bucket.s3.us-east-1.amazonaws.com/path/file')).toEqual({
      bucket: 'my-bucket',
      key: 'path/file',
      region: 'us-east-1',
    })
  })

  it('parses path-style URL', () => {
    expect(parseS3Url('https://s3.amazonaws.com/my-bucket/path/file')).toEqual({
      bucket: 'my-bucket',
      key: 'path/file',
    })
  })

  it('parses path-style URL with region', () => {
    expect(parseS3Url('https://s3.us-west-2.amazonaws.com/my-bucket/key')).toEqual({
      bucket: 'my-bucket',
      key: 'key',
      region: 'us-west-2',
    })
  })

  it('passes through bucket/key', () => {
    expect(parseS3Url('my-bucket/folder/file.json')).toEqual({
      bucket: 'my-bucket',
      key: 'folder/file.json',
    })
  })

  it('returns null for unrelated URLs', () => {
    expect(parseS3Url('https://example.com/foo')).toBeNull()
  })

  it('returns null for empty input', () => {
    expect(parseS3Url('')).toBeNull()
  })
})

describe('parseGDriveUrl', () => {
  it('parses a file URL', () => {
    expect(parseGDriveUrl('https://drive.google.com/file/d/1AbC_defGhIJKlmNoPQrstuVWxyZ/view')).toEqual({
      fileId: '1AbC_defGhIJKlmNoPQrstuVWxyZ',
    })
  })

  it('parses a folder URL', () => {
    expect(parseGDriveUrl('https://drive.google.com/drive/folders/1XYZ_abcDef123')).toEqual({
      folderId: '1XYZ_abcDef123',
    })
  })

  it('parses a Google Docs URL', () => {
    expect(parseGDriveUrl('https://docs.google.com/document/d/1AAA_bbb-CCC_ddd/edit')).toEqual({
      fileId: '1AAA_bbb-CCC_ddd',
    })
  })

  it('parses a Google Sheets URL', () => {
    expect(parseGDriveUrl('https://docs.google.com/spreadsheets/d/abcDEF_1234567890xyzXYZ/edit#gid=0')).toEqual({
      fileId: 'abcDEF_1234567890xyzXYZ',
    })
  })

  it('passes through a bare Google-style id', () => {
    expect(parseGDriveUrl('1AbC_defGhIJKlmNoPQrstuVWxyZ')).toEqual({
      fileId: '1AbC_defGhIJKlmNoPQrstuVWxyZ',
    })
  })

  it('returns null for unrelated URLs', () => {
    expect(parseGDriveUrl('https://google.com/search')).toBeNull()
  })

  it('returns null for empty input', () => {
    expect(parseGDriveUrl('')).toBeNull()
  })
})

describe('parseDiscordWebhook', () => {
  it('parses a standard webhook URL', () => {
    expect(
      parseDiscordWebhook('https://discord.com/api/webhooks/123456789/AbCdEf-GhIj_KlMnOpQrStUv'),
    ).toEqual({ id: '123456789', token: 'AbCdEf-GhIj_KlMnOpQrStUv' })
  })

  it('accepts the discordapp.com alias', () => {
    expect(
      parseDiscordWebhook('https://discordapp.com/api/webhooks/99/token-abc'),
    ).toEqual({ id: '99', token: 'token-abc' })
  })

  it('returns null for a malformed URL', () => {
    expect(parseDiscordWebhook('https://discord.com/api/webhooks/not-a-number/x')).toBeNull()
  })

  it('returns null for empty input', () => {
    expect(parseDiscordWebhook('')).toBeNull()
  })
})

describe('parseWikipediaUrl', () => {
  it('parses a simple article URL', () => {
    expect(parseWikipediaUrl('https://en.wikipedia.org/wiki/Foo_Bar')).toEqual({
      language: 'en',
      title: 'Foo Bar',
    })
  })

  it('handles language subdomains', () => {
    expect(parseWikipediaUrl('https://fr.wikipedia.org/wiki/Paris')).toEqual({
      language: 'fr',
      title: 'Paris',
    })
  })

  it('decodes percent-encoded titles', () => {
    expect(parseWikipediaUrl('https://en.wikipedia.org/wiki/Caf%C3%A9')).toEqual({
      language: 'en',
      title: 'Café',
    })
  })

  it('accepts lang:title pass-through', () => {
    expect(parseWikipediaUrl('en:Foo Bar')).toEqual({ language: 'en', title: 'Foo Bar' })
  })

  it('returns null for unrelated URLs', () => {
    expect(parseWikipediaUrl('https://example.com/wiki/Foo')).toBeNull()
  })

  it('returns null for empty input', () => {
    expect(parseWikipediaUrl('')).toBeNull()
  })
})

describe('stripToDomain', () => {
  it('strips scheme and path', () => {
    expect(stripToDomain('https://example.com:443/path?q=1#hash')).toBe('example.com')
  })

  it('accepts a bare domain', () => {
    expect(stripToDomain('example.com')).toBe('example.com')
  })

  it('lowercases the hostname', () => {
    expect(stripToDomain('https://EXAMPLE.COM/foo')).toBe('example.com')
  })

  it('returns null for empty input', () => {
    expect(stripToDomain('')).toBeNull()
    expect(stripToDomain('   ')).toBeNull()
  })

  it('returns null for garbage input', () => {
    expect(stripToDomain('not a url at all')).toBeNull()
  })
})
