import { describe, it, expect } from 'vitest'
import { hexToHslComponents, hslToHex } from './color-utils'

describe('hexToHslComponents', () => {
  it('converts 6-char hex (Tailwind blue-500)', () => {
    // #3b82f6 → H ≈ 217, S ≈ 91%, L ≈ 60%
    const out = hexToHslComponents('#3b82f6')
    expect(out).toMatch(/^21[5-9] 9[01]% (5[89]|60|61)%$/)
  })

  it('converts 3-char hex shorthand', () => {
    expect(hexToHslComponents('#f00')).toBe('0 100% 50%')
  })

  it('accepts bare hex without a leading hash', () => {
    expect(hexToHslComponents('ffffff')).toBe('0 0% 100%')
  })

  it('returns null for malformed input', () => {
    expect(hexToHslComponents('not a color')).toBeNull()
    expect(hexToHslComponents('#12')).toBeNull()
    expect(hexToHslComponents('#1234567')).toBeNull()
    expect(hexToHslComponents('')).toBeNull()
  })

  it('is case-insensitive', () => {
    expect(hexToHslComponents('#FF0000')).toBe('0 100% 50%')
    expect(hexToHslComponents('#ff0000')).toBe('0 100% 50%')
  })

  it('handles pure black and pure white', () => {
    expect(hexToHslComponents('#000000')).toBe('0 0% 0%')
    expect(hexToHslComponents('#ffffff')).toBe('0 0% 100%')
  })
})

describe('hslToHex', () => {
  it('converts HSL components to hex (pure red)', () => {
    expect(hslToHex('0 100% 50%')).toBe('#ff0000')
  })

  it('converts HSL components to hex (pure green)', () => {
    expect(hslToHex('120 100% 50%')).toBe('#00ff00')
  })

  it('handles percent signs', () => {
    expect(hslToHex('0% 0% 0%')).toBe('#000000')
    expect(hslToHex('0% 0% 100%')).toBe('#ffffff')
  })

  it('returns fallback on malformed input', () => {
    expect(hslToHex('garbage input')).toBe('#0d0f14')
    expect(hslToHex('')).toBe('#0d0f14')
  })
})
