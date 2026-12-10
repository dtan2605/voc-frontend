import { useEffect, useRef, useState } from 'react'
import { Filter } from 'lucide-react'
import type { Band, Topic } from '../../../types/vocabulary'
import type { VocabularyFilterState } from '../vocabularyFilterParams'

// docs/report/2026-08-30-vocabulary-basic-advanced-filter-plan.md (4.2, 2.1):
// the basic filter is intentionally narrow - at most one band and one topic,
// applied together as a draft so browsing the dropdowns never fires a
// request until "Áp dụng" is pressed, and closing without applying (click
// outside / Esc) discards the draft untouched.
export default function BasicFilterPopover({
  bands,
  topics,
  appliedFilters,
  activeCount,
  onApply,
}: {
  bands: Band[]
  topics: Topic[]
  appliedFilters: VocabularyFilterState
  activeCount: number
  onApply: (next: VocabularyFilterState) => void
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [draftBandId, setDraftBandId] = useState<number | ''>('')
  const [draftTopicId, setDraftTopicId] = useState<number | ''>('')
  const containerRef = useRef<HTMLDivElement>(null)

  const openPopover = () => {
    // Hydrate the draft from what's actually applied every time it opens -
    // otherwise reopening after applying elsewhere (e.g. from the advanced
    // page) would show stale selections.
    setDraftBandId(appliedFilters.bandIds[0] ?? '')
    setDraftTopicId(appliedFilters.topicIds[0] ?? '')
    setIsOpen(true)
  }

  useEffect(() => {
    if (!isOpen) return
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  const apply = (bandId: number | '', topicId: number | '') => {
    onApply({
      ...appliedFilters,
      bandIds: bandId === '' ? [] : [bandId],
      topicIds: topicId === '' ? [] : [topicId],
    })
    setIsOpen(false)
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => (isOpen ? setIsOpen(false) : openPopover())}
        aria-expanded={isOpen}
        className="flex h-full items-center gap-2 rounded-2xl border border-[var(--voc-border)] bg-white px-4 py-4 text-sm font-semibold text-[var(--voc-text)] transition-colors hover:border-[var(--voc-accent)]/40"
      >
        <Filter size={16} />
        Bộ lọc
        {activeCount > 0 && (
          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--voc-accent)] px-1.5 text-[11px] font-bold text-white">
            {activeCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 z-50 mt-2 w-72 rounded-2xl border border-[var(--voc-border)] bg-white p-4 shadow-xl">
          <p className="text-sm font-bold text-[var(--voc-text)]">Bộ lọc</p>

          <div className="mt-3">
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--voc-text-soft)]">
              Band
            </label>
            <select
              value={draftBandId}
              onChange={(event) => setDraftBandId(event.target.value ? Number(event.target.value) : '')}
              className="w-full rounded-xl border border-[var(--voc-border)] bg-white px-3 py-2.5 text-sm outline-none focus:border-[var(--voc-accent)]"
            >
              <option value="">Tất cả</option>
              {bands.map((band) => (
                <option key={band.id} value={band.id}>{band.name}</option>
              ))}
            </select>
          </div>

          <div className="mt-3">
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--voc-text-soft)]">
              Chủ đề
            </label>
            <select
              value={draftTopicId}
              onChange={(event) => setDraftTopicId(event.target.value ? Number(event.target.value) : '')}
              className="w-full rounded-xl border border-[var(--voc-border)] bg-white px-3 py-2.5 text-sm outline-none focus:border-[var(--voc-accent)]"
            >
              <option value="">Tất cả</option>
              {topics.map((topic) => (
                <option key={topic.id} value={topic.id}>{topic.name}</option>
              ))}
            </select>
          </div>

          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => apply('', '')}
              className="rounded-xl border border-[var(--voc-border)] bg-white px-3 py-2 text-sm font-semibold text-[var(--voc-text)]"
            >
              Xoá bộ lọc
            </button>
            <button
              type="button"
              onClick={() => apply(draftBandId, draftTopicId)}
              className="ml-auto rounded-xl bg-[linear-gradient(135deg,var(--voc-accent)_0%,var(--voc-accent-strong)_100%)] px-4 py-2 text-sm font-bold text-white"
            >
              Áp dụng
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
