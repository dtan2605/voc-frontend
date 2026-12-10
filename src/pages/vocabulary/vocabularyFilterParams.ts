// docs/report/2026-08-30-vocabulary-basic-advanced-filter-plan.md (6.1, 5.1):
// a single filter model shared by VocabularyPage's basic popover and
// FilterPage's advanced form, with the URL as the one source of truth for
// "what's currently applied" - avoids the previous split-brain state
// (selectedBandId/selectedTopicId for the basic menu vs
// filterBandIds/filterTopicIds/filterPos for advanced, each with its own
// idea of what was active).

export interface VocabularyFilterState {
  search: string
  bandIds: number[]
  topicIds: number[]
  partsOfSpeech: string[]
}

export const EMPTY_VOCABULARY_FILTERS: VocabularyFilterState = {
  search: '',
  bandIds: [],
  topicIds: [],
  partsOfSpeech: [],
}

function parseIdList(value: string | null): number[] {
  if (!value) return []
  const seen = new Set<number>()
  for (const part of value.split(',')) {
    const id = Number(part.trim())
    if (Number.isFinite(id) && id > 0) {
      seen.add(id)
    }
  }
  return [...seen]
}

function parseStringList(value: string | null): string[] {
  if (!value) return []
  const seen = new Set<string>()
  for (const part of value.split(',')) {
    const normalized = part.trim().toLowerCase()
    if (normalized) {
      seen.add(normalized)
    }
  }
  return [...seen]
}

export function parseVocabularyFilters(searchParams: URLSearchParams): VocabularyFilterState {
  return {
    search: searchParams.get('search')?.trim() ?? '',
    bandIds: parseIdList(searchParams.get('bands')),
    topicIds: parseIdList(searchParams.get('topics')),
    partsOfSpeech: parseStringList(searchParams.get('pos')),
  }
}

export function sanitizeVocabularyFilters(filters: VocabularyFilterState): VocabularyFilterState {
  return {
    search: filters.search.trim(),
    bandIds: [...new Set(filters.bandIds.filter((id) => Number.isFinite(id) && id > 0))],
    topicIds: [...new Set(filters.topicIds.filter((id) => Number.isFinite(id) && id > 0))],
    partsOfSpeech: [...new Set(filters.partsOfSpeech.map((p) => p.trim().toLowerCase()).filter(Boolean))],
  }
}

// Builds the canonical query string for /vocabulary - the same shape
// whether it came from the basic popover or the advanced filter page, so
// there is exactly one URL contract to reason about (report 5.1).
export function serializeVocabularyFilters(filters: VocabularyFilterState): URLSearchParams {
  const clean = sanitizeVocabularyFilters(filters)
  const params = new URLSearchParams()
  if (clean.search) params.set('search', clean.search)
  if (clean.bandIds.length) params.set('bands', clean.bandIds.join(','))
  if (clean.topicIds.length) params.set('topics', clean.topicIds.join(','))
  if (clean.partsOfSpeech.length) params.set('pos', clean.partsOfSpeech.join(','))
  return params
}

export function countActiveVocabularyFilters(filters: VocabularyFilterState): number {
  const clean = sanitizeVocabularyFilters(filters)
  // Search is intentionally not counted - it has its own always-visible
  // input on the page, so the "N filters" badge is specifically about
  // band/topic/pos (the popover/advanced-page-driven filters).
  return clean.bandIds.length + clean.topicIds.length + clean.partsOfSpeech.length
}

export function areVocabularyFiltersEqual(a: VocabularyFilterState, b: VocabularyFilterState): boolean {
  return serializeVocabularyFilters(a).toString() === serializeVocabularyFilters(b).toString()
}
