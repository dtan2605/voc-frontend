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

function SectionHeader({
  label,
  title,
}: {
  label: string
  title: string
}) {
  return (
    <div className="mb-5 flex items-center justify-between gap-4">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--voc-accent)]/70">
          {label}
        </p>
        <h2
          className="mt-2 text-2xl font-black tracking-[-0.04em] text-[var(--voc-text)]"
          style={{ fontFamily: "'Montserrat', sans-serif" }}
        >
          {title}
        </h2>
      </div>
      <div className="rounded-2xl bg-[var(--voc-surface-strong)] p-3 text-[var(--voc-accent)]">
        <BookMarked size={18} />
      </div>
    </div>
  )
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
        <div key={`${index}-${example.displayOrder}`} className="rounded-2xl border border-[var(--voc-border)] bg-[var(--voc-panel-muted)] p-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--voc-accent)]/70">
              Ví dụ {index + 1}
            </p>
            {examples.length > 1 && (
              <button
                type="button"
                onClick={() => removeExample(index)}
                className="text-xs text-red-500 hover:text-red-700"
              >
                Xoá
              </button>
            )}
          </div>
          <div className="grid gap-3">
            <textarea
              value={example.englishText}
              onChange={(event) => updateExample(index, { englishText: event.target.value })}
              rows={2}
              placeholder="Câu ví dụ tiếng Anh"
              className="rounded-2xl border border-[var(--voc-border)] bg-white px-4 py-3 text-sm outline-none transition-all focus:border-[var(--voc-accent)] focus:ring-4 focus:ring-[var(--voc-accent)]/10"
            />
            <textarea
              value={example.vietnameseMeaning}
              onChange={(event) => updateExample(index, { vietnameseMeaning: event.target.value })}
              rows={2}
              placeholder="Nghĩa tiếng Việt"
              className="rounded-2xl border border-[var(--voc-border)] bg-white px-4 py-3 text-sm outline-none transition-all focus:border-[var(--voc-accent)] focus:ring-4 focus:ring-[var(--voc-accent)]/10"
            />
          </div>
        </div>
      ))}
      {onAddExample && (
        <button
          type="button"
          onClick={onAddExample}
          className="rounded-2xl border border-[var(--voc-border)] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--voc-text)] transition-colors hover:bg-[var(--voc-accent-soft)] hover:text-[var(--voc-accent)]"
        >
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
    <div className="rounded-[32px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_18px_50px_var(--voc-shadow-soft)] sm:p-7">
      <SectionHeader label="Tiến độ band" title="Từ của bạn được phân bố như thế nào" />

      <div className="space-y-4">
        {bands.map((band) => {
          const width = `${Math.max((band.vocabularyCount / maxCount) * 100, band.vocabularyCount > 0 ? 10 : 0)}%`

          return (
            <div key={band.id} className="rounded-[24px] bg-[var(--voc-panel-muted)] p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-[var(--voc-text)]">{band.name}</p>
                  <p className="mt-1 text-sm text-[var(--voc-text-soft)]">
                    {band.description || 'Nhóm từ theo cấp độ IELTS'}
                  </p>
                </div>
                <span className="rounded-full bg-[var(--voc-accent-soft)] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--voc-accent)]">
                  {band.vocabularyCount}
                </span>
              </div>

              <div className="mt-4 h-3 overflow-hidden rounded-full bg-[var(--voc-surface-strong)]">
                <div
                  className="h-full rounded-full bg-[linear-gradient(135deg,var(--voc-accent-strong)_0%,var(--voc-accent)_42%,var(--voc-accent-bright)_100%)]"
                  style={{ width }}
                />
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
      <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--voc-text-soft)]">
        {label}
      </label>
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
          className="w-full rounded-2xl border border-[var(--voc-border)] bg-white pl-4 pr-10 py-3.5 text-sm outline-none transition-all focus:border-[var(--voc-accent)] focus:ring-4 focus:ring-[var(--voc-accent)]/10"
        />
        <button
          type="button"
          onClick={() => (isOpen ? setIsOpen(false) : openShowingAllOptions())}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--voc-text-soft)] hover:text-[var(--voc-text)]"
        >
          <ChevronDown size={16} className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {isOpen && (
        <div className="absolute z-50 mt-2 max-h-60 w-full overflow-y-auto rounded-2xl border border-[var(--voc-border)] bg-white p-2 shadow-lg">
          {visibleOptions.length > 0 ? (
            visibleOptions.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => handleSelectOption(option)}
                className="w-full rounded-xl px-4 py-2.5 text-left text-sm text-[var(--voc-text)] transition-colors hover:bg-[var(--voc-accent-soft)] hover:text-[var(--voc-accent)]"
              >
                {option.name}
              </button>
            ))
          ) : (
            <div className="px-4 py-2.5 text-sm text-[var(--voc-text-soft)] italic">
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

  const hero = (
    <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
      <div className="rounded-[30px] bg-[linear-gradient(135deg,var(--voc-accent-strong)_0%,var(--voc-accent)_45%,var(--voc-accent-bright)_100%)] p-6 text-white shadow-[0_28px_54px_rgba(134,16,39,0.24)]">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-white/74">
          Words
        </p>
        <h2
          className="mt-4 text-[32px] font-black leading-tight tracking-[-0.05em]"
          style={{ fontFamily: "'Montserrat', sans-serif" }}
        >
          Thư viện từ vựng của bạn.
        </h2>
      </div>

      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1">
        {[
          ['Words', totalItems.toString()],
          ['Bands', bands.length.toString()],
          ['Topics', topics.length.toString()],
        ].map(([label, value]) => (
          <div key={label} className="rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] px-5 py-5 shadow-[0_14px_40px_var(--voc-shadow-soft)]">
            <p className="text-[11px] uppercase tracking-[0.24em] text-[var(--voc-text-soft)]">{label}</p>
            <p
              className="mt-3 text-3xl font-black text-[var(--voc-text)]"
              style={{ fontFamily: "'Montserrat', sans-serif" }}
            >
              {value}
            </p>
          </div>
        ))}
      </div>
    </div>
  )

  return (
    <MainLayout
      eyebrow="Từ vựng"
      title="Quản lý từ vựng."
      description="Tất cả các từ của bạn."
      hero={hero}
      actionSlot={
        <button
          type="button"
          onClick={resetVocabularyForm}
          className="inline-flex items-center gap-2 rounded-2xl bg-[linear-gradient(135deg,var(--voc-accent)_0%,var(--voc-accent-strong)_100%)] px-4 py-3 text-sm font-bold text-white shadow-[0_14px_28px_var(--voc-shadow-soft)]"
        >
          <BookMarked size={15} />
          Từ mới
        </button>
      }
    >
      {error && (
        <div className="mb-6 rounded-3xl border border-[var(--voc-border)] bg-[var(--voc-accent-soft)] px-5 py-4 text-sm text-[var(--voc-accent)]">
          {error}
        </div>
      )}

      <section className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <div className="rounded-[32px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_18px_50px_var(--voc-shadow-soft)] sm:p-7">
          <SectionHeader label="Thư viện từ vựng" title="Tìm kiếm và ôn lại từ của bạn" />

          {/* docs/report/2026-08-30-vocabulary-basic-advanced-filter-plan.md
              (4.1): search stays always-visible; "Bộ lọc" (basic, inline
              popover) and "Bộ lọc nâng cao" (navigates away) sit next to it
              at equal visual weight, not nested inside the search box where
              they used to read as part of the input itself. */}
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="flex flex-1 items-center rounded-2xl border border-[var(--voc-border)] bg-white px-4">
              <Search size={16} className="text-[var(--voc-text-soft)]" />
              <input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Tìm từ hoặc nghĩa"
                className="w-full bg-transparent px-3 py-4 text-sm outline-none"
              />
            </div>
            <div className="flex gap-2">
              <BasicFilterPopover
                bands={bands}
                topics={topics}
                appliedFilters={appliedFilters}
                activeCount={countActiveVocabularyFilters(appliedFilters)}
                onApply={applyFilters}
              />
              <button
                type="button"
                onClick={() => navigate(`/vocabulary/filter?${serializeVocabularyFilters(appliedFilters).toString()}`)}
                className="flex items-center gap-2 rounded-2xl border border-[var(--voc-border)] bg-white px-4 py-4 text-sm font-semibold text-[var(--voc-text)] transition-colors hover:border-[var(--voc-accent)]/40"
              >
                <SlidersHorizontal size={16} />
                <span className="hidden sm:inline">Bộ lọc nâng cao</span>
              </button>
            </div>
          </div>

          <div className="mt-3">
            <ActiveFilterChips filters={appliedFilters} bands={bands} topics={topics} onChange={applyFilters} />
          </div>

          <div className="mt-6 space-y-2.5">
            {isLoading ? (
              <div className="rounded-3xl border border-dashed border-[var(--voc-border)] bg-[var(--voc-panel-muted)] px-5 py-16 text-center text-sm text-[var(--voc-text-soft)]">
                Đang tải...
              </div>
            ) : vocabularyItems.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[var(--voc-border)] bg-[var(--voc-panel-muted)] px-5 py-16 text-center text-sm text-[var(--voc-text-soft)]">
                Không có từ nào khớp với tìm kiếm/bộ lọc.
              </div>
            ) : (
              vocabularyItems.map((item) => (
                <div key={item.id} className="rounded-[20px] border border-[var(--voc-border)] bg-[var(--voc-panel-muted)] px-4 py-3.5 shadow-[0_8px_20px_var(--voc-shadow-soft)]">
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <h3
                        className="break-words text-lg font-black tracking-[-0.03em] text-[var(--voc-text)]"
                        style={{ fontFamily: "'Montserrat', sans-serif" }}
                      >
                        {item.word}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        {item.partOfSpeech && (
                          <span className="text-xs font-semibold uppercase tracking-[0.1em] text-[var(--voc-accent)]">
                            {item.partOfSpeech}
                          </span>
                        )}
                        {item.pronunciation && (
                          <span className="text-xs text-[var(--voc-text-soft)]">{item.pronunciation}</span>
                        )}
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-sm leading-6 text-[var(--voc-text-soft)]">
                        {item.meaning}
                      </p>
                    </div>

                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        onClick={() => pronounceWord(item.word)}
                        aria-label="Nghe phát âm"
                        className="rounded-xl border border-[var(--voc-border)] bg-white p-2 text-[var(--voc-text)] transition-colors hover:bg-[var(--voc-accent-soft)] hover:text-[var(--voc-accent)]"
                      >
                        <Volume2 size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/vocabulary/${item.id}`)}
                        aria-label="Xem chi tiết"
                        className="rounded-xl border border-[var(--voc-border)] bg-white p-2 text-[var(--voc-text)] transition-colors hover:bg-[var(--voc-accent-soft)] hover:text-[var(--voc-accent)]"
                      >
                        <Eye size={15} />
                      </button>
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              void startEditVocabulary(item)
                            }}
                            aria-label="Sửa"
                            className="rounded-xl border border-[var(--voc-border)] bg-white p-2 text-[var(--voc-text)] transition-colors hover:bg-[var(--voc-accent-soft)] hover:text-[var(--voc-accent)]"
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void deleteVocabulary(item.id)
                            }}
                            aria-label="Xoá"
                            className="rounded-xl border border-[var(--voc-border)] bg-white p-2 text-[var(--voc-text)] transition-colors hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 size={15} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-[var(--voc-text-soft)]">
              Đang hiển thị trang {page} / {Math.max(totalPages, 1)}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((current) => Math.max(current - 1, 1))}
                className="inline-flex items-center gap-2 rounded-2xl border border-[var(--voc-border)] bg-white px-4 py-3 text-sm font-semibold text-[var(--voc-text)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ChevronLeft size={15} />
                Trước
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((current) => Math.min(current + 1, totalPages))}
                className="inline-flex items-center gap-2 rounded-2xl border border-[var(--voc-border)] bg-white px-4 py-3 text-sm font-semibold text-[var(--voc-text)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                Tiếp
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <BandProgressPanel bands={bands} />

          {!isAdmin && (
            <div className="rounded-[32px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 text-center shadow-[0_18px_50px_var(--voc-shadow-soft)] sm:p-7">
              <p className="text-sm text-[var(--voc-text-soft)]">
                Kho từ vựng được quản trị viên biên soạn và quản lý chung cho mọi tài khoản. Bạn có thể tra cứu và luyện tập, nhưng chỉ quản trị viên mới thêm/sửa/xoá được từ vựng.
              </p>
            </div>
          )}

          {isAdmin && (
          <div className="rounded-[32px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_18px_50px_var(--voc-shadow-soft)] sm:p-7">
            <SectionHeader
              label={editingVocabularyId ? 'Sửa từ' : 'Từ mới'}
              title={editingVocabularyId ? 'Cập nhật mục từ vựng' : 'Tạo mục từ vựng'}
            />

            <div className="space-y-3">
              <div className="rounded-[24px] border border-[var(--voc-border)] bg-[var(--voc-panel-muted)] p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-[var(--voc-text)]">Tự điền bằng AI</p>
                    <p className="mt-1 text-xs text-[var(--voc-text-soft)]">
                      Gợi ý nghĩa, từ loại, phát âm và ví dụ.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!vocabularyForm.word.trim() || isAnalyzing}
                    onClick={() => {
                      void autofillVocabulary()
                    }}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[var(--voc-border)] bg-white px-4 py-3 text-sm font-semibold text-[var(--voc-text)] transition-all hover:bg-[var(--voc-accent-soft)] hover:text-[var(--voc-accent)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Bot size={15} />
                    {isAnalyzing ? 'Đang chuẩn bị gợi ý...' : 'Tự điền bằng AI'}
                  </button>
                </div>
              </div>

              {lastSuggestion && (
                <div className="rounded-[24px] border border-[var(--voc-border)] bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm font-semibold text-[var(--voc-text)]">
                      Gợi ý đã sẵn sàng — kiểm tra lại trước khi lưu
                    </p>
                    <span className="rounded-full bg-[var(--voc-accent-soft)] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--voc-accent)]">
                      {Math.max(lastSuggestion.examples.length, 0)} ví dụ
                    </span>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    {/* Cột 1: English definition */}
                    <div className="rounded-2xl bg-[var(--voc-panel-muted)] p-3">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--voc-text-soft)]">
                        Định nghĩa tiếng Anh
                      </p>
                      <p className="mt-2 text-sm text-[var(--voc-text)]">
                        {lastSuggestion.englishDefinition || 'Định nghĩa đang được chuẩn bị.'}
                      </p>
                    </div>

                    {/* Cột 2: Các lựa chọn nghĩa (Chỉ hiển thị nếu có phần tử) */}
                    {lastSuggestion.meaningCandidates && lastSuggestion.meaningCandidates.length > 0 ? (
                      <div className="rounded-2xl bg-[var(--voc-panel-muted)] p-3">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--voc-text-soft)]">
                          Các lựa chọn nghĩa
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {lastSuggestion.meaningCandidates.map((candidate) => (
                            <span
                              key={candidate}
                              className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[var(--voc-text)]"
                            >
                              {candidate}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : (
                      /* Ô trống dự phòng nếu không có dữ liệu để giữ nguyên layout 3 cột */
                      <div className="rounded-2xl bg-[var(--voc-panel-muted)] p-3 opacity-50">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--voc-text-soft)]">
                          Các lựa chọn nghĩa
                        </p>
                        <p className="mt-2 text-xs text-[var(--voc-text-soft)]">Không có lựa chọn nào.</p>
                      </div>
                    )}

                    {/* Cột 3: Họ từ */}
                    <div className="rounded-2xl bg-[var(--voc-panel-muted)] p-3">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--voc-text-soft)]">
                        Họ từ
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {lastSuggestion.relatedForms && lastSuggestion.relatedForms.length > 0 ? (
                          lastSuggestion.relatedForms.map((form) => (
                            <span
                              key={`${form.word}-${form.partOfSpeech}`}
                              className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[var(--voc-text)]"
                            >
                              {form.word} · {form.partOfSpeech}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-[var(--voc-text-soft)]">Chưa có dạng từ khác.</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {[
                { key: 'word', label: 'Từ', placeholder: 'ví dụ: compelling hoặc hấp dẫn' },
                { key: 'meaning', label: 'Nghĩa', placeholder: 'Nghĩa tiếng Việt' },
                { key: 'partOfSpeech', label: 'Từ loại', placeholder: 'noun / verb / adjective' },
                { key: 'pronunciation', label: 'Phát âm', placeholder: '/kəmˈpel.ɪŋ/' },
              ].map((field) => (
                <div key={field.key}>
                  <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--voc-text-soft)]">
                    {field.label}
                  </label>
                  <input
                    value={vocabularyForm[field.key as keyof VocabularyFormState] as string}
                    onChange={(event) =>
                      setVocabularyForm((current) => ({
                        ...current,
                        [field.key]: event.target.value,
                      }))
                    }
                    placeholder={field.placeholder}
                    className="w-full rounded-2xl border border-[var(--voc-border)] bg-white px-4 py-3.5 text-sm outline-none transition-all focus:border-[var(--voc-accent)] focus:ring-4 focus:ring-[var(--voc-accent)]/10"
                  />
                </div>
              ))}

              <div className="grid gap-3 sm:grid-cols-2">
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
                  placeholder="ví dụ: IELTS 7.0 hoặc tùy chỉnh"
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
                  placeholder="ví dụ: Business hoặc tùy chỉnh"
                />
              </div>

              <div className="pt-2">
                <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--voc-text-soft)]">
                  Câu ví dụ
                </p>
                <ExampleEditor
                  examples={vocabularyForm.examples}
                  onChange={(examples) => setVocabularyForm((current) => ({ ...current, examples }))}
                  onAddExample={addExample}
                />
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  disabled={!canSubmitVocabulary || isSaving}
                  onClick={() => {
                    void submitVocabulary()
                  }}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[linear-gradient(135deg,var(--voc-accent)_0%,var(--voc-accent-strong)_100%)] px-5 py-3.5 text-sm font-bold text-white shadow-[0_14px_28px_var(--voc-shadow-soft)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Save size={15} />
                  {isSaving ? 'Đang lưu...' : editingVocabularyId ? 'Cập nhật từ' : 'Tạo từ'}
                </button>
                <button
                  type="button"
                  onClick={resetVocabularyForm}
                  className="rounded-2xl border border-[var(--voc-border)] bg-white px-5 py-3.5 text-sm font-semibold text-[var(--voc-text)]"
                >
                  Đặt lại form
                </button>
              </div>
            </div>
          </div>
          )}
        </div>
      </section>
    </MainLayout>
  )
}
