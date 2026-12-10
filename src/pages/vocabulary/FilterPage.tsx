import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Layers3, ListFilter, Loader2, Search, Sparkles, X } from 'lucide-react'
import MainLayout from '../../layouts/MainLayout'
import { vocabApi } from '../../api/vocabApi'
import type { Band, Topic } from '../../types/vocabulary'
import {
  parseVocabularyFilters,
  sanitizeVocabularyFilters,
  serializeVocabularyFilters,
  type VocabularyFilterState,
} from './vocabularyFilterParams'

const POS_OPTIONS = ['noun', 'verb', 'adjective', 'adverb', 'phrase']

type LoadState = 'loading' | 'ready' | 'error'

export default function FilterPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  // docs/report/2026-08-30-vocabulary-basic-advanced-filter-plan.md (3.2.D,
  // 4.3): hydrate the draft from whatever is currently applied on
  // /vocabulary, instead of always starting from an empty form - opening
  // "advanced" from an already-filtered page used to throw the existing
  // selection away.
  const initialFilters = useMemo(() => parseVocabularyFilters(searchParams), [searchParams])

  const [bands, setBands] = useState<Band[]>([])
  const [topics, setTopics] = useState<Topic[]>([])
  const [loadState, setLoadState] = useState<LoadState>('loading')

  const [searchText, setSearchText] = useState(initialFilters.search)
  const [selectedBandIds, setSelectedBandIds] = useState<number[]>(initialFilters.bandIds)
  const [selectedTopicIds, setSelectedTopicIds] = useState<number[]>(initialFilters.topicIds)
  const [selectedPos, setSelectedPos] = useState<string[]>(initialFilters.partsOfSpeech)
  const [bandQuery, setBandQuery] = useState('')
  const [topicQuery, setTopicQuery] = useState('')

  const [previewCount, setPreviewCount] = useState<number | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState(false)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setLoadState('loading')
      try {
        const [bandsList, topicsList] = await Promise.all([vocabApi.getAllBands(), vocabApi.getAllTopics()])
        if (cancelled) return
        setBands(bandsList)
        setTopics(topicsList)
        setLoadState('ready')
      } catch {
        if (!cancelled) setLoadState('error')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const draftFilters: VocabularyFilterState = useMemo(
    () => sanitizeVocabularyFilters({ search: searchText, bandIds: selectedBandIds, topicIds: selectedTopicIds, partsOfSpeech: selectedPos }),
    [searchText, selectedBandIds, selectedTopicIds, selectedPos]
  )

  // Debounced, cancelable preview - re-runs whenever the draft changes so
  // the count shown always matches the current selection rather than a
  // stale response from a previous, since-changed draft (report 4.3).
  useEffect(() => {
    let cancelled = false
    const timer = window.setTimeout(() => {
      void (async () => {
        if (cancelled) return
        setPreviewLoading(true)
        setPreviewError(false)
        try {
          const query = serializeVocabularyFilters(draftFilters)
          const response = await vocabApi.getVocabulary({
            search: query.get('search') ?? undefined,
            bands: query.get('bands') ?? undefined,
            topics: query.get('topics') ?? undefined,
            pos: query.get('pos') ?? undefined,
            page: 1,
            pageSize: 1,
          })
          if (cancelled) return
          setPreviewCount(response.totalItems)
        } catch {
          if (!cancelled) setPreviewError(true)
        } finally {
          if (!cancelled) setPreviewLoading(false)
        }
      })()
    }, 350)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [draftFilters])

  const toggle = (list: number[], setList: (v: number[]) => void, id: number) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id])
  }

  const togglePos = (pos: string) => {
    setSelectedPos((current) => (current.includes(pos) ? current.filter((p) => p !== pos) : [...current, pos]))
  }

  const clearAll = () => {
    setSearchText('')
    setSelectedBandIds([])
    setSelectedTopicIds([])
    setSelectedPos([])
  }

  const applyAndReturn = () => {
    navigate(`/vocabulary?${serializeVocabularyFilters(draftFilters).toString()}`)
  }

  const cancelAndReturn = () => {
    navigate(`/vocabulary?${searchParams.toString()}`)
  }

  const activeCount = draftFilters.bandIds.length + draftFilters.topicIds.length + draftFilters.partsOfSpeech.length

  const hero = (
    <div className="rounded-[28px] bg-[linear-gradient(135deg,var(--voc-accent-strong)_0%,var(--voc-accent)_55%,var(--voc-accent-bright)_100%)] p-6 text-white shadow-[0_22px_44px_rgba(134,16,39,0.2)]">
      <div className="inline-flex items-center gap-2 rounded-full border border-white/14 bg-white/10 px-4 py-2 backdrop-blur-md">
        <ListFilter size={14} />
        <span className="text-[11px] font-semibold uppercase tracking-[0.24em] text-white/85">Bộ lọc nâng cao</span>
      </div>
      <h2 className="mt-5 text-[28px] font-black leading-tight tracking-[-0.05em]" style={{ fontFamily: "'Montserrat', sans-serif" }}>
        Kết hợp nhiều điều kiện cùng lúc.
      </h2>
      <p className="mt-2 text-sm text-white/85">Chọn nhiều band, chủ đề và từ loại cùng lúc.</p>
    </div>
  )

  return (
    <MainLayout
      eyebrow="Bộ lọc"
      title="Bộ lọc nâng cao"
      description="Xem trước số kết quả trước khi áp dụng."
      hero={hero}
      actionSlot={
        <button
          type="button"
          onClick={cancelAndReturn}
          className="inline-flex items-center gap-2 rounded-2xl border border-[var(--voc-border)] bg-[var(--voc-panel)] px-4 py-3 text-sm font-bold text-[var(--voc-text)] shadow-[0_10px_24px_var(--voc-shadow-soft)]"
        >
          <ArrowLeft size={16} />
          Quay lại
        </button>
      }
    >
      {loadState === 'loading' && (
        <div className="flex items-center justify-center gap-3 rounded-[28px] border border-dashed border-[var(--voc-border)] bg-[var(--voc-panel)] px-5 py-16 text-sm text-[var(--voc-text-soft)]">
          <Loader2 size={18} className="animate-spin" />
          Đang tải band và chủ đề...
        </div>
      )}

      {loadState === 'error' && (
        <div className="rounded-[28px] border border-red-200 bg-red-50/60 px-6 py-10 text-center text-sm text-red-800">
          Không thể tải danh sách band/chủ đề. Vui lòng thử lại.
        </div>
      )}

      {loadState === 'ready' && (
        <div className="space-y-6">
          <div className="rounded-[30px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_18px_50px_var(--voc-shadow-soft)] sm:p-7">
            <div className="flex items-center rounded-2xl border border-[var(--voc-border)] bg-white px-4">
              <Search size={16} className="text-[var(--voc-text-soft)]" />
              <input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Tìm kiếm tự do trong từ hoặc nghĩa"
                className="w-full bg-transparent px-3 py-3.5 text-sm outline-none"
              />
            </div>

            <div className="mt-5">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--voc-text-soft)]">Từ loại</p>
              <div className="flex flex-wrap gap-2">
                {POS_OPTIONS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => togglePos(p)}
                    className={`rounded-full px-3.5 py-2 text-sm font-semibold transition-colors ${
                      selectedPos.includes(p)
                        ? 'bg-[var(--voc-accent)] text-white'
                        : 'bg-[var(--voc-panel-muted)] text-[var(--voc-text)] hover:bg-[var(--voc-accent-soft)]'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <PickerCard
              icon={<Layers3 size={16} />}
              label="Band"
              query={bandQuery}
              onQueryChange={setBandQuery}
              items={bands}
              selectedIds={selectedBandIds}
              onToggle={(id) => toggle(selectedBandIds, setSelectedBandIds, id)}
              onClear={() => setSelectedBandIds([])}
              emptyText="Không tìm thấy band phù hợp."
            />
            <PickerCard
              icon={<Sparkles size={16} />}
              label="Chủ đề"
              query={topicQuery}
              onQueryChange={setTopicQuery}
              items={topics}
              selectedIds={selectedTopicIds}
              onToggle={(id) => toggle(selectedTopicIds, setSelectedTopicIds, id)}
              onClear={() => setSelectedTopicIds([])}
              emptyText="Không tìm thấy chủ đề phù hợp."
            />
          </div>

          <div className="sticky bottom-4 flex flex-wrap items-center gap-3 rounded-[24px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-4 shadow-[0_18px_50px_var(--voc-shadow-soft)]">
            <div className="flex items-center gap-2 rounded-2xl bg-[var(--voc-panel-muted)] px-4 py-2.5 text-sm font-semibold text-[var(--voc-text)]">
              {previewLoading ? (
                <Loader2 size={15} className="animate-spin text-[var(--voc-text-soft)]" />
              ) : previewError ? (
                <span className="text-red-600">Không xem trước được</span>
              ) : (
                <>
                  <CheckCircle2 size={15} className="text-[var(--voc-accent)]" />
                  {previewCount?.toLocaleString() ?? '—'} kết quả
                </>
              )}
            </div>
            {activeCount > 0 && (
              <span className="rounded-full bg-[var(--voc-accent-soft)] px-3 py-1.5 text-xs font-bold text-[var(--voc-accent)]">
                {activeCount} điều kiện
              </span>
            )}
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={clearAll}
                className="rounded-2xl border border-[var(--voc-border)] bg-white px-4 py-3 text-sm font-semibold text-[var(--voc-text)]"
              >
                Xoá hết
              </button>
              <button
                type="button"
                onClick={cancelAndReturn}
                className="rounded-2xl border border-[var(--voc-border)] bg-white px-4 py-3 text-sm font-semibold text-[var(--voc-text)]"
              >
                Huỷ
              </button>
              <button
                type="button"
                onClick={applyAndReturn}
                className="rounded-2xl bg-[linear-gradient(135deg,var(--voc-accent)_0%,var(--voc-accent-strong)_100%)] px-5 py-3 text-sm font-bold text-white shadow-[0_14px_28px_var(--voc-shadow-soft)]"
              >
                Áp dụng bộ lọc
              </button>
            </div>
          </div>
        </div>
      )}
    </MainLayout>
  )
}

function PickerCard({
  icon,
  label,
  query,
  onQueryChange,
  items,
  selectedIds,
  onToggle,
  onClear,
  emptyText,
}: {
  icon: React.ReactNode
  label: string
  query: string
  onQueryChange: (value: string) => void
  items: { id: number; name: string }[]
  selectedIds: number[]
  onToggle: (id: number) => void
  onClear: () => void
  emptyText: string
}) {
  const filtered = items.filter((item) => item.name.toLowerCase().includes(query.toLowerCase()))

  return (
    <div className="rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_18px_50px_var(--voc-shadow-soft)]">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="rounded-xl bg-[var(--voc-surface-strong)] p-2 text-[var(--voc-accent)]">{icon}</span>
          <p className="text-sm font-bold text-[var(--voc-text)]">{label}</p>
          {selectedIds.length > 0 && (
            <span className="rounded-full bg-[var(--voc-accent-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--voc-accent)]">
              {selectedIds.length}
            </span>
          )}
        </div>
        {selectedIds.length > 0 && (
          <button type="button" onClick={onClear} className="text-xs font-semibold text-[var(--voc-accent)] underline underline-offset-2">
            Xoá
          </button>
        )}
      </div>

      <input
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder={`Tìm ${label.toLowerCase()}...`}
        className="mt-3 w-full rounded-xl border border-[var(--voc-border)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--voc-accent)]"
      />

      <div className="mt-3 max-h-52 space-y-1 overflow-y-auto">
        {filtered.length === 0 ? (
          <p className="px-2 py-4 text-center text-sm text-[var(--voc-text-soft)]">{emptyText}</p>
        ) : (
          filtered.map((item) => {
            const isSelected = selectedIds.includes(item.id)
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onToggle(item.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition-colors ${
                  isSelected ? 'bg-[var(--voc-accent-soft)] text-[var(--voc-accent)] font-semibold' : 'text-[var(--voc-text)] hover:bg-[var(--voc-panel-muted)]'
                }`}
              >
                {item.name}
                {isSelected && <X size={14} />}
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}
