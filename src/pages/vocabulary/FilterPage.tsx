import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Layers3, Loader2, Search, Sparkles, X } from 'lucide-react'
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

  const activeCount =
    draftFilters.bandIds.length + draftFilters.topicIds.length + draftFilters.partsOfSpeech.length

  return (
    <MainLayout
      eyebrow="Sổ từ"
      title="Bộ lọc nâng cao"
      description="Kết hợp nhiều điều kiện cùng lúc. Số kết quả được xem trước trước khi áp dụng."
      actionSlot={
        <button type="button" onClick={cancelAndReturn} className="btn">
          <ArrowLeft />
          Quay lại sổ từ
        </button>
      }
    >
      {loadState === 'loading' && (
        <div className="empty panel mt-6">
          <Loader2 size={20} className="animate-spin" />
          <p className="empty__title">Đang tải bộ lọc…</p>
        </div>
      )}

      {loadState === 'error' && (
        <div className="mt-6 border border-[var(--voc-bad)] bg-[var(--voc-bad-soft)] px-5 py-6 text-[13px] text-[var(--voc-bad)]">
          Không tải được danh sách band và chủ đề. Thử tải lại trang.
        </div>
      )}

      {loadState === 'ready' && (
        <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_320px]">
          <div className="min-w-0 space-y-4">
            <div className="panel">
              <div className="panel__head">
                <span className="panel__title">Tìm kiếm</span>
              </div>
              <div className="panel__body space-y-5">
                <div className="relative">
                  <Search
                    size={15}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--voc-ink-3)]"
                  />
                  <input
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Tìm trong từ hoặc nghĩa…"
                    className="input pl-9"
                  />
                </div>

                <div>
                  <p className="field__label">Từ loại</p>
                  <div className="flex flex-wrap gap-1.5">
                    {POS_OPTIONS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => togglePos(p)}
                        className={`chip${selectedPos.includes(p) ? ' is-active' : ''}`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <PickerCard
                icon={<Layers3 size={15} />}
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
                icon={<Sparkles size={15} />}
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
          </div>

          <aside className="panel min-w-0 self-start lg:sticky lg:top-20">
            <div className="panel__head">
              <span className="panel__title">Xem trước</span>
              {activeCount > 0 && <span className="badge badge--accent">{activeCount} điều kiện</span>}
            </div>
            <div className="panel__body">
              <div className="flex items-baseline gap-2">
                {previewLoading ? (
                  <Loader2 size={18} className="animate-spin text-[var(--voc-ink-3)]" />
                ) : previewError ? (
                  <span className="text-[13px] text-[var(--voc-bad)]">Không xem trước được</span>
                ) : (
                  <>
                    <span className="font-display text-[34px] font-semibold leading-none tracking-[-0.04em] text-[var(--voc-ink)]">
                      {previewCount?.toLocaleString('vi-VN') ?? '—'}
                    </span>
                    <span className="text-[12.5px] text-[var(--voc-ink-3)]">kết quả</span>
                  </>
                )}
              </div>
              {previewCount === 0 && !previewLoading && !previewError && (
                <p className="mt-3 flex items-start gap-1.5 text-[12px] leading-5 text-[var(--voc-ink-3)]">
                  <CheckCircle2 size={13} className="mt-0.5 shrink-0" />
                  Không có từ nào khớp. Bỏ bớt điều kiện để xem lại.
                </p>
              )}

              <div className="mt-5 space-y-2">
                <button type="button" onClick={applyAndReturn} className="btn btn--primary w-full">
                  Áp dụng bộ lọc
                </button>
                <button type="button" onClick={clearAll} className="btn w-full">
                  Xoá hết điều kiện
                </button>
                <button type="button" onClick={cancelAndReturn} className="btn btn--ghost w-full">
                  Huỷ
                </button>
              </div>
            </div>
          </aside>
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
    <div className="panel min-w-0">
      <div className="panel__head">
        <span className="panel__title flex items-center gap-1.5">
          <span className="text-[var(--voc-ink-3)]">{icon}</span>
          {label}
        </span>
        {selectedIds.length > 0 && (
          <button type="button" onClick={onClear} className="btn btn--ghost btn--sm">
            Xoá ({selectedIds.length})
          </button>
        )}
      </div>
      <div className="panel__body">
        <input
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={`Tìm ${label.toLowerCase()}…`}
          className="input min-w-0"
        />

        <div className="mt-3 max-h-56 overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="px-2 py-6 text-center text-[12.5px] text-[var(--voc-ink-3)]">{emptyText}</p>
          ) : (
            <div className="list">
              {filtered.map((item) => {
                const isSelected = selectedIds.includes(item.id)
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onToggle(item.id)}
                    className="flex w-full items-center justify-between gap-3 border-b border-[var(--voc-line)] px-1 py-2 text-left text-[13px] last:border-b-0"
                    style={{
                      color: isSelected ? 'var(--voc-ink)' : 'var(--voc-ink-2)',
                      fontWeight: isSelected ? 500 : 400,
                    }}
                  >
                    <span className="min-w-0 truncate">{item.name}</span>
                    <span
                      className="flex h-4 w-4 shrink-0 items-center justify-center border"
                      style={{
                        borderColor: isSelected ? 'var(--voc-accent)' : 'var(--voc-line-strong)',
                        background: isSelected ? 'var(--voc-accent)' : 'transparent',
                      }}
                    >
                      {isSelected && <X size={11} color="var(--voc-on-accent)" />}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
