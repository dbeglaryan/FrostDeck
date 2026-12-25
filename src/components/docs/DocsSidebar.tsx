// ---------------------------------------------------------------------------
// FrostDeck  -  Docs Sidebar component
// ---------------------------------------------------------------------------

import { motion, AnimatePresence } from 'framer-motion'
import { ChevronDown, ChevronRight } from 'lucide-react'
import type { DocSection } from '@/docs/articles'

export function DocsSidebar({
  sections,
  activeArticle,
  onSelect,
  expandedSections,
  onToggleSection,
}: {
  sections: DocSection[]
  activeArticle: string
  onSelect: (id: string) => void
  expandedSections: Set<string>
  onToggleSection: (id: string) => void
}) {
  return (
    <nav className="flex flex-col gap-0.5 py-2">
      {sections.map((section) => {
        const isExpanded = expandedSections.has(section.id)
        const SectionIcon = section.icon
        const hasActive = section.children.some((c) => c.id === activeArticle)

        return (
          <div key={section.id}>
            <button
              type="button"
              onClick={() => onToggleSection(section.id)}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-control text-note font-semibold transition-colors cursor-pointer ${
                hasActive
                  ? 'text-accent'
                  : 'text-text-2 hover:text-text hover:bg-hover'
              }`}
            >
              <SectionIcon className="w-4 h-4 shrink-0" />
              <span className="flex-1 text-left">{section.title}</span>
              {isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-50" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-50" />
              )}
            </button>

            <AnimatePresence initial={false}>
              {isExpanded && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  className="overflow-hidden"
                >
                  <div className="flex flex-col gap-0.5 pl-5 pr-1 py-1">
                    {section.children.map((article) => {
                      const isActive = article.id === activeArticle
                      return (
                        <button
                          key={article.id}
                          type="button"
                          onClick={() => onSelect(article.id)}
                          className={`text-left px-3 py-1.5 rounded-small text-small transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-clear text-accent font-medium'
                              : 'text-text-3 hover:text-text-2 hover:bg-hover'
                          }`}
                        >
                          {article.title}
                        </button>
                      )
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )
      })}
    </nav>
  )
}
