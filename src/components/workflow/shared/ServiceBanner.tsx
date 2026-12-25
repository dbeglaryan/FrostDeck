// ---------------------------------------------------------------------------
// FrostDeck  -  ServiceBanner  (which service a step talks to, and what it does)
// ---------------------------------------------------------------------------

import type { ElementType } from 'react'

interface ServiceBannerProps {
  service: string
  icon: ElementType
  description: string
}

export function ServiceBanner({ service, icon: Icon, description }: ServiceBannerProps) {
  return (
    <div className="mb-1 flex items-start gap-2.5">
      <Icon className="fr-icon mt-px text-text-2" aria-hidden />
      <div>
        <p className="font-medium text-text">{service}</p>
        <p className="text-small text-text-2">{description}</p>
      </div>
    </div>
  )
}
