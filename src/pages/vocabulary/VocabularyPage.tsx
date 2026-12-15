import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useNavigate } from 'react-router-dom'
import {
  Bot,
  BookMarked,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  Save,
  Search,
  SlidersHorizontal,
  Trash2,
  Volume2,
} from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { vocabApi, type VocabularyQuery } from '../../api/vocabApi'
import MainLayout from '../../layouts/MainLayout'
import BasicFilterPopover from './components/BasicFilterPopover'
import ActiveFilterChips from './components/ActiveFilterChips'
import {
  countActiveVocabularyFilters,
  parseVocabularyFilters,
  serializeVocabularyFilters,
  type VocabularyFilterState,
} from './vocabularyFilterParams'
import type {
  Band,
  Topic,
  VocabularyAiSuggestion,
  VocabularyExampleRequest,
  VocabularyItem,
  VocabularyRequest,
} from '../../types/vocabulary'

type VocabularyFormState = VocabularyRequest

const emptyVocabularyForm = (): VocabularyFormState => ({
  word: '',
  meaning: '',
  partOfSpeech: '',
  pronunciation: '',
  bandId: 0,
  topicId: 0,
  examples: [{ englishText: '', vietnameseMeaning: '', displayOrder: 1 }],
})

function normalizeMeaningCandidate(value: string, sourceWord: string) {
  const trimmed = value.trim()
  if (!trimmed) {
    return ''
  }

  return trimmed.localeCompare(sourceWord.trim(), undefined, { sensitivity: 'accent' }) === 0
    ? ''
    : trimmed
}

// AI autofill used to build a name like "IELTS {level}" and create a brand
// new Band row whenever that exact string didn't already exist - the real
// bands in this database are named "band 4".."band 8" (see BandsPage), so
// that never matched and kept spawning stray duplicate bands instead of
// using what's already there. This instead reads the numeric level already
// embedded in each existing band's name and assigns to the closest one.
function resolveBandFromLevel(bands: Band[], bandLevel: number | null | undefined) {
  if (!bandLevel || bands.length === 0) {
    return null
  }

  let closest: Band | null = null
  let closestDistance = Infinity

  for (const band of bands) {
    const match = band.name.match(/\d+/)
    if (!match) {
      continue
    }

    const distance = Math.abs(Number(match[0]) - bandLevel)
    if (distance < closestDistance) {
      closest = band
      closestDistance = distance
    }
  }

  return closest
}

function resolveMeaningSuggestion(suggestion: VocabularyAiSuggestion, fallbackWord: string) {
  const preferredCandidates = [
    suggestion.meaning,
    ...suggestion.meaningCandidates,
  ]

  for (const candidate of preferredCandidates) {
    const normalized = normalizeMeaningCandidate(candidate, fallbackWord)
    if (normalized) {
      return normalized
    }
  }

  return ''
}

function ExampleEditor({
  examples,
  onChange,
  onAddExample,
}: {
  examples: VocabularyExampleRequest[]
  onChange: (value: VocabularyExampleRequest[]) => void
  onAddExample?: () => void
  onRemoveExample?: (index: number) => void
}) {
  const updateExample = (index: number, patch: Partial<VocabularyExampleRequest>) => {
    onChange(
      examples.map((example, currentIndex) =>
        currentIndex === index ? { ...example, ...patch } : example
      )
    )
  }

  const removeExample = (index: number) => {
    onChange(examples.filter((_, i) => i !== index))
  }

  return (
    <div className="space-y-3">
      {examples.map((example, index) => (
        <div key={`${index}-${example.displayOrder}`} className="rounded border border-[var(--voc-line)] bg-[var(--voc-paper-2)] p-3.5">
          <div className="mb-2.5 flex items-center justify-between">
            <p className="mono-label">Ví dụ {index + 1}</p>
            {examples.length > 1 && (
              <button
                type="button"
                onClick={() => removeExample(index)}
                className="text-[11.5px] text-[var(--voc-bad)] hover:underline"
              >
                Xoá
              </button>
            )}
          </div>
          <div className="grid gap-2.5">
            <textarea
              value={example.englishText}
              onChange={(event) => updateExample(index, { englishText: event.target.value })}
              rows={2}
              placeholder="Câu ví dụ tiếng Anh"
              className="textarea bg-[var(--voc-panel)] text-[13px]"
            />
            <textarea
              value={example.vietnameseMeaning}
              onChange={(event) => updateExample(index, { vietnameseMeaning: event.target.value })}
              rows={2}
              placeholder="Nghĩa tiếng Việt"
              className="textarea bg-[var(--voc-panel)] text-[13px]"
            />
          </div>
        </div>
      ))}
      {onAddExample && (
        <button type="button" onClick={onAddExample} className="btn btn--sm">
          + Thêm ví dụ
        </button>
      )}
    </div>
  )
}

function pronounceWord(word: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !word.trim()) {
    return
  }

  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(word)
  utterance.lang = 'en-US'
  utterance.rate = 0.92
  utterance.pitch = 1
  window.speechSynthesis.speak(utterance)
}

function BandProgressPanel({ bands }: { bands: Band[] }) {
  const maxCount = Math.max(...bands.map((band) => band.vocabularyCount), 1)

  return (
    <div className="panel">
      <div className="panel__head">
        <span className="panel__title">Phân bố theo band</span>
        <span className="mono-label">{bands.length} band</span>
      </div>
      <div className="panel__body">
        {bands.map((band) => {
          const width = `${Math.max((band.vocabularyCount / maxCount) * 100, band.vocabularyCount > 0 ? 6 : 0)}%`
          return (
            <div key={band.id} className="py-2">
              <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <span className="truncate text-[12.5px] font-medium text-[var(--voc-ink)]">{band.name}</span>
                <span className="shrink-0 font-mono text-[10.5px] text-[var(--voc-ink-3)]">{band.vocabularyCount}</span>
              </div>
              <div className="progress">
                <div className="progress__bar" style={{ width }} />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

interface SelectOrInputProps {
  label: string
  value: string
  onChange: (value: string, id: number) => void
  options: { id: number; name: string }[]
  placeholder: string
}

function SelectOrInput({ label, value, onChange, options, placeholder }: SelectOrInputProps) {
  const [isOpen, setIsOpen] = useState(false)
  // While the field shows a value the user didn't just type (e.g. the
  // pre-filled default, or a value AI autofill just set), the dropdown must
  // list every option rather than filtering by that already-matching text -
  // otherwise opening it only ever shows the one option already equal to the
  // current value, making every other band/topic look unselectable until the
  // user thinks to blindly clear the field first.
  const [hasTypedSinceOpen, setHasTypedSinceOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const visibleOptions = hasTypedSinceOpen
    ? options.filter((option) => option.name.toLowerCase().includes(value.toLowerCase()))
    : options

  const openShowingAllOptions = () => {
    setHasTypedSinceOpen(false)
    setIsOpen(true)
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value
    setHasTypedSinceOpen(true)
    const matchedOption = options.find((opt) => opt.name.toLowerCase() === val.trim().toLowerCase())
    onChange(val, matchedOption ? matchedOption.id : 0)
    setIsOpen(true)
  }

  const handleSelectOption = (option: { id: number; name: string }) => {
    onChange(option.name, option.id)
    setHasTypedSinceOpen(false)
    setIsOpen(false)
  }

  return (
    <div ref={containerRef} className="relative w-full">
      <label className="field__label">{label}</label>
      <div className="relative">
        <input
          ref={inputRef}
          value={value}
          onChange={handleInputChange}
          onFocus={() => {
            openShowingAllOptions()
            inputRef.current?.select()
          }}
          placeholder={placeholder}
          className="input pr-10"
        />
        <button
          type="button"
          onClick={() => (isOpen ? setIsOpen(false) : openShowingAllOptions())}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--voc-ink-3)] hover:text-[var(--voc-ink)]"
          aria-label="Mở danh sách"
        >
          <ChevronDown size={15} className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {isOpen && (
        <div className="absolute z-50 mt-1.5 max-h-60 w-full overflow-y-auto rounded border border-[var(--voc-line-strong)] bg-[var(--voc-panel)] p-1 shadow-lg">
          {visibleOptions.length > 0 ? (
            visibleOptions.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => handleSelectOption(option)}
                className="w-full rounded px-3 py-2 text-left text-[13px] text-[var(--voc-ink)] transition-colors hover:bg-[var(--voc-paper-2)]"
              >
                {option.name}
              </button>
            ))
          ) : (
            <div className="px-3 py-2 text-[12.5px] italic text-[var(--voc-ink-3)]">
              {value.trim() ? `Mới: "${value}" (sẽ được tạo)` : 'Không có lựa chọn nào'}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default function VocabularyPage() {
  const navigate = useNavigate()
  const { isAuthenticated, isAdmin } = useAuth()

  // docs/report/2026-08-30-vocabulary-basic-advanced-filter-plan.md (5.1,
  // 6.2): the URL is the single source of truth for applied filters - the
  // basic popover, the active chips, and the advanced /vocabulary/filter
  // page all read and write through the same query string contract instead
  // of each keeping their own idea of what's currently filtered.
  const [searchParams, setSearchParams] = useSearchParams()
  const appliedFilters = useMemo(() => parseVocabularyFilters(searchParams), [searchParams])
  const [searchInput, setSearchInput] = useState(appliedFilters.search)
  const [page, setPage] = useState(1)

  const applyFilters = useCallback(
    (next: VocabularyFilterState) => {
      setPage(1)
      setSearchParams(serializeVocabularyFilters(next), { replace: false })
    },
    [setSearchParams]
  )

  // Debounce typing into the search box before it becomes part of the URL
  // (and therefore triggers a request) - avoids firing a request per
  // keystroke while still feeling instant to type into.
  useEffect(() => {
    if (searchInput === appliedFilters.search) return
    const timer = window.setTimeout(() => {
      applyFilters({ ...appliedFilters, search: searchInput })
    }, 400)
    return () => window.clearTimeout(timer)
    // appliedFilters intentionally excluded - only searchInput should drive
    // this debounce; re-including it would restart the timer whenever the
    // URL changes for unrelated reasons (e.g. band/topic filters applied).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput])

  const [vocabularyItems, setVocabularyItems] = useState<VocabularyItem[]>([])
  const [bands, setBands] = useState<Band[]>([])
  const [topics, setTopics] = useState<Topic[]>([])
  const [totalPages, setTotalPages] = useState(1)
  const [totalItems, setTotalItems] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastSuggestion, setLastSuggestion] = useState<VocabularyAiSuggestion | null>(null)

  const [editingVocabularyId, setEditingVocabularyId] = useState<number | null>(null)
  const [vocabularyForm, setVocabularyForm] = useState<VocabularyFormState>(emptyVocabularyForm())
  const [bandInput, setBandInput] = useState('')
  const [topicInput, setTopicInput] = useState('')
  const formPanelRef = useRef<HTMLDivElement | null>(null)
  const wordInputRef = useRef<HTMLInputElement | null>(null)

  const canSubmitVocabulary = useMemo(
    () =>
      Boolean(
        vocabularyForm.word.trim() &&
          vocabularyForm.meaning.trim() &&
          (vocabularyForm.bandId > 0 || bandInput.trim()) &&
          (vocabularyForm.topicId > 0 || topicInput.trim())
      ),
    [vocabularyForm, bandInput, topicInput]
  )

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/auth', { replace: true })
    }
  }, [isAuthenticated, navigate])

  const loadReferenceData = useCallback(async () => {
    // docs/report/.../vocabulary-basic-advanced-filter-plan.md (3.2.E): use
    // the paginate-until-exhausted helper, not a single pageSize=100 call -
    // a user with more than 100 bands/topics would otherwise silently lose
    // access to the rest of them in both the filter popover and this
    // create/edit form's dropdowns.
    const [bandsList, topicsList] = await Promise.all([
      vocabApi.getAllBands(),
      vocabApi.getAllTopics(),
    ])

    setBands(bandsList)
    setTopics(topicsList)
    // set defaults for input placeholders
    if (!bandInput && bandsList[0]) {
      setBandInput(bandsList[0].name)
      setVocabularyForm((current) => ({ ...current, bandId: bandsList[0].id }))
    }

    if (!topicInput && topicsList[0]) {
      setTopicInput(topicsList[0].name)
      setVocabularyForm((current) => ({ ...current, topicId: topicsList[0].id }))
    }
  }, [bandInput, topicInput])

  const loadVocabulary = useCallback(
    async (options?: { cancelled?: () => boolean }) => {
      setIsLoading(true)
      setError(null)

      try {
        const query: VocabularyQuery = { page, pageSize: 8 }
        if (appliedFilters.search) query.search = appliedFilters.search
        if (appliedFilters.bandIds.length > 0) query.bands = appliedFilters.bandIds.join(',')
        if (appliedFilters.topicIds.length > 0) query.topics = appliedFilters.topicIds.join(',')
        if (appliedFilters.partsOfSpeech.length > 0) query.pos = appliedFilters.partsOfSpeech.join(',')

        const response = await vocabApi.getVocabulary(query)
        if (options?.cancelled?.()) return
        setVocabularyItems(response.items)
        setTotalPages(response.totalPages || 1)
        setTotalItems(response.totalItems)
      } catch (err) {
        if (options?.cancelled?.()) return
        const message = err instanceof Error ? err.message : 'Failed to load vocabulary.'
        setError(message)
      } finally {
        if (!options?.cancelled?.()) setIsLoading(false)
      }
    },
    [page, appliedFilters]
  )

  useEffect(() => {
    if (!isAuthenticated) return
    void (async () => {
      try {
        await loadReferenceData()
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to load supporting data.'
        setError(message)
      }
    })()
    // loadReferenceData depends on bandInput/topicInput only to fill in
    // defaults the *first* time - re-running this whenever those change
    // would refetch bands/topics on every keystroke in the create form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      await loadVocabulary({ cancelled: () => cancelled })
    })()
    return () => {
      cancelled = true
    }
  }, [loadVocabulary])

  const resetVocabularyForm = () => {
    setEditingVocabularyId(null)
    setLastSuggestion(null)
    const defaultBand = bands[0]
    const defaultTopic = topics[0]
    setBandInput(defaultBand ? defaultBand.name : '')
    setTopicInput(defaultTopic ? defaultTopic.name : '')
    setVocabularyForm({
      ...emptyVocabularyForm(),
      bandId: defaultBand?.id ?? 0,
      topicId: defaultTopic?.id ?? 0,
    })
  }

  const addExample = () => {
    setVocabularyForm((current) => ({
      ...current,
      examples: [
        ...current.examples,
        { englishText: '', vietnameseMeaning: '', displayOrder: current.examples.length + 1 },
      ],
    }))
  }

  const revealVocabularyForm = () => {
    window.requestAnimationFrame(() => {
      formPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      wordInputRef.current?.focus({ preventScroll: true })
    })
  }

  const startEditVocabulary = async (item: VocabularyItem) => {
    try {
      const detail = await vocabApi.getVocabularyById(item.id)
      setEditingVocabularyId(detail.id)
      setVocabularyForm({
        word: detail.word,
        meaning: detail.meaning,
        partOfSpeech: detail.partOfSpeech,
        pronunciation: detail.pronunciation,
        bandId: detail.bandId,
        topicId: detail.topicId,
        examples:
          detail.examples.length > 0
            ? detail.examples.map((example) => ({
                englishText: example.englishText,
                vietnameseMeaning: example.vietnameseMeaning,
                displayOrder: example.displayOrder,
              }))
            : [{ englishText: '', vietnameseMeaning: '', displayOrder: 1 }],
      })
      setBandInput(detail.bandName || '')
      setTopicInput(detail.topicName || '')
      revealVocabularyForm()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load vocabulary detail.'
      setError(message)
    }
  }

  const submitVocabulary = async () => {
    if (!canSubmitVocabulary) {
      setError('Vui lòng hoàn thành từ, nghĩa, band và chủ đề.')
      return
    }

    setIsSaving(true)
    setError(null)

    try {
      let finalBandId = vocabularyForm.bandId
      let finalTopicId = vocabularyForm.topicId

      // Resolve or create band if needed
      if (finalBandId === 0 && bandInput.trim()) {
        const input = bandInput.trim()
        const parsed = parseFloat(input)
        const isNumber = !Number.isNaN(parsed) && /^\d+(?:\.\d+)?$/.test(input)
        const lookupName = isNumber ? `IELTS ${input}` : input

        const matchedBand = bands.find((b) => {
          const name = b.name.toLowerCase()
          return (
            name === input.toLowerCase() ||
            name === lookupName.toLowerCase() ||
            (isNumber && name.includes(String(parsed)))
          )
        })

        if (matchedBand) {
          finalBandId = matchedBand.id
        } else {
          const createName = lookupName
          const newBand = await vocabApi.createBand({
            name: createName,
            description: `IELTS Band ${isNumber ? input : createName}`,
            sortOrder: isNumber ? parsed : 1,
          })
          setBands((current) => [newBand, ...current])
          finalBandId = newBand.id
          setBandInput(newBand.name)
        }
      }

      // Resolve or create topic if needed
      if (finalTopicId === 0 && topicInput.trim()) {
        const matchedTopic = topics.find(
          (t) => t.name.toLowerCase() === topicInput.trim().toLowerCase()
        )
        if (matchedTopic) {
          finalTopicId = matchedTopic.id
        } else {
          const newTopic = await vocabApi.createTopic({
            name: topicInput.trim(),
            description: `Topic: ${topicInput.trim()}`,
            colorHex: '#C51E3A',
          })
          setTopics((current) => [newTopic, ...current])
          finalTopicId = newTopic.id
          setTopicInput(newTopic.name)
        }
      }

      const updatedForm = {
        ...vocabularyForm,
        bandId: finalBandId,
        topicId: finalTopicId,
      }

      let createdLinkedWords = 0

      if (editingVocabularyId) {
        await vocabApi.updateVocabulary(editingVocabularyId, updatedForm)
      } else {
        await vocabApi.createVocabulary(updatedForm)
        createdLinkedWords = await createLinkedVocabularyEntries(updatedForm, lastSuggestion)
      }

      resetVocabularyForm()
      await loadReferenceData()
      await loadVocabulary()

      if (createdLinkedWords > 0) {
        setError(null)
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save vocabulary.'
      setError(message)
    } finally {
      setIsSaving(false)
    }
  }

  const autofillVocabulary = async () => {
    if (!vocabularyForm.word.trim()) {
      setError('Vui lòng nhập một từ trước khi dùng tự động điền AI.')
      return
    }

    setIsAnalyzing(true)
    setError(null)

    try {
      const suggestion = await vocabApi.suggestVocabulary({ word: vocabularyForm.word.trim() })
      const resolvedMeaning = resolveMeaningSuggestion(suggestion, suggestion.word || currentWordValue(vocabularyForm.word))
      setLastSuggestion(suggestion)

      // Determine band
      let selectedBandId = vocabularyForm.bandId || 0
      let selectedBandName = bandInput || ''

      if (suggestion.suggestedBandName) {
        // The backend already asked the AI to pick one of this database's
        // real band names, so this should already be an exact match.
        const exactBand = bands.find((b) => b.name.toLowerCase() === suggestion.suggestedBandName!.toLowerCase())
        const closestBand = exactBand ?? resolveBandFromLevel(bands, suggestion.bandLevel)
        if (closestBand) {
          selectedBandId = closestBand.id
          selectedBandName = closestBand.name
        }
      } else if (suggestion.bandLevel) {
        const closestBand = resolveBandFromLevel(bands, suggestion.bandLevel)
        if (closestBand) {
          selectedBandId = closestBand.id
          selectedBandName = closestBand.name
        }
      } else {
        const lower = (suggestion.meaning + ' ' + suggestion.providerSummary).toLowerCase()
        const foundBand = bands.find((b) => lower.includes(b.name.toLowerCase()))
        if (foundBand) {
          selectedBandId = foundBand.id
          selectedBandName = foundBand.name
        }
      }

      // Determine topic
      let selectedTopicId = vocabularyForm.topicId || 0
      let selectedTopicName = topicInput || ''

      if (suggestion.topicName) {
        const foundTopic = topics.find((t) => t.name.toLowerCase() === suggestion.topicName!.toLowerCase())
        if (foundTopic) {
          selectedTopicId = foundTopic.id
          selectedTopicName = foundTopic.name
        } else {
          try {
            const newTopic = await vocabApi.createTopic({ name: suggestion.topicName, description: `Topic: ${suggestion.topicName}`, colorHex: '#C51E3A' })
            setTopics((current) => [newTopic, ...current])
            selectedTopicId = newTopic.id
            selectedTopicName = newTopic.name
          } catch {
            // ignore
          }
        }
      } else {
        const lower = (suggestion.meaning + ' ' + suggestion.providerSummary).toLowerCase()
        const foundTopic = topics.find((t) => lower.includes(t.name.toLowerCase()))
        if (foundTopic) {
          selectedTopicId = foundTopic.id
          selectedTopicName = foundTopic.name
        }
      }

      setBandInput(selectedBandName)
      setTopicInput(selectedTopicName)

      setVocabularyForm((current) => ({
        ...current,
        word: suggestion.word || current.word,
        meaning: resolvedMeaning || current.meaning,
        partOfSpeech: suggestion.partOfSpeech,
        pronunciation: suggestion.pronunciation,
        bandId: selectedBandId,
        topicId: selectedTopicId,
        examples:
          suggestion.examples.length > 0
            ? suggestion.examples.map((example, index) => ({
                englishText: example.englishText,
                vietnameseMeaning: example.vietnameseMeaning,
                displayOrder: index + 1,
              }))
            : current.examples,
      }))
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI auto-fill is unavailable right now.'
      setError(message)
    } finally {
      setIsAnalyzing(false)
    }
  }

  const createLinkedVocabularyEntries = async (
    baseForm: VocabularyFormState,
    suggestion: VocabularyAiSuggestion | null
  ) => {
    if (!suggestion) {
      return 0
    }

    const seen = new Set<string>([baseForm.word.trim().toLowerCase()])
    const candidates = [
      ...suggestion.relatedForms.map((form) => ({ word: form.word, partOfSpeech: form.partOfSpeech })),
      ...suggestion.synonyms.map((word) => ({ word, partOfSpeech: suggestion.partOfSpeech })),
    ]
      .filter((candidate) => {
        const normalized = candidate.word.trim().toLowerCase()
        if (!normalized || seen.has(normalized)) {
          return false
        }
        seen.add(normalized)
        return true
      })
      .slice(0, 8)

    let createdCount = 0

    for (const candidate of candidates) {
      try {
        const linkedSuggestion = await vocabApi.suggestVocabulary({ word: candidate.word })
        const linkedMeaning = resolveMeaningSuggestion(linkedSuggestion, candidate.word)

        if (!linkedMeaning) {
          continue
        }

        await vocabApi.createVocabulary({
          word: linkedSuggestion.word || candidate.word,
          meaning: linkedMeaning,
          partOfSpeech: candidate.partOfSpeech || linkedSuggestion.partOfSpeech,
          pronunciation: linkedSuggestion.pronunciation,
          bandId: baseForm.bandId,
          topicId: baseForm.topicId,
          examples:
            linkedSuggestion.examples.length > 0
              ? linkedSuggestion.examples.map((example, index) => ({
                  englishText: example.englishText,
                  vietnameseMeaning: example.vietnameseMeaning,
                  displayOrder: index + 1,
                }))
              : [{ englishText: '', vietnameseMeaning: '', displayOrder: 1 }],
        })

        createdCount += 1
      } catch {
        // Skip linked entries that cannot be enriched or already exist.
      }
    }

    return createdCount
  }

  const currentWordValue = (value: string) => value.trim()

  const deleteVocabulary = async (id: number) => {
    try {
      await vocabApi.deleteVocabulary(id)
      if (editingVocabularyId === id) {
        resetVocabularyForm()
      }
      await loadReferenceData()
      await loadVocabulary()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to delete vocabulary.'
      setError(message)
    }
  }

  return (
    <MainLayout
      eyebrow="Tra cứu"
      title="Sổ từ"
      description="Tra cứu, lọc và ôn lại toàn bộ từ bạn đang học. Tìm kiếm là cách nhanh nhất để mở một từ."
      actionSlot={
        <>
          <button
            type="button"
            onClick={() => navigate(`/vocabulary/filter?${serializeVocabularyFilters(appliedFilters).toString()}`)}
            className="btn"
          >
            <SlidersHorizontal />
            Bộ lọc nâng cao
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                resetVocabularyForm()
                revealVocabularyForm()
              }}
              className="btn btn--primary"
            >
              <BookMarked />
              Từ mới
            </button>
          )}
        </>
      }
    >
      {error && (
        <div className="mt-5 border border-[var(--voc-bad)] bg-[var(--voc-bad-soft)] px-4 py-3 text-[13px] text-[var(--voc-bad)]">
          {error}
        </div>
      )}

      <div className="stat-strip mt-6">
        <div className="stat">
          <p className="stat__label">
            {countActiveVocabularyFilters(appliedFilters) > 0 ? 'Kết quả lọc' : 'Từ trong sổ'}
          </p>
          <p className="stat__value">{totalItems.toLocaleString('vi-VN')}</p>
        </div>
        <div className="stat">
          <p className="stat__label">Band</p>
          <p className="stat__value">{bands.length}</p>
        </div>
        <div className="stat">
          <p className="stat__label">Chủ đề</p>
          <p className="stat__value">{topics.length}</p>
        </div>
        <div className="stat">
          <p className="stat__label">Đang lọc</p>
          <p className="stat__value">{countActiveVocabularyFilters(appliedFilters)}</p>
        </div>
      </div>

      <section className="page-section grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0">
          <div className="panel">
            <div className="panel__body">
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <div className="relative flex-1">
                  <Search
                    size={15}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--voc-ink-3)]"
                  />
                  <input
                    value={searchInput}
                    onChange={(event) => setSearchInput(event.target.value)}
                    placeholder="Tìm từ hoặc nghĩa…"
                    className="input pl-9"
                  />
                </div>
                <BasicFilterPopover
                  bands={bands}
                  topics={topics}
                  appliedFilters={appliedFilters}
                  activeCount={countActiveVocabularyFilters(appliedFilters)}
                  onApply={applyFilters}
                />
              </div>

              {countActiveVocabularyFilters(appliedFilters) > 0 && (
                <div className="mt-3">
                  <ActiveFilterChips filters={appliedFilters} bands={bands} topics={topics} onChange={applyFilters} />
                </div>
              )}
            </div>
          </div>

          <div className="panel mt-4">
            {isLoading ? (
              <div className="empty">
                <p className="empty__title">Đang tải…</p>
              </div>
            ) : vocabularyItems.length === 0 ? (
              <div className="empty">
                <p className="empty__title">Không có từ nào khớp</p>
                <p className="empty__text">Thử bỏ bớt từ khoá hoặc bộ lọc đang áp dụng.</p>
              </div>
            ) : (
              <div className="list">
                {vocabularyItems.map((item) => (
                  <div
                    key={item.id}
                    className="list-row cursor-pointer items-start"
                    onClick={() => navigate(`/vocabulary/${item.id}`)}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                        <button
                          type="button"
                          onClick={() => navigate(`/vocabulary/${item.id}`)}
                          className="text-left font-display text-[15px] font-semibold tracking-[-0.015em] text-[var(--voc-ink)] hover:text-[var(--voc-accent)]"
                        >
                          {item.word}
                        </button>
                        {item.partOfSpeech && (
                          <span className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-[var(--voc-ink-3)]">
                            {item.partOfSpeech}
                          </span>
                        )}
                        {item.pronunciation && (
                          <span className="text-[11.5px] text-[var(--voc-ink-3)]">{item.pronunciation}</span>
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-5 text-[var(--voc-ink-2)]">
                        {item.meaning}
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        <span className="badge">{item.bandName}</span>
                        <span className="badge">{item.topicName}</span>
                      </div>
                    </div>

                    <div className="flex shrink-0 gap-0.5">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation()
                          pronounceWord(item.word)
                        }}
                        aria-label="Nghe phát âm"
                        className="btn btn--ghost btn--icon btn--sm"
                      >
                        <Volume2 />
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/vocabulary/${item.id}`)}
                        aria-label="Xem chi tiết"
                        className="btn btn--ghost btn--icon btn--sm"
                      >
                        <Eye />
                      </button>
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation()
                              void startEditVocabulary(item)
                            }}
                            aria-label="Sửa"
                            className="btn btn--ghost btn--icon btn--sm"
                          >
                            <Pencil />
                          </button>
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation()
                              void deleteVocabulary(item.id)
                            }}
                            aria-label="Xoá"
                            className="btn btn--ghost btn--icon btn--sm text-[var(--voc-bad)]"
                          >
                            <Trash2 />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {!isLoading && vocabularyItems.length > 0 && (
              <div className="panel__foot flex items-center justify-between gap-3">
                <span className="mono-label">
                  Trang {page} / {Math.max(totalPages, 1)}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((current) => Math.max(current - 1, 1))}
                    className="btn btn--sm"
                  >
                    <ChevronLeft />
                    Trước
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((current) => Math.min(current + 1, totalPages))}
                    className="btn btn--sm"
                  >
                    Tiếp
                    <ChevronRight />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <aside className="min-w-0 space-y-4">
          <BandProgressPanel bands={bands} />

          {isAdmin ? (
            <div ref={formPanelRef} className="panel scroll-mt-20">
              <div className="panel__head">
                <span className="panel__title">
                  {editingVocabularyId ? 'Sửa từ' : 'Thêm từ'}
                </span>
                {editingVocabularyId && (
                  <button type="button" onClick={resetVocabularyForm} className="btn btn--ghost btn--sm">
                    Huỷ sửa
                  </button>
                )}
              </div>
              <div className="panel__body space-y-3">
                <div className="flex items-center justify-between gap-3 rounded border border-[var(--voc-line)] bg-[var(--voc-paper-2)] px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-medium text-[var(--voc-ink)]">Tự điền bằng AI</p>
                    <p className="text-[11px] leading-4 text-[var(--voc-ink-3)]">Nghĩa, từ loại, phát âm, ví dụ.</p>
                  </div>
                  <button
                    type="button"
                    disabled={!vocabularyForm.word.trim() || isAnalyzing}
                    onClick={() => {
                      void autofillVocabulary()
                    }}
                    className="btn btn--sm shrink-0"
                  >
                    <Bot />
                    {isAnalyzing ? 'Đang tạo…' : 'Tự điền'}
                  </button>
                </div>

                {lastSuggestion && (
                  <div className="border border-[var(--voc-line)] bg-[var(--voc-panel)] p-3">
                    <p className="mono-label">Gợi ý — kiểm tra trước khi lưu</p>
                    {lastSuggestion.englishDefinition && (
                      <p className="mt-1.5 text-[12px] leading-5 text-[var(--voc-ink-2)]">
                        {lastSuggestion.englishDefinition}
                      </p>
                    )}
                    {lastSuggestion.meaningCandidates.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {lastSuggestion.meaningCandidates.map((candidate) => (
                          <span key={candidate} className="badge">
                            {candidate}
                          </span>
                        ))}
                      </div>
                    )}
                    {lastSuggestion.relatedForms.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {lastSuggestion.relatedForms.map((form) => (
                          <span key={`${form.word}-${form.partOfSpeech}`} className="badge">
                            {form.word} · {form.partOfSpeech}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {[
                  { key: 'word', label: 'Từ', placeholder: 'ví dụ: compelling' },
                  { key: 'meaning', label: 'Nghĩa', placeholder: 'Nghĩa tiếng Việt' },
                  { key: 'partOfSpeech', label: 'Từ loại', placeholder: 'noun / verb / adjective' },
                  { key: 'pronunciation', label: 'Phát âm', placeholder: '/kəmˈpel.ɪŋ/' },
                ].map((field) => (
                  <label key={field.key} className="field">
                    <span className="field__label">{field.label}</span>
                    <input
                      ref={field.key === 'word' ? wordInputRef : undefined}
                      value={vocabularyForm[field.key as keyof VocabularyFormState] as string}
                      onChange={(event) =>
                        setVocabularyForm((current) => ({
                          ...current,
                          [field.key]: event.target.value,
                        }))
                      }
                      placeholder={field.placeholder}
                      className="input"
                    />
                  </label>
                ))}

                <div className="grid gap-3">
                  <SelectOrInput
                    label="Band"
                    value={bandInput}
                    onChange={(name, id) => {
                      setBandInput(name)
                      setVocabularyForm((current) => ({
                        ...current,
                        bandId: id,
                      }))
                    }}
                    options={bands}
                    placeholder="ví dụ: IELTS 7.0"
                  />

                  <SelectOrInput
                    label="Topic"
                    value={topicInput}
                    onChange={(name, id) => {
                      setTopicInput(name)
                      setVocabularyForm((current) => ({
                        ...current,
                        topicId: id,
                      }))
                    }}
                    options={topics}
                    placeholder="ví dụ: Business"
                  />
                </div>

                <div>
                  <p className="field__label">Câu ví dụ</p>
                  <ExampleEditor
                    examples={vocabularyForm.examples}
                    onChange={(examples) => setVocabularyForm((current) => ({ ...current, examples }))}
                    onAddExample={addExample}
                  />
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={!canSubmitVocabulary || isSaving}
                    onClick={() => {
                      void submitVocabulary()
                    }}
                    className="btn btn--primary"
                  >
                    <Save />
                    {isSaving ? 'Đang lưu…' : editingVocabularyId ? 'Lưu thay đổi' : 'Tạo từ'}
                  </button>
                  <button type="button" onClick={resetVocabularyForm} className="btn">
                    Đặt lại
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="panel">
              <div className="panel__body">
                <p className="text-[12.5px] leading-6 text-[var(--voc-ink-3)]">
                  Kho từ được quản trị viên biên soạn chung. Bạn có thể tra cứu và luyện tập; chỉ quản trị viên
                  mới thêm, sửa hoặc xoá từ.
                </p>
              </div>
            </div>
          )}
        </aside>
      </section>
    </MainLayout>
  )
}
