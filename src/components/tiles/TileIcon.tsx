// ---------------------------------------------------------------------------
// FrostDeck  -  Tile Icon Renderer
// ---------------------------------------------------------------------------

import { memo, useState, useMemo } from 'react'
import * as LucideIcons from 'lucide-react'
import { Box, type LucideIcon } from 'lucide-react'
import type { IconConfig } from '@/types'
import { cn } from '@/lib/utils'

// ---------------------------------------------------------------------------
// Lucide Icon Resolver
// ---------------------------------------------------------------------------
// Resolve any Lucide icon by name (e.g. "Github", "Rocket", "SquareCheck").
// Previously we used a hardcoded 60-icon map — IconPicker exposes 400+, so
// picking anything outside the 60 silently fell back to `Box`. Now we look
// up against the full `lucide-react` module at render time and cache the
// result so subsequent renders are free.
// ---------------------------------------------------------------------------

const iconCache = new Map<string, LucideIcon>()

function resolveLucideIcon(name: string): LucideIcon {
  if (!name) return Box
  const cached = iconCache.get(name)
  if (cached) return cached
  const mod = LucideIcons as unknown as Record<string, unknown>
  const candidate = mod[name]
  // Lucide exports components as forwardRef objects; type-narrow via shape.
  if (
    candidate &&
    (typeof candidate === 'function' ||
      (typeof candidate === 'object' && '$$typeof' in (candidate as object)))
  ) {
    iconCache.set(name, candidate as LucideIcon)
    return candidate as LucideIcon
  }
  iconCache.set(name, Box)
  return Box
}

// ---------------------------------------------------------------------------
// Size Map
// ---------------------------------------------------------------------------

const SIZE_MAP = {
  xs: 14,
  sm: 18,
  md: 24,
  lg: 32,
  xl: 40,
} as const

export type TileIconSize = keyof typeof SIZE_MAP

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export interface TileIconProps {
  icon: IconConfig
  size?: TileIconSize
  className?: string
  /** Pass the tile type so we can auto-favicon for web-link tiles */
  tileType?: string
  /** Pass the tile target URL for favicon extraction */
  tileTarget?: string
}

/** Sub-component for image/url icons with error fallback */
function TileImageIcon({ icon, px, className }: { icon: IconConfig; px: number; className?: string }) {
  const [imgError, setImgError] = useState(false)

  if (imgError) {
    return <Box className={className} size={px} />
  }

  // For local file paths, convert to a safe protocol Electron can load
  let src = icon.value
  if (src && !src.startsWith('http') && !src.startsWith('data:') && !src.startsWith('safe-file:')) {
    const normalized = src.replace(/\\/g, '/')
    src = `safe-file:///${normalized}`
  }

  return (
    <img
      src={src}
      alt=""
      className={cn('object-contain', className)}
      style={{ width: px, height: px }}
      draggable={false}
      onError={() => setImgError(true)}
    />
  )
}

/** Get favicon URL for a domain, with localStorage caching */
function getFaviconUrl(target: string): string | null {
  try {
    const url = target.startsWith('http') ? target : `https://${target}`
    const domain = new URL(url).hostname
    if (!domain) return null

    const cacheKey = `favicon_${domain}`
    const cached = localStorage.getItem(cacheKey)
    if (cached) return cached

    const faviconUrl = `https://www.google.com/s2/favicons?domain=${domain}&sz=64`
    localStorage.setItem(cacheKey, faviconUrl)
    return faviconUrl
  } catch {
    return null
  }
}

const DEFAULT_ICONS = ['Zap', 'Box']

export const TileIcon = memo(function TileIcon({ icon, size = 'md', className, tileType, tileTarget }: TileIconProps) {
  const px = SIZE_MAP[size]

  // Auto-favicon for web-link tiles that have no custom icon set
  const faviconUrl = useMemo(() => {
    if (tileType !== 'web-link' || !tileTarget) return null
    // Only auto-favicon if the icon is default/unset lucide
    if (icon.type === 'lucide' && DEFAULT_ICONS.includes(icon.value)) {
      return getFaviconUrl(tileTarget)
    }
    return null
  }, [tileType, tileTarget, icon.type, icon.value])

  if (faviconUrl) {
    return <TileImageIcon icon={{ type: 'url', value: faviconUrl }} px={px} className={className} />
  }

  switch (icon.type) {
    case 'emoji':
      return (
        <span
          className={cn('leading-none select-none', className)}
          style={{ fontSize: px }}
          role="img"
          aria-label={icon.value}
        >
          {icon.value}
        </span>
      )

    case 'lucide': {
      const Icon = resolveLucideIcon(icon.value)
      return <Icon className={className} size={px} />
    }

    case 'image':
    case 'url': {
      return <TileImageIcon icon={icon} px={px} className={className} />
    }

    default: {
      // Fallback
      return <Box className={className} size={px} />
    }
  }
})
