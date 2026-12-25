import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  executeWeatherCurrent,
  executeCurrencyExchange,
  executeWikipediaSearch,
  executeGeolocationByIp,
  executePublicHolidays,
  executeTimezoneLookup,
  executeDnsQuery,
  executeQrCodeGenerate,
  executeRssFeedParse,
  executeDictionaryLookup,
  executeHttpStatusCheck,
} from './public-api-executor'

function mockFetchOnce(body: unknown, init: ResponseInit = { status: 200 }) {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(typeof body === 'string' ? body : JSON.stringify(body), {
      ...init,
      headers: {
        'content-type': typeof body === 'string' ? 'text/plain' : 'application/json',
        ...(init.headers ?? {}),
      },
    }),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => { vi.unstubAllGlobals() })

describe('public-api-executor', () => {
  it('weather-current normalizes open-meteo response', async () => {
    mockFetchOnce({
      current: {
        time: '2026-04-18T12:00',
        temperature_2m: 18.5,
        relative_humidity_2m: 72,
        weather_code: 2,
        wind_speed_10m: 8.1,
        wind_direction_10m: 220,
        precipitation: 0,
        cloud_cover: 40,
      },
      daily: { sunrise: ['2026-04-18T06:30'], sunset: ['2026-04-18T19:45'] },
      timezone: 'America/Los_Angeles',
    })
    const res = await executeWeatherCurrent({ latitude: 37.77, longitude: -122.42 })
    expect(res.output).toMatchObject({
      temperature: 18.5,
      condition: 'Partly cloudy',
      humidity: 72,
      sunrise: '2026-04-18T06:30',
      sunset: '2026-04-18T19:45',
    })
  })

  it('weather-current rejects non-numeric coordinates', async () => {
    await expect(
      executeWeatherCurrent({ latitude: 'abc', longitude: 0 }),
    ).rejects.toThrow(/location.*or numeric/)
  })

  it('weather-current resolves a pasted "lat, lon" string', async () => {
    mockFetchOnce({
      current: {
        time: '2026-04-18T12:00',
        temperature_2m: 20, relative_humidity_2m: 50, weather_code: 1,
        wind_speed_10m: 5, wind_direction_10m: 180, precipitation: 0, cloud_cover: 20,
      },
      timezone: 'UTC',
    })
    const res = await executeWeatherCurrent({ location: '34.154688, -118.211742' })
    const out = res.output as { resolvedLatitude: number; resolvedLongitude: number; resolvedSource: string }
    expect(out.resolvedLatitude).toBeCloseTo(34.154688, 5)
    expect(out.resolvedLongitude).toBeCloseTo(-118.211742, 5)
    expect(out.resolvedSource).toBe('coords')
  })

  it('weather-current extracts coordinates from a Google Maps URL', async () => {
    mockFetchOnce({
      current: {
        time: '2026-04-18T12:00',
        temperature_2m: 15, relative_humidity_2m: 60, weather_code: 0,
        wind_speed_10m: 3, wind_direction_10m: 90, precipitation: 0, cloud_cover: 10,
      },
      timezone: 'Europe/Paris',
    })
    const res = await executeWeatherCurrent({
      location: 'https://www.google.com/maps/place/Eiffel+Tower/@48.8584,2.2945,17z',
    })
    const out = res.output as { resolvedLatitude: number; resolvedSource: string }
    expect(out.resolvedLatitude).toBeCloseTo(48.8584, 3)
    expect(out.resolvedSource).toBe('google-maps')
  })

  it('weather-current falls back to async geocoding for a place name', async () => {
    // First call: geocode → returns Paris coordinates
    // Second call: the forecast endpoint
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({
          results: [{
            latitude: 48.8566, longitude: 2.3522, name: 'Paris',
            country: 'France', admin1: 'Île-de-France',
          }],
        }), { status: 200, headers: { 'content-type': 'application/json' } }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({
          current: {
            time: '2026-04-18T12:00',
            temperature_2m: 18, relative_humidity_2m: 55, weather_code: 2,
            wind_speed_10m: 4, wind_direction_10m: 270, precipitation: 0, cloud_cover: 30,
          },
          timezone: 'Europe/Paris',
        }), { status: 200, headers: { 'content-type': 'application/json' } }),
      )
    vi.stubGlobal('fetch', fetchMock)

    const res = await executeWeatherCurrent({ location: 'Paris, France' })
    const out = res.output as { resolvedLatitude: number; resolvedLocation: string; resolvedSource: string }
    expect(out.resolvedSource).toBe('geocode')
    expect(out.resolvedLocation).toMatch(/Paris/)
    expect(out.resolvedLatitude).toBeCloseTo(48.8566, 3)
    // Confirm both endpoints were called in order.
    expect(fetchMock.mock.calls[0][0]).toContain('geocoding-api.open-meteo.com')
    expect(fetchMock.mock.calls[1][0]).toContain('api.open-meteo.com/v1/forecast')
  })

  it('weather-current throws a helpful error when a location cannot be resolved', async () => {
    mockFetchOnce({ results: [] })
    await expect(
      executeWeatherCurrent({ location: 'ThisIsNotARealPlace123' }),
    ).rejects.toThrow(/could not resolve/)
  })

  it('currency-exchange multiplies rates by amount when provided', async () => {
    mockFetchOnce({
      base: 'USD',
      date: '2026-04-18',
      rates: { EUR: 0.92, GBP: 0.79 },
    })
    const res = await executeCurrencyExchange({ base: 'USD', symbols: 'EUR,GBP', amount: 100 })
    expect(res.output).toMatchObject({
      base: 'USD',
      rates: { EUR: 0.92, GBP: 0.79 },
      converted: { EUR: 92, GBP: 79 },
      amount: 100,
    })
  })

  it('currency-exchange rejects non-ISO base codes', async () => {
    await expect(
      executeCurrencyExchange({ base: 'dollars' }),
    ).rejects.toThrow(/3-letter/)
  })

  it('wikipedia-search extracts summary + URL', async () => {
    mockFetchOnce({
      type: 'standard',
      title: 'Serendipity',
      extract: 'An unplanned fortunate discovery.',
      content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Serendipity' } },
      thumbnail: { source: 'https://upload.wikimedia.org/thumb.jpg' },
    })
    const res = await executeWikipediaSearch({ query: 'Serendipity' })
    expect(res.output).toMatchObject({
      title: 'Serendipity',
      extract: 'An unplanned fortunate discovery.',
      url: 'https://en.wikipedia.org/wiki/Serendipity',
      disambiguation: false,
    })
  })

  it('wikipedia-search flags disambiguation responses', async () => {
    mockFetchOnce({
      type: 'disambiguation',
      title: 'Python',
      extract: 'Python may refer to…',
      content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Python' } },
    })
    const res = await executeWikipediaSearch({ query: 'Python' })
    expect((res.output as { disambiguation: boolean }).disambiguation).toBe(true)
  })

  it('geolocation-by-ip maps ipapi fields', async () => {
    mockFetchOnce({
      ip: '8.8.8.8',
      city: 'Mountain View',
      region: 'California',
      country: 'US',
      country_name: 'United States',
      latitude: 37.4056,
      longitude: -122.0775,
      timezone: 'America/Los_Angeles',
      org: 'Google LLC',
      asn: 'AS15169',
    })
    const res = await executeGeolocationByIp({ ip: '8.8.8.8' })
    expect(res.output).toMatchObject({
      ip: '8.8.8.8',
      city: 'Mountain View',
      country: 'United States',
      countryCode: 'US',
      timezone: 'America/Los_Angeles',
      isp: 'Google LLC',
    })
  })

  it('public-holidays returns count + array', async () => {
    mockFetchOnce([
      { date: '2026-01-01', localName: "New Year's Day", name: "New Year's Day", countryCode: 'US', fixed: true, global: true, types: ['Public'] },
      { date: '2026-07-04', localName: 'Independence Day', name: 'Independence Day', countryCode: 'US', fixed: true, global: true, types: ['Public'] },
    ])
    const res = await executePublicHolidays({ year: 2026, countryCode: 'US' })
    expect(res.output).toMatchObject({ year: 2026, countryCode: 'US', count: 2 })
  })

  it('public-holidays rejects invalid year range', async () => {
    await expect(executePublicHolidays({ year: 42, countryCode: 'US' })).rejects.toThrow()
  })

  it('public-holidays computes nextHoliday and isHolidayToday', async () => {
    const today = new Date().toISOString().slice(0, 10)
    const year = Number(today.slice(0, 4))
    mockFetchOnce([
      { date: `${year}-01-01`, localName: "New Year's Day", name: "New Year's Day", countryCode: 'US', fixed: true, global: true, types: ['Public'] },
      { date: today, localName: 'Today Holiday', name: 'Today Holiday', countryCode: 'US', fixed: true, global: true, types: ['Public'] },
      { date: `${year}-12-31`, localName: 'Year End', name: 'Year End', countryCode: 'US', fixed: true, global: true, types: ['Public'] },
    ])
    const res = await executePublicHolidays({ year, countryCode: 'US' })
    const out = res.output as { isHolidayToday: boolean; nextHoliday: { date: string } | null }
    expect(out.isHolidayToday).toBe(true)
    // nextHoliday is first with date >= today — today's entry wins
    expect(out.nextHoliday?.date).toBe(today)
  })

  it('public-holidays nextHoliday is null when all holidays are in the past', async () => {
    mockFetchOnce([
      { date: '1900-01-01', localName: 'Old Day', name: 'Old Day', countryCode: 'US', fixed: true, global: true, types: ['Public'] },
    ])
    const res = await executePublicHolidays({ year: 1900, countryCode: 'US' })
    const out = res.output as { isHolidayToday: boolean; nextHoliday: unknown }
    expect(out.isHolidayToday).toBe(false)
    expect(out.nextHoliday).toBeNull()
  })

  it('timezone-lookup normalizes worldtimeapi fields', async () => {
    mockFetchOnce({
      abbreviation: 'PDT',
      datetime: '2026-04-18T12:00:00.000-07:00',
      day_of_week: 6,
      day_of_year: 108,
      dst: true,
      timezone: 'America/Los_Angeles',
      utc_offset: '-07:00',
      unixtime: 1776444000,
    })
    const res = await executeTimezoneLookup({ timezone: 'America/Los_Angeles' })
    expect(res.output).toMatchObject({
      timezone: 'America/Los_Angeles',
      abbreviation: 'PDT',
      utcOffset: '-07:00',
      isDst: true,
    })
  })

  it('dns-query returns answers array and status', async () => {
    mockFetchOnce({
      Status: 0,
      Answer: [
        { name: 'example.com', type: 1, TTL: 3600, data: '93.184.216.34' },
      ],
    })
    const res = await executeDnsQuery({ domain: 'example.com', type: 'A' })
    expect(res.output).toMatchObject({
      domain: 'example.com',
      type: 'A',
      status: 0,
      count: 1,
    })
  })

  it('qr-code-generate returns an imageUrl without saving', async () => {
    const res = await executeQrCodeGenerate({ data: 'https://example.com', size: 128 })
    expect((res.output as { imageUrl: string }).imageUrl).toMatch(/api\.qrserver\.com\/v1\/create-qr-code/)
    expect((res.output as { imageUrl: string }).imageUrl).toContain('size=128x128')
  })

  it('rss-feed-parse extracts items from RSS 2.0', async () => {
    const rss = `<?xml version="1.0"?><rss version="2.0"><channel>
      <title>Sample Feed</title>
      <link>https://example.com</link>
      <description>Sample</description>
      <item>
        <title>Post 1</title>
        <link>https://example.com/1</link>
        <pubDate>Mon, 18 Apr 2026 09:00:00 GMT</pubDate>
        <description>First</description>
      </item>
      <item>
        <title>Post 2</title>
        <link>https://example.com/2</link>
        <description>Second</description>
      </item>
    </channel></rss>`
    mockFetchOnce(rss, { headers: { 'content-type': 'application/rss+xml' } })
    const res = await executeRssFeedParse({ url: 'https://example.com/feed.xml', limit: 10 })
    expect((res.output as { count: number }).count).toBe(2)
    expect((res.output as { items: Array<{ title: string }> }).items[0].title).toBe('Post 1')
  })

  it('rss-feed-parse extracts items from Atom 1.0', async () => {
    const atom = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom">
      <title>Atom Feed</title>
      <link href="https://example.com"/>
      <entry>
        <title>Entry 1</title>
        <link href="https://example.com/a"/>
        <published>2026-04-18T09:00:00Z</published>
        <summary>Hello</summary>
      </entry>
    </feed>`
    mockFetchOnce(atom, { headers: { 'content-type': 'application/atom+xml' } })
    const res = await executeRssFeedParse({ url: 'https://example.com/atom.xml' })
    expect((res.output as { count: number }).count).toBe(1)
    expect((res.output as { items: Array<{ link: string }> }).items[0].link).toBe('https://example.com/a')
  })

  it('dictionary-lookup flattens meanings into a flat definitions array', async () => {
    mockFetchOnce([
      {
        word: 'serendipity',
        phonetic: '/ˌsɛr.ənˈdɪp.ɪ.ti/',
        phonetics: [{ text: '/ˌsɛr.ənˈdɪp.ɪ.ti/', audio: 'https://.../serendipity.mp3' }],
        meanings: [
          { partOfSpeech: 'noun', definitions: [
            { definition: 'A fortunate discovery.', example: 'Their meeting was pure serendipity.' },
            { definition: 'Chance.' },
          ] },
        ],
      },
    ])
    const res = await executeDictionaryLookup({ word: 'serendipity' })
    expect(res.output).toMatchObject({ word: 'serendipity' })
    expect((res.output as { definitions: Array<unknown> }).definitions.length).toBe(2)
    expect((res.output as { pronunciationUrl: string }).pronunciationUrl).toMatch(/\.mp3$/)
  })

  it('http-status-check reports response time + headers', async () => {
    mockFetchOnce('', { status: 200, statusText: 'OK', headers: { 'x-test': 'yes' } })
    const res = await executeHttpStatusCheck({ url: 'https://example.com' })
    expect(res.output).toMatchObject({ url: 'https://example.com', status: 200, ok: true })
    expect((res.output as { headers: Record<string, string> }).headers['x-test']).toBe('yes')
  })

  it('http-status-check ok respects expectedStatus', async () => {
    mockFetchOnce('', { status: 301, statusText: 'Moved', headers: { location: '/new' } })
    const res = await executeHttpStatusCheck({ url: 'https://example.com', expectedStatus: 301 })
    expect(res.output).toMatchObject({ status: 301, ok: true, redirectedTo: '/new' })
  })
})

// ---------------------------------------------------------------------------
// additional free-API / local nodes
// ---------------------------------------------------------------------------

import {
  executeWeatherForecast,
  executeWeatherHourly,
  executeThesaurusLookup,
  executeTranslate,
  executeUrlShorten,
  executeLoremIpsum,
  executeFakeDataGenerator,
} from './public-api-executor'

describe('public-api-executor', () => {
  it('weather-forecast normalizes a 7-day daily response', async () => {
    mockFetchOnce({
      daily: {
        time: ['2026-04-19', '2026-04-20', '2026-04-21'],
        weather_code: [2, 1, 63],
        temperature_2m_max: [20, 22, 18],
        temperature_2m_min: [10, 12, 9],
        precipitation_sum: [0, 0, 5.4],
        wind_speed_10m_max: [10, 15, 20],
        sunrise: ['2026-04-19T06:30', '2026-04-20T06:29', '2026-04-21T06:28'],
        sunset: ['2026-04-19T19:45', '2026-04-20T19:46', '2026-04-21T19:47'],
      },
      timezone: 'UTC',
    })
    const res = await executeWeatherForecast({ latitude: 0, longitude: 0, days: 3 })
    expect((res.output as { days: number }).days).toBe(3)
    expect((res.output as { forecast: unknown[] }).forecast[0]).toMatchObject({
      date: '2026-04-19',
      conditionText: 'Partly cloudy',
      tempMax: 20,
    })
  })

  it('weather-hourly maps hourly arrays to entries', async () => {
    mockFetchOnce({
      hourly: {
        time: ['2026-04-19T12:00', '2026-04-19T13:00'],
        temperature_2m: [18, 19],
        weather_code: [0, 1],
        precipitation: [0, 0],
        wind_speed_10m: [5, 6],
        relative_humidity_2m: [60, 55],
      },
      timezone: 'UTC',
    })
    const res = await executeWeatherHourly({ latitude: 0, longitude: 0, hours: 2 })
    expect((res.output as { hours: number }).hours).toBe(2)
    expect((res.output as { hourly: Array<{ conditionText: string }> }).hourly[0].conditionText).toBe('Clear')
  })

  it('thesaurus-lookup maps datamuse response', async () => {
    mockFetchOnce([
      { word: 'joyful', score: 100 },
      { word: 'cheerful', score: 85 },
      { word: 'glad', score: 70 },
    ])
    const res = await executeThesaurusLookup({ word: 'happy', type: 'synonyms', max: 3 })
    expect(res.output).toMatchObject({ count: 3, query: 'happy', type: 'synonyms' })
    expect((res.output as { words: Array<{ word: string }> }).words[0].word).toBe('joyful')
  })

  it('thesaurus-lookup rejects empty word', async () => {
    await expect(executeThesaurusLookup({ word: '' })).rejects.toThrow(/required/)
  })

  it('translate forwards source/target and maps the response', async () => {
    mockFetchOnce({
      translatedText: 'Hola, mundo!',
      detectedLanguage: { language: 'en', confidence: 0.98 },
    })
    const res = await executeTranslate({ text: 'Hello, world!', source: 'auto', target: 'es' })
    expect(res.output).toMatchObject({
      translatedText: 'Hola, mundo!',
      target: 'es',
      confidence: 0.98,
    })
  })

  it('url-shorten returns a shortened URL', async () => {
    mockFetchOnce({ shorturl: 'https://is.gd/abcd' })
    const res = await executeUrlShorten({ url: 'https://very.long.example.com/path' })
    expect(res.output).toMatchObject({
      shortUrl: 'https://is.gd/abcd',
      originalUrl: 'https://very.long.example.com/path',
    })
  })

  it('lorem-ipsum generates N sentences locally without fetch', async () => {
    // No mockFetchOnce — must not touch network
    const res = await executeLoremIpsum({ count: 3, unit: 'sentences' })
    const out = res.output as { text: string; count: number; unit: string }
    expect(out.count).toBe(3)
    expect(out.unit).toBe('sentences')
    expect(out.text.split('. ').length).toBeGreaterThanOrEqual(3)
  })

  it('lorem-ipsum generates words', async () => {
    const res = await executeLoremIpsum({ count: 10, unit: 'words' })
    const out = res.output as { text: string; count: number }
    expect(out.count).toBe(10)
    expect(out.text.trim().split(/\s+/).length).toBe(10)
  })

  it('fake-data-generator produces N names deterministically with a seed', async () => {
    const a = await executeFakeDataGenerator({ fieldType: 'name', count: 3, seed: 'my-seed' })
    const b = await executeFakeDataGenerator({ fieldType: 'name', count: 3, seed: 'my-seed' })
    expect((a.output as { values: string[] }).values).toEqual((b.output as { values: string[] }).values)
    expect((a.output as { count: number }).count).toBe(3)
  })

  it('fake-data-generator supports email / uuid / sentence types', async () => {
    const email = await executeFakeDataGenerator({ fieldType: 'email', count: 1 })
    const uuid = await executeFakeDataGenerator({ fieldType: 'uuid', count: 1 })
    const sentence = await executeFakeDataGenerator({ fieldType: 'sentence', count: 1 })
    expect((email.output as { values: string[] }).values[0]).toMatch(/@/)
    expect((uuid.output as { values: string[] }).values[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect((sentence.output as { values: string[] }).values[0]).toMatch(/\.$/)
  })

  it('fake-data-generator rejects unknown fieldType', async () => {
    const res = await executeFakeDataGenerator({ fieldType: 'nonsense', count: 1 })
    expect((res.output as { error: boolean }).error).toBe(true)
  })
})
