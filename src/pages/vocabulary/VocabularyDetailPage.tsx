import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ChevronLeft, ChevronRight, Sparkles, Volume2 } from 'lucide-react'
import MainLayout from '../../layouts/MainLayout'
import { useAuth } from '../../hooks/useAuth'
import { vocabApi } from '../../api/vocabApi'
import type { Band, Topic, VocabularyAiSuggestion, VocabularyItem } from '../../types/vocabulary'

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

function BandDistribution({ bands }: { bands: Band[] }) {
  const maxCount = Math.max(...bands.map((band) => band.vocabularyCount), 1)

  return (
    <div className="panel">
      <div className="panel__head">
        <span className="panel__title">Phân bố theo band</span>
        <span className="mono-label">{bands.length} band</span>
      </div>
      <div className="panel__body space-y-1">
        {bands.map((band) => {
          const width = `${Math.max((band.vocabularyCount / maxCount) * 100, band.vocabularyCount > 0 ? 6 : 0)}%`
          return (
            <div key={band.id} className="py-2">
              <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <span className="truncate text-[12.5px] font-medium text-[var(--voc-ink)]">{band.name}</span>
                <span className="shrink-0 font-mono text-[10.5px] text-[var(--voc-ink-3)]">
                  {band.vocabularyCount}
                </span>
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

export default function VocabularyDetailPage() {
  const navigate = useNavigate()
  const { id } = useParams()
  const { isAuthenticated } = useAuth()

  const [item, setItem] = useState<VocabularyItem | null>(null)
  const [relatedItems, setRelatedItems] = useState<VocabularyItem[]>([])
  const [bands, setBands] = useState<Band[]>([])
  const [topics, setTopics] = useState<Topic[]>([])
  const [aiInsight, setAiInsight] = useState<VocabularyAiSuggestion | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeCardIndex, setActiveCardIndex] = useState(0)
  const [isMeaningVisible, setIsMeaningVisible] = useState(false)
  const [lastItemId, setLastItemId] = useState<number | undefined>(undefined)

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/auth', { replace: true })
    }
  }, [isAuthenticated, navigate])

  useEffect(() => {
    if (!id) {
      navigate('/vocabulary', { replace: true })
      return
    }

    void (async () => {
      setIsLoading(true)
      setError(null)

      try {
        const detail = await vocabApi.getVocabularyById(Number(id))
        const [bandsList, topicsList, relatedResponse] = await Promise.all([
          vocabApi.getAllBands(),
          vocabApi.getAllTopics(),
          vocabApi.getVocabulary({
            page: 1,
            pageSize: 12,
            bands: String(detail.bandId),
          }),
        ])

        setItem(detail)
        setBands(bandsList)
        setTopics(topicsList)
        setRelatedItems(
          [detail, ...relatedResponse.items.filter((candidate) => candidate.id !== detail.id)].slice(0, 8)
        )

        try {
          const suggestion = await vocabApi.suggestVocabulary({ word: detail.word })
          setAiInsight(suggestion)
        } catch {
          setAiInsight(null)
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Không tải được chi tiết từ.'
        setError(message)
      } finally {
        setIsLoading(false)
      }
    })()
  }, [id, navigate])

  const activeCard = relatedItems[activeCardIndex] ?? item
  const currentTopic = useMemo(
    () => topics.find((topic) => topic.id === item?.topicId) ?? null,
    [item?.topicId, topics]
  )

  if (item?.id !== lastItemId) {
    setLastItemId(item?.id)
    setActiveCardIndex(0)
    setIsMeaningVisible(false)
  }

  return (
    <MainLayout
      eyebrow="Sổ từ"
      title={item ? item.word : 'Chi tiết từ'}
      description={item ? `${item.partOfSpeech || 'Từ vựng'} · ${item.bandName} · ${item.topicName}` : 'Đang tải từ…'}
      actionSlot={
        <button type="button" onClick={() => navigate('/vocabulary')} className="btn">
          <ArrowLeft />
          Về sổ từ
        </button>
      }
    >
      {error && (
        <div className="mt-5 border border-[var(--voc-bad)] bg-[var(--voc-bad-soft)] px-4 py-3 text-[13px] text-[var(--voc-bad)]">
          {error}
        </div>
      )}

      {isLoading || !item ? (
        <div className="empty panel mt-6 py-20">
          <p className="empty__title">Đang tải…</p>
        </div>
      ) : (
        <section className="mt-6 grid gap-4 xl:grid-cols-[1.55fr_1fr]">
          <div className="space-y-4">
            <div className="panel">
              <div className="grid gap-0 sm:grid-cols-[1.1fr_0.9fr]">
                <div className="border-b border-[var(--voc-line)] p-6 sm:border-b-0 sm:border-r">
                  <p className="mono-label">Định nghĩa</p>
                  <div className="mt-3 flex items-start gap-3">
                    <h2 className="font-display text-[clamp(2rem,4vw,2.9rem)] font-semibold leading-none tracking-[-0.04em] text-[var(--voc-ink)]">
                      {item.word}
                    </h2>
                    <button
                      type="button"
                      onClick={() => pronounceWord(item.word)}
                      className="btn btn--ghost btn--icon btn--sm mt-1"
                      aria-label="Nghe phát âm"
                    >
                      <Volume2 />
                    </button>
                  </div>
                  <p className="mt-2 font-mono text-[12px] text-[var(--voc-ink-3)]">
                    {item.pronunciation || 'Chưa có phiên âm'}
                  </p>
                  <p className="mt-5 text-[14px] leading-7 text-[var(--voc-ink)]">{item.meaning}</p>
                  <div className="mt-5 flex flex-wrap gap-1.5">
                    <span className="badge">{item.bandName}</span>
                    <span className="badge">
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: currentTopic?.colorHex ?? 'var(--voc-accent)' }}
                      />
                      {item.topicName}
                    </span>
                    {item.partOfSpeech && <span className="badge">{item.partOfSpeech}</span>}
                  </div>
                </div>

                <div className="p-6">
                  <p className="mono-label">Câu ví dụ</p>
                  <div className="mt-3 space-y-3">
                    {item.examples.length > 0 ? (
                      item.examples.map((example) => (
                        <div key={example.id} className="border-l-2 border-[var(--voc-accent)] pl-3.5">
                          <p className="text-[13.5px] font-medium leading-6 text-[var(--voc-ink)]">
                            {example.englishText}
                          </p>
                          {example.vietnameseMeaning && (
                            <p className="mt-1 text-[12.5px] leading-5 text-[var(--voc-ink-3)]">
                              {example.vietnameseMeaning}
                            </p>
                          )}
                        </div>
                      ))
                    ) : (
                      <p className="text-[13px] text-[var(--voc-ink-3)]">Chưa có câu ví dụ cho từ này.</p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {aiInsight && (
              <div className="panel">
                <div className="panel__head">
                  <span className="panel__title flex items-center gap-1.5">
                    <Sparkles size={14} className="text-[var(--voc-ink-3)]" />
                    Họ từ &amp; gợi ý
                  </span>
                </div>
                <div className="panel__body grid gap-6 sm:grid-cols-2">
                  <div>
                    <p className="mono-label">Nghĩa ưu tiên</p>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {aiInsight.meaningCandidates.length > 0 ? (
                        aiInsight.meaningCandidates.map((candidate) => (
                          <span key={candidate} className="chip">
                            {candidate}
                          </span>
                        ))
                      ) : (
                        <p className="text-[13px] text-[var(--voc-ink-3)]">Chưa có nghĩa xếp hạng.</p>
                      )}
                    </div>

                    <p className="mono-label mt-5">Từ đồng nghĩa</p>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {aiInsight.synonyms.length > 0 ? (
                        aiInsight.synonyms.map((synonym) => (
                          <span key={synonym} className="chip">
                            {synonym}
                          </span>
                        ))
                      ) : (
                        <p className="text-[13px] text-[var(--voc-ink-3)]">Chưa có từ đồng nghĩa.</p>
                      )}
                    </div>
                  </div>

                  <div>
                    <p className="mono-label">Dạng khác</p>
                    <div className="mt-2.5 divide-y divide-[var(--voc-line)]">
                      {aiInsight.relatedForms.length > 0 ? (
                        aiInsight.relatedForms.map((form) => (
                          <div key={`${form.word}-${form.partOfSpeech}`} className="flex items-baseline justify-between gap-3 py-2">
                            <span className="text-[13px] font-medium text-[var(--voc-ink)]">{form.word}</span>
                            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--voc-ink-3)]">
                              {form.partOfSpeech}
                            </span>
                          </div>
                        ))
                      ) : (
                        <p className="py-2 text-[13px] text-[var(--voc-ink-3)]">Chưa có dạng từ khác.</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="panel">
              <div className="panel__head">
                <span className="panel__title">Thẻ nhớ cùng band</span>
                <div className="flex items-center gap-1.5">
                  <span className="mono-label mr-1">
                    {activeCardIndex + 1}/{relatedItems.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCardIndex((current) => (current - 1 + relatedItems.length) % relatedItems.length)
                      setIsMeaningVisible(false)
                    }}
                    className="btn btn--ghost btn--icon btn--sm"
                    aria-label="Thẻ trước"
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCardIndex((current) => (current + 1) % relatedItems.length)
                      setIsMeaningVisible(false)
                    }}
                    className="btn btn--ghost btn--icon btn--sm"
                    aria-label="Thẻ sau"
                  >
                    <ChevronRight />
                  </button>
                </div>
              </div>

              {activeCard && (
                <div className="p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-[clamp(1.8rem,4vw,2.6rem)] font-semibold leading-none tracking-[-0.04em] text-[var(--voc-ink)]">
                        {activeCard.word}
                      </h3>
                      <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--voc-ink-3)]">
                        {activeCard.partOfSpeech || 'Vocabulary'} · {activeCard.bandName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => pronounceWord(activeCard.word)}
                      className="btn btn--ghost btn--icon btn--sm"
                      aria-label="Nghe"
                    >
                      <Volume2 />
                    </button>
                  </div>

                  <div className="mt-6 min-h-[120px] border-t border-[var(--voc-line)] pt-5">
                    {isMeaningVisible ? (
                      <div className="voc-rise">
                        <p className="mono-label">Nghĩa</p>
                        <p className="mt-2 text-[14px] leading-7 text-[var(--voc-ink)]">{activeCard.meaning}</p>
                        {activeCard.examples[0]?.englishText && (
                          <p className="mt-3 border-l-2 border-[var(--voc-accent)] pl-3 text-[13px] italic leading-6 text-[var(--voc-ink-2)]">
                            {activeCard.examples[0].englishText}
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="text-[13px] text-[var(--voc-ink-3)]">Bấm “Hiện nghĩa” để lật thẻ.</p>
                    )}
                  </div>

                  <div className="mt-5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setIsMeaningVisible((current) => !current)}
                      className="btn btn--primary"
                    >
                      {isMeaningVisible ? 'Ẩn nghĩa' : 'Hiện nghĩa'}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/vocabulary/${activeCard.id}`)}
                      className="btn"
                    >
                      Mở từ này
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <BandDistribution bands={bands} />
            <div className="panel">
              <div className="panel__head">
                <span className="panel__title">Ôn từ này</span>
              </div>
              <div className="panel__body">
                <p className="text-[13px] leading-6 text-[var(--voc-ink-2)]">
                  Đưa từ vào một phiên ôn ngắn để bắt đầu ghi nhớ theo mức thành thạo.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/learning')}
                  className="btn btn--primary mt-4 w-full"
                >
                  Mở phiên ôn
                </button>
              </div>
            </div>
          </div>
        </section>
      )}
    </MainLayout>
  )
}
