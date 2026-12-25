import { describe, it, expect } from 'vitest'
import { parseLocationSync } from './location-parser'

describe('parseLocationSync', () => {
  it('parses a plain "lat, lon" pair with spaces', () => {
    expect(parseLocationSync('34.154688528226345, -118.21174230749506')).toEqual({
      lat: 34.154688528226345,
      lon: -118.21174230749506,
      source: 'coords',
    })
  })

  it('parses "lat,lon" with no space', () => {
    expect(parseLocationSync('34.15,-118.21')).toEqual({
      lat: 34.15, lon: -118.21, source: 'coords',
    })
  })

  it('rejects coordinate pairs with out-of-range lat/lon', () => {
    expect(parseLocationSync('200, 0')).toBeNull()
    expect(parseLocationSync('0, -500')).toBeNull()
  })

  it('parses geo: URIs', () => {
    const out = parseLocationSync('geo:37.7749,-122.4194')
    expect(out).toMatchObject({ lat: 37.7749, lon: -122.4194, source: 'geo-uri' })
  })

  it('parses Google Maps @lat,lon URL', () => {
    const url = 'https://www.google.com/maps/place/Hollywood+Sign/@34.1341,-118.3215,15z/data=!3m1!4b1'
    const out = parseLocationSync(url)
    expect(out?.source).toBe('google-maps')
    expect(out?.lat).toBeCloseTo(34.1341, 4)
    expect(out?.lon).toBeCloseTo(-118.3215, 4)
  })

  it('parses Google Maps ?q=lat,lon URL', () => {
    const out = parseLocationSync('https://www.google.com/maps?q=48.8566,2.3522')
    expect(out?.source).toBe('google-maps')
    expect(out?.lat).toBeCloseTo(48.8566, 4)
  })

  it('parses Google Maps !3d!4d data-blob URL', () => {
    const url = 'https://www.google.com/maps/place/Louvre/data=!3m1!4b1!4m5!3m4!1s0x0:0x0!8m2!3d48.8606!4d2.3376'
    const out = parseLocationSync(url)
    expect(out?.source).toBe('google-maps')
    expect(out?.lat).toBeCloseTo(48.8606, 3)
    expect(out?.lon).toBeCloseTo(2.3376, 3)
  })

  it('parses Apple Maps ?ll= URL', () => {
    const url = 'https://maps.apple.com/?ll=37.7749,-122.4194&q=San+Francisco'
    const out = parseLocationSync(url)
    expect(out?.source).toBe('apple-maps')
    expect(out?.lat).toBeCloseTo(37.7749, 4)
  })

  it('parses Apple Maps ?coordinate= URL', () => {
    const url = 'https://maps.apple.com/?coordinate=40.7128,-74.006'
    const out = parseLocationSync(url)
    expect(out?.source).toBe('apple-maps')
    expect(out?.lon).toBeCloseTo(-74.006, 3)
  })

  it('parses OpenStreetMap ?mlat=&mlon= URL', () => {
    const out = parseLocationSync('https://www.openstreetmap.org/?mlat=52.52&mlon=13.405')
    expect(out?.source).toBe('osm')
    expect(out?.lat).toBeCloseTo(52.52, 2)
  })

  it('parses OpenStreetMap #map=zoom/lat/lon hash', () => {
    const out = parseLocationSync('https://www.openstreetmap.org/#map=14/52.52/13.405')
    expect(out?.source).toBe('osm')
    expect(out?.lat).toBeCloseTo(52.52, 2)
    expect(out?.lon).toBeCloseTo(13.405, 3)
  })

  it('returns null for a plain city name (needs async geocode)', () => {
    expect(parseLocationSync('San Francisco')).toBeNull()
  })

  it('returns null for garbage input', () => {
    expect(parseLocationSync('')).toBeNull()
    expect(parseLocationSync('not a location')).toBeNull()
    expect(parseLocationSync('https://example.com')).toBeNull()
  })
})
