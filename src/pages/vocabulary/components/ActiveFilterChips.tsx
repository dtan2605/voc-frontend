import { X } from 'lucide-react'
import type { Band, Topic } from '../../../types/vocabulary'
import type { VocabularyFilterState } from '../vocabularyFilterParams'

// docs/report/2026-08-30-vocabulary-basic-advanced-filter-plan.md (4.1, 5.3):
// shown on the main Vocabulary page regardless of whether a filter came
// from the basic popover or the advanced page - there is only one applied
// filter state, so there is only one place chips need to be rendered from.
export default function ActiveFilterChips({
  filters,
  bands,
  topics,
  onChange,
}: {
  filters: VocabularyFilterState
  bands: Band[]
  topics: Topic[]
  onChange: (next: VocabularyFilterState) => void
}) {
  const hasAny = filters.bandIds.length > 0 || filters.topicIds.length > 0 || filters.partsOfSpeech.length > 0

  if (!hasAny) {
    return null
  }

  const chipClass =
    'inline-flex items-center gap-1.5 rounded-full border border-[var(--voc-border)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--voc-text)]'

  return (
    <div className="flex flex-wrap items-center gap-2">
      {filters.bandIds.map((id) => (
        <button
          key={`band-${id}`}
          type="button"
          className={chipClass}
          onClick={() => onChange({ ...filters, bandIds: filters.bandIds.filter((x) => x !== id) })}
        >
          {bands.find((b) => b.id === id)?.name ?? `Band ${id}`}
          <X size={12} />
        </button>
      ))}
      {filters.topicIds.map((id) => (
        <button
          key={`topic-${id}`}
          type="button"
          className={chipClass}
          onClick={() => onChange({ ...filters, topicIds: filters.topicIds.filter((x) => x !== id) })}
        >
          {topics.find((t) => t.id === id)?.name ?? `Chủ đề ${id}`}
          <X size={12} />
        </button>
      ))}
      {filters.partsOfSpeech.map((pos) => (
        <button
          key={`pos-${pos}`}
          type="button"
          className={chipClass}
          onClick={() => onChange({ ...filters, partsOfSpeech: filters.partsOfSpeech.filter((x) => x !== pos) })}
        >
          {pos}
          <X size={12} />
        </button>
      ))}
      <button
        type="button"
        onClick={() => onChange({ ...filters, bandIds: [], topicIds: [], partsOfSpeech: [] })}
        className="text-xs font-semibold text-[var(--voc-accent)] underline underline-offset-2"
      >
        Xoá tất cả
      </button>
    </div>
  )
}
