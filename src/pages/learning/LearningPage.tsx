import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRightLeft, ArrowRight, CheckCircle2, Clock3, Flame, Layers, Play, Trash2 } from 'lucide-react'
import MainLayout from '../../layouts/MainLayout'
import { useAuth } from '../../hooks/useAuth'
import { learningApi } from '../../api/learningApi'
import { vocabApi } from '../../api/vocabApi'
import type { LearningDirection, LearningProgressResponse, LearningSessionSummary } from '../../types/learning'
import type { Band, Topic } from '../../types/vocabulary'

const directionLabels: Record<LearningDirection, string> = {
  en_to_vi: 'Anh → Việt',
  vi_to_en: 'Việt → Anh',
}

const modeLabels: Record<'mixed' | 'band' | 'topic', string> = {
  mixed: 'Tất cả từ',
  band: 'Theo band',
  topic: 'Theo chủ đề',
}

export default function LearningPage() {
  const navigate = useNavigate()
  const { isAuthenticated } = useAuth()
  const [bands, setBands] = useState<Band[]>([])
  const [topics, setTopics] = useState<Topic[]>([])
  const [progress, setProgress] = useState<LearningProgressResponse | null>(null)
  const [history, setHistory] = useState<LearningSessionSummary[]>([])
  const [selectedSessionIds, setSelectedSessionIds] = useState<Set<number>>(new Set())
  const [isDeletingHistory, setIsDeletingHistory] = useState(false)
  const [mode, setMode] = useState<'mixed' | 'band' | 'topic'>('mixed')
  const [direction, setDirection] = useState<LearningDirection>('en_to_vi')
  const [bandId, setBandId] = useState<number | ''>('')
  const [topicId, setTopicId] = useState<number | ''>('')
  const [itemCount, setItemCount] = useState(10)
  const [isHistoryLoading, setIsHistoryLoading] = useState(true)
  const [isStarting, setIsStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/auth', { replace: true })
    }
  }, [isAuthenticated, navigate])

  useEffect(() => {
    const loadData = async () => {
      setIsHistoryLoading(true)
      setError(null)

      const historyTask = learningApi
        .getSessions()
        .then(setHistory)
        .catch(() => {
          setError('Không thể tải các phiên ôn tập gần đây.')
        })
        .finally(() => setIsHistoryLoading(false))

      const [progressResult, bandsResult, topicsResult] = await Promise.allSettled([
        learningApi.getProgress(),
        vocabApi.getBands('', 1, 100),
        vocabApi.getTopics('', 1, 100),
      ])

      if (progressResult.status === 'fulfilled') setProgress(progressResult.value)
      if (bandsResult.status === 'fulfilled') setBands(bandsResult.value.items)
      if (topicsResult.status === 'fulfilled') setTopics(topicsResult.value.items)

      await historyTask
    }

    void loadData()
  }, [])

  const startSession = async () => {
    setIsStarting(true)
    setError(null)

    try {
      const response = await learningApi.startSession({
        mode,
        direction,
        bandId: mode === 'band' && bandId !== '' ? bandId : undefined,
        topicId: mode === 'topic' && topicId !== '' ? topicId : undefined,
        itemCount,
      })

      navigate(`/learning/review/${response.session.id}`)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không thể bắt đầu phiên ôn tập lúc này.'
      setError(message)
    } finally {
      setIsStarting(false)
    }
  }

  const startDisabled = isStarting || (mode === 'band' && bandId === '') || (mode === 'topic' && topicId === '')

  const toggleHistorySession = (sessionId: number) => {
    setSelectedSessionIds((current) => {
      const next = new Set(current)
      if (next.has(sessionId)) next.delete(sessionId)
      else next.add(sessionId)
      return next
    })
  }

  const deleteSelectedHistory = async () => {
    const sessionIds = [...selectedSessionIds]
    if (
      sessionIds.length === 0 ||
      !window.confirm(`Xóa ${sessionIds.length} phiên ôn tập đã chọn? Thao tác này không thể hoàn tác.`)
    ) {
      return
    }

    setIsDeletingHistory(true)
    setError(null)
    try {
      await learningApi.deleteSessions(sessionIds)
      setHistory(await learningApi.getSessions())
      setSelectedSessionIds(new Set())
      try {
        setProgress(await learningApi.getProgress())
      } catch {
        setError('Các phiên đã chọn đã được xóa, nhưng thống kê tiến độ chưa thể tải lại.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa lịch sử ôn tập lúc này.')
    } finally {
      setIsDeletingHistory(false)
    }
  }

  return (
    <MainLayout
      eyebrow="Ôn tập"
      title="Ôn tập từ vựng"
      description="Chọn nhanh phạm vi, chiều trả lời và số thẻ. Mặc định 10 thẻ Anh → Việt trên toàn bộ sổ từ."
      actionSlot={
        <button type="button" onClick={() => void startSession()} disabled={startDisabled} className="btn">
          <Play />
          {isStarting ? 'Đang chuẩn bị…' : `Bắt đầu ${itemCount} thẻ`}
        </button>
      }
    >
      {error && (
        <div className="mt-5 rounded border border-[var(--voc-bad)] bg-[var(--voc-bad-soft)] px-4 py-3 text-[13px] text-[var(--voc-bad)]">
          {error}
        </div>
      )}

      {((progress?.overview.totalSessions ?? 0) > 0 || (progress?.overview.totalReviews ?? 0) > 0) && (
      <div className="stat-strip mt-6">
        <div className="stat">
          <p className="stat__label">Phiên đã học</p>
          <p className="stat__value">{progress?.overview.totalSessions ?? 0}</p>
        </div>
        <div className="stat">
          <p className="stat__label">Lượt trả lời</p>
          <p className="stat__value">{progress?.overview.totalReviews ?? 0}</p>
        </div>
        <div className="stat">
          <p className="stat__label">Thành thạo TB</p>
          <p className="stat__value">{progress?.overview.averageMasteryScore ?? 0}%</p>
        </div>
        <div className="stat">
          <p className="stat__label">Chuỗi tốt nhất</p>
          <p className="stat__value">{progress?.overview.bestAnswerStreak ?? 0}</p>
        </div>
      </div>
      )}

      <section className="page-section grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
        <div className="panel">
          <div className="panel__head">
            <span className="panel__title">Thiết lập phiên</span>
            <span className="mono-label">3 tuỳ chọn</span>
          </div>
          <div className="panel__body space-y-7">
            <div>
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[13px] font-medium text-[var(--voc-ink)]">Phạm vi</p>
                <span className="mono-label">01</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {(
                  [
                    ['mixed', 'Tất cả từ', <Layers key="mixed" size={14} />],
                    ['band', 'Theo band', null],
                    ['topic', 'Theo chủ đề', null],
                  ] as const
                ).map(([value, label, icon]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setMode(value)}
                    className={`chip${mode === value ? ' is-active' : ''}`}
                  >
                    {icon}
                    {label}
                  </button>
                ))}
              </div>

              {mode === 'band' && (
                <select
                  value={bandId}
                  onChange={(event) => setBandId(event.target.value ? Number(event.target.value) : '')}
                  className="select mt-3"
                >
                  <option value="">Chọn band</option>
                  {bands.map((band) => (
                    <option key={band.id} value={band.id}>
                      {band.name} · {band.vocabularyCount} từ
                    </option>
                  ))}
                </select>
              )}

              {mode === 'topic' && (
                <select
                  value={topicId}
                  onChange={(event) => setTopicId(event.target.value ? Number(event.target.value) : '')}
                  className="select mt-3"
                >
                  <option value="">Chọn chủ đề</option>
                  {topics.map((topic) => (
                    <option key={topic.id} value={topic.id}>
                      {topic.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[13px] font-medium text-[var(--voc-ink)]">Chiều trả lời</p>
                <span className="mono-label">02</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {(
                  [
                    ['en_to_vi', 'Anh → Việt'],
                    ['vi_to_en', 'Việt → Anh'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setDirection(value)}
                    className={`chip${direction === value ? ' is-active' : ''}`}
                  >
                    <ArrowRightLeft size={13} />
                    {label}
                  </button>
                ))}
              </div>
              <p className="mt-2.5 text-[12px] text-[var(--voc-ink-3)]">
                Anh → Việt dễ hơn để duy trì nhịp. Việt → Anh phù hợp khi bạn đã nhớ mặt từ.
              </p>
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[13px] font-medium text-[var(--voc-ink)]">Số thẻ</p>
                <span className="mono-label">03</span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {[8, 10, 12, 20].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setItemCount(count)}
                    className={`chip${itemCount === count ? ' is-active' : ''}`}
                  >
                    {count} thẻ
                  </button>
                ))}
                <span className="ml-auto font-mono text-[11px] text-[var(--voc-ink-3)]">
                  ~{Math.max(2, Math.round(itemCount * 0.4))} phút
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--voc-line)] pt-5">
              <div className="flex flex-wrap gap-1.5">
                <span className="badge">{modeLabels[mode]}</span>
                <span className="badge">{directionLabels[direction]}</span>
                <span className="badge">{itemCount} thẻ</span>
              </div>
              <button type="button" onClick={() => void startSession()} disabled={startDisabled} className="btn btn--primary">
                <Play />
                Bắt đầu
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          {((progress?.overview.totalSessions ?? 0) > 0 || (progress?.overview.totalReviews ?? 0) > 0) && (
          <div className="panel">
            <div className="panel__head">
              <span className="panel__title">Tiến độ</span>
              <span className="mono-label">Tổng</span>
            </div>
            <div className="panel__body">
              <div className="grid grid-cols-3 divide-x divide-[var(--voc-line)]">
                {[
                  ['Chuỗi ngày', String(progress?.overview.currentStudyStreakDays ?? 0)],
                  ['Đã thành thạo', String(progress?.overview.masteredWords ?? 0)],
                  ['Đang học', String(progress?.overview.wordsInProgress ?? 0)],
                ].map(([label, value]) => (
                  <div key={label} className="px-3 first:pl-0 last:pr-0">
                    <p className="font-display text-[22px] font-semibold leading-none tracking-[-0.04em]">{value}</p>
                    <p className="mt-1.5 text-[10.5px] leading-4 text-[var(--voc-ink-3)]">{label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
          )}

          <div className="panel">
            <div className="panel__head">
              <span className="panel__title">Phiên gần đây</span>
              {history.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedSessionIds(
                        selectedSessionIds.size === history.length
                          ? new Set()
                          : new Set(history.map((item) => item.id))
                      )
                    }
                    className="btn btn--ghost btn--sm"
                  >
                    {selectedSessionIds.size === history.length ? 'Bỏ chọn' : 'Chọn hết'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteSelectedHistory()}
                    disabled={selectedSessionIds.size === 0 || isDeletingHistory}
                    className="btn btn--danger btn--sm"
                  >
                    <Trash2 />
                    {selectedSessionIds.size > 0 ? `Xoá ${selectedSessionIds.size}` : 'Xoá'}
                  </button>
                </div>
              )}
            </div>

            {isHistoryLoading ? (
              <p className="px-5 py-6 text-[13px] text-[var(--voc-ink-3)]">Đang tải…</p>
            ) : history.length > 0 ? (
              <div className="list">
                {history.slice(0, 8).map((session) => (
                  <div key={session.id} className="flex items-center gap-2.5 border-b border-[var(--voc-line)] px-4 py-2.5 last:border-b-0">
                    <input
                      type="checkbox"
                      checked={selectedSessionIds.has(session.id)}
                      onChange={() => toggleHistorySession(session.id)}
                      aria-label={`Chọn phiên ${session.id}`}
                      className="h-3.5 w-3.5 shrink-0 accent-[var(--voc-accent)]"
                    />
                    <button
                      type="button"
                      onClick={() => navigate(`/learning/review/${session.id}`)}
                      className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[12.5px] font-medium text-[var(--voc-ink)]">
                          #{session.id} · {directionLabels[session.direction]}
                        </span>
                        <span className="block font-mono text-[10px] text-[var(--voc-ink-3)]">
                          {session.completedItems}/{session.totalItems} thẻ
                        </span>
                      </span>
                      {session.status === 'Completed' ? (
                        <CheckCircle2 size={14} className="shrink-0 text-[var(--voc-good)]" />
                      ) : (
                        <Clock3 size={14} className="shrink-0 text-[var(--voc-warn)]" />
                      )}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty py-10">
                <Flame size={18} />
                <p className="empty__title">Chưa có phiên nào</p>
                <p className="empty__text">Bắt đầu phiên đầu tiên ở khung bên trái.</p>
              </div>
            )}

            {history.length > 8 && (
              <div className="panel__foot">
                <button type="button" onClick={() => navigate('/home')} className="btn btn--ghost btn--sm">
                  Xem tổng quan
                  <ArrowRight />
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
    </MainLayout>
  )
}
