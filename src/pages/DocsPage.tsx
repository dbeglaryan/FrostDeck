// FrostDeck  -  Documentation Page
import { useState, useMemo, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { BookOpen, Search } from 'lucide-react'
import { pageTransition } from '@/design-system/animations'
import { GlassPanel, Input, Badge } from '@/components/ui'
import { DocsSidebar } from '@/components/docs/DocsSidebar'
import { DOC_SECTIONS } from '@/docs/articles'

const ARTICLES = DOC_SECTIONS.flatMap((section) => section.children)

export default function DocsPage() {
  const [activeArticle, setActiveArticle] = useState('welcome')
  const [search, setSearch] = useState('')
  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    () => new Set(DOC_SECTIONS.map((s) => s.id))
  )
  const article = ARTICLES.find((item) => item.id === activeArticle) ?? ARTICLES[0]
  const contentRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
  }, [activeArticle])

  const toggleSection = (id: string) => {
    setExpandedSections((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  // Select an article and expand its parent section
  const selectArticle = (articleId: string) => {
    setActiveArticle(articleId)
    setSearch('')
    const parentSection = DOC_SECTIONS.find((s) =>
      s.children.some((c) => c.id === articleId)
    )
    if (parentSection) {
      setExpandedSections((prev) => {
        const next = new Set(prev)
        next.add(parentSection.id)
        return next
      })
    }
  }

  const filteredSections = useMemo(() => {
    if (!search.trim()) return DOC_SECTIONS

    const q = search.trim().toLowerCase()
    return DOC_SECTIONS.map((section) => ({
      ...section,
      children: section.children.filter((article) => {
        const searchable = `${article.title} ${article.words}`.toLowerCase()
        return searchable.includes(q)
      }),
    })).filter((section) => section.children.length > 0)
  }, [search])

  useEffect(() => {
    if (search.trim()) {
      setExpandedSections(new Set(filteredSections.map((s) => s.id)))
    }
  }, [filteredSections, search])

  const matchCount = useMemo(
    () => filteredSections.reduce((sum, s) => sum + s.children.length, 0),
    [filteredSections]
  )

  return (
    <motion.div
      variants={pageTransition}
      initial="initial"
      animate="animate"
      exit="exit"
      className="flex flex-col h-full"
    >
      {/* Header */}
      <div className="px-7 pb-4 pt-[22px] shrink-0 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-hero flex items-center gap-2">
            <BookOpen className="w-5 h-5" />
            Documentation
          </h1>
          <p className="text-note text-text-3 mt-0.5">
            How FrostDeck works
          </p>
        </div>
        <div className="flex items-center gap-2 w-full lg:w-[260px]">
          <Input
            placeholder="Search docs..."
            prefix={<Search className="h-4 w-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden px-4 sm:px-7 pb-6 gap-4">
        {/* Sidebar */}
        <GlassPanel
          variant="default"
          className="w-full lg:w-[220px] shrink-0 flex flex-col overflow-hidden max-h-[32vh] lg:max-h-none"
        >
          <div className="flex-1 overflow-y-auto px-1">
            {search.trim() && (
              <div className="px-3 pt-2 pb-1">
                <Badge variant="default" className="text-small">
                  {matchCount} result{matchCount !== 1 ? 's' : ''}
                </Badge>
              </div>
            )}
            <DocsSidebar
              sections={filteredSections}
              activeArticle={activeArticle}
              onSelect={selectArticle}
              expandedSections={expandedSections}
              onToggleSection={toggleSection}
            />
          </div>
        </GlassPanel>

        {/* Content Area */}
        <GlassPanel variant="default" className="flex-none lg:flex-1 min-w-0 overflow-hidden flex flex-col">
          <div ref={contentRef} className="flex-1 overflow-y-auto px-4 sm:px-7 lg:px-8 py-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeArticle}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="max-w-none lg:max-w-[720px]"
              >
                <h2 className="text-hero font-semibold text-text mb-4">{article.title}</h2>
                <article.body />
              </motion.div>
            </AnimatePresence>
          </div>
        </GlassPanel>
      </div>
    </motion.div>
  )
}
