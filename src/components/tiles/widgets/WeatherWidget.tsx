// ---------------------------------------------------------------------------
// FrostDeck  -  Weather Widget
// Works out of the box with wttr.in (no API key).
// Optional: configure OpenWeatherMap API key for richer data.
// ---------------------------------------------------------------------------

import { useState, useEffect, useCallback } from 'react'
import {
  Cloud, Sun, CloudRain, CloudSnow, CloudLightning, Wind,
  Droplets, Thermometer, CloudFog, MapPin,
} from 'lucide-react'
import type { Tile } from '@/types'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface WeatherData {
  temp: number
  feelsLike: number
  description: string
  humidity: number
  windSpeed: number
  city: string
  iconHint: string // "sunny", "cloudy", "rain", "snow", "thunder", "fog"
}

// ---------------------------------------------------------------------------
// Icon mapping
// ---------------------------------------------------------------------------

const CONDITION_ICONS: Record<string, React.ElementType> = {
  sunny: Sun,
  clear: Sun,
  cloudy: Cloud,
  overcast: Cloud,
  rain: CloudRain,
  drizzle: CloudRain,
  snow: CloudSnow,
  thunder: CloudLightning,
  fog: CloudFog,
  mist: CloudFog,
  haze: CloudFog,
}

function getIcon(hint: string): React.ElementType {
  const lower = hint.toLowerCase()
  for (const [key, icon] of Object.entries(CONDITION_ICONS)) {
    if (lower.includes(key)) return icon
  }
  return Cloud
}

// ---------------------------------------------------------------------------
// Free weather fetch (wttr.in — no API key needed)
// ---------------------------------------------------------------------------

async function fetchFreeWeather(location: string, units: string): Promise<WeatherData> {
  // wttr.in returns JSON with ?format=j1
  const loc = location || '' // empty = auto-detect by IP
  const url = `https://wttr.in/${encodeURIComponent(loc)}?format=j1`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Weather fetch failed (${res.status})`)
  const data = await res.json()

  const current = data.current_condition?.[0]
  if (!current) throw new Error('No weather data available')

  const tempC = parseInt(current.temp_C) || 0
  const tempF = parseInt(current.temp_F) || 0
  const feelsC = parseInt(current.FeelsLikeC) || 0
  const feelsF = parseInt(current.FeelsLikeF) || 0
  const isImperial = units === 'imperial'

  return {
    temp: isImperial ? tempF : tempC,
    feelsLike: isImperial ? feelsF : feelsC,
    description: current.weatherDesc?.[0]?.value || 'Unknown',
    humidity: parseInt(current.humidity) || 0,
    windSpeed: isImperial
      ? parseInt(current.windspeedMiles) || 0
      : parseInt(current.windspeedKmph) || 0,
    city: data.nearest_area?.[0]?.areaName?.[0]?.value || location || 'Your Location',
    iconHint: current.weatherDesc?.[0]?.value || '',
  }
}

// ---------------------------------------------------------------------------
// OpenWeatherMap fetch (requires API key — richer data)
// ---------------------------------------------------------------------------

async function fetchOWMWeather(
  apiKey: string,
  location: string,
  units: string
): Promise<WeatherData> {
  const url = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(location)}&units=${units}&appid=${apiKey}`
  const res = await fetch(url)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.message || `HTTP ${res.status}`)
  }
  const data = await res.json()
  return {
    temp: Math.round(data.main.temp),
    feelsLike: Math.round(data.main.feels_like),
    description: data.weather?.[0]?.description ?? '',
    humidity: data.main.humidity,
    windSpeed: Math.round(data.wind?.speed ?? 0),
    city: data.name,
    iconHint: data.weather?.[0]?.main || '',
  }
}

// ---------------------------------------------------------------------------
// Widget Component
// ---------------------------------------------------------------------------

interface WeatherWidgetProps {
  tile: Tile
}

export function WeatherWidget({ tile }: WeatherWidgetProps) {
  const [weather, setWeather] = useState<WeatherData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const apiKey = (tile.config?.weatherApiKey as string) || ''
  const location = (tile.config?.weatherLocation as string) || ''
  const units = (tile.config?.weatherUnits as string) || 'metric'

  const fetchWeather = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = apiKey
        ? await fetchOWMWeather(apiKey, location || 'London', units)
        : await fetchFreeWeather(location, units)
      setWeather(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch weather')
    } finally {
      setLoading(false)
    }
  }, [apiKey, location, units])

  useEffect(() => {
    fetchWeather()
    const interval = setInterval(fetchWeather, 10 * 60 * 1000)
    return () => clearInterval(interval)
  }, [fetchWeather])

  // Loading state
  if (loading && !weather) {
    return (
      <div className="flex h-full w-full items-center justify-center p-3">
        <Cloud size={24} className="text-text-3" />
      </div>
    )
  }

  // Error state
  if (error && !weather) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-3 text-center">
        <Cloud size={22} className="text-text-3" />
        <span className="text-small text-text-3 leading-tight">
          {error}
        </span>
      </div>
    )
  }

  if (!weather) return null

  const WeatherIcon = getIcon(weather.iconHint)
  const unitSymbol = units === 'imperial' ? '°F' : '°C'
  const windUnit = units === 'imperial' ? 'mph' : 'km/h'

  return (
    <div className="flex h-full w-full flex-col justify-center gap-1.5 p-3">
      {/* Temp + icon */}
      <div className="flex items-center justify-between">
        <div>
          <span className="text-hero font-semibold text-text leading-none tabular-nums">
            {weather.temp}{unitSymbol}
          </span>
          <p className="text-small text-text-3 capitalize mt-0.5">
            {weather.description}
          </p>
        </div>
        <WeatherIcon size={30} className="text-text-2 shrink-0" />
      </div>

      {/* Details */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center gap-1 text-small text-text-3">
          <Thermometer size={9} />
          {weather.feelsLike}{unitSymbol}
        </div>
        <div className="flex items-center gap-1 text-small text-text-3">
          <Droplets size={9} />
          {weather.humidity}%
        </div>
        <div className="flex items-center gap-1 text-small text-text-3">
          <Wind size={9} />
          {weather.windSpeed} {windUnit}
        </div>
      </div>

      {/* City */}
      <div className="flex items-center gap-1 text-small text-text-3">
        <MapPin size={8} />
        {weather.city}
        {!apiKey && <span className="opacity-50">· free</span>}
      </div>
    </div>
  )
}
