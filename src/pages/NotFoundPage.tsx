import { motion } from 'framer-motion'
import { Search } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { pageTransition } from '@/design-system/animations'

export default function NotFoundPage() {
  const navigate = useNavigate()

  return (
    <motion.div
      variants={pageTransition}
      initial="initial"
      animate="animate"
      exit="exit"
      className="flex flex-col items-center justify-center h-full gap-4 px-7 text-center"
    >
      <Search className="fr-icon text-text-2" />
      <h1 className="text-large">This page is not here</h1>
      <p className="max-w-md text-text-2">The address may be old. Your tiles and workflows are safe.</p>
      <button
        onClick={() => navigate('/')}
        className="mt-4 px-7 py-2.5 rounded-control bg-accent text-on-accent font-medium hover:bg-accent-hover transition-colors"
      >
        Go to the dashboard
      </button>
    </motion.div>
  )
}
