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
        className="btn h-full"
      >
        <Filter />
        Bộ lọc
        {activeCount > 0 && <span className="badge badge--accent ml-1">{activeCount}</span>}
      </button>

      {isOpen && (
        <div className="absolute right-0 z-50 mt-1.5 w-72 rounded border border-[var(--voc-line-strong)] bg-[var(--voc-panel)] p-4 shadow-lg">
          <p className="text-[13px] font-medium text-[var(--voc-ink)]">Lọc nhanh</p>

          <label className="field mt-3">
            <span className="field__label">Band</span>
            <select
              value={draftBandId}
              onChange={(event) => setDraftBandId(event.target.value ? Number(event.target.value) : '')}
              className="select"
            >
              <option value="">Tất cả</option>
              {bands.map((band) => (
                <option key={band.id} value={band.id}>{band.name}</option>
              ))}
            </select>
          </label>

          <label className="field mt-3">
            <span className="field__label">Chủ đề</span>
            <select
              value={draftTopicId}
              onChange={(event) => setDraftTopicId(event.target.value ? Number(event.target.value) : '')}
              className="select"
            >
              <option value="">Tất cả</option>
              {topics.map((topic) => (
                <option key={topic.id} value={topic.id}>{topic.name}</option>
              ))}
            </select>
          </label>

          <div className="mt-4 flex items-center gap-2">
            <button type="button" onClick={() => apply('', '')} className="btn btn--sm">
              Xoá bộ lọc
            </button>
            <button
              type="button"
              onClick={() => apply(draftBandId, draftTopicId)}
              className="btn btn--primary btn--sm ml-auto"
            >
              Áp dụng
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
