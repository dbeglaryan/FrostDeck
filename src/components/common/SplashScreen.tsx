// ---------------------------------------------------------------------------
// FrostDeck  -  Loading Screen
// ---------------------------------------------------------------------------

import { motion } from 'framer-motion'
import { transitions } from '@/design-system/animations'

export function SplashScreen() {
  return (
    <motion.div
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-4 bg-clear"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={transitions.normal}
    >
      <span className="fr-mark fr-mark-large" />
      <h1 className="text-large">FrostDeck</h1>
      <p className="fr-busy" role="status">
        Opening your deck
      </p>
    </motion.div>
  )
}
