import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRightLeft,
  CheckCircle2,
  Clock3,
  Flame,
  Hash,
  Layers,
  Play,
  Sparkles,
  Trash2,
} from 'lucide-react'
import MainLayout from '../../layouts/MainLayout'
import { useAuth } from '../../hooks/useAuth'
import { learningApi } from '../../api/learningApi'
import { vocabApi } from '../../api/vocabApi'
import type { LearningDirection, LearningProgressResponse, LearningSessionSummary } from '../../types/learning'
import type { Band, Topic } from '../../types/vocabulary'

function SummaryTile({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-4 rounded-[22px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-5 shadow-[0_12px_28px_var(--voc-shadow-soft)]">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--voc-surface-strong)] text-[var(--voc-accent)]">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-2xl font-black leading-none text-[var(--voc-text)]" style={{ fontFamily: "'Montserrat', sans-serif" }}>
          {value}
        </p>
        <p className="mt-1.5 truncate text-xs text-[var(--voc-text-soft)]">{label}</p>
      </div>
    </div>
  )
}

function StepHeader({ icon, step, title }: { icon: ReactNode; step: number; title: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--voc-accent-soft)] text-[var(--voc-accent)]">
        {icon}
      </span>
      <p className="text-sm font-bold text-[var(--voc-text)]">{title}</p>
      <span className="text-xs text-[var(--voc-text-soft)]">Bước {step}</span>
    </div>
  )
}

function ChoiceCard({
  icon,
  title,
  active,
  onClick,
}: {
  icon: ReactNode
  title: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-[18px] border px-4 py-3.5 text-left transition-all duration-200 hover:-translate-y-0.5"
      style={{
        borderColor: active ? 'rgba(197,30,58,0.35)' : 'var(--voc-border)',
        background: active ? 'rgba(255,241,243,0.9)' : 'var(--voc-panel-muted)',
      }}
    >
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
        style={{
          background: active ? 'var(--voc-accent)' : 'var(--voc-surface-strong)',
          color: active ? '#fff' : 'var(--voc-accent)',
        }}
      >
        {icon}
      </span>
      <span className="text-sm font-semibold text-[var(--voc-text)]">{title}</span>
      {active && <CheckCircle2 size={16} className="ml-auto shrink-0 text-[var(--voc-accent)]" />}
    </button>
  )
}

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
  const [itemCount, setItemCount] = useState(8)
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

      const historyTask = learningApi.getSessions()
        .then(setHistory)
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Không thể tải các phiên ôn tập gần đây.')
        })
        .finally(() => setIsHistoryLoading(false))

      const supportingDataTask = Promise.allSettled([
          learningApi.getProgress(),
          vocabApi.getBands('', 1, 100),
          vocabApi.getTopics('', 1, 100),
        ])

      const [progressResult, bandsResult, topicsResult] = await supportingDataTask
      if (progressResult.status === 'fulfilled') setProgress(progressResult.value)
      if (bandsResult.status === 'fulfilled') setBands(bandsResult.value.items)
      if (topicsResult.status === 'fulfilled') setTopics(topicsResult.value.items)

      if ([progressResult, bandsResult, topicsResult].some((result) => result.status === 'rejected')) {
        setError((current) => current ?? 'Phiên gần đây vẫn khả dụng, nhưng một phần dữ liệu tiến độ chưa tải được.')
      }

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
    if (sessionIds.length === 0 || !window.confirm(`Xóa ${sessionIds.length} phiên ôn tập đã chọn? Thao tác này không thể hoàn tác.`)) {
      return
    }

    setIsDeletingHistory(true)
    setError(null)
    try {
      await learningApi.deleteSessions(sessionIds)
      const historyResponse = await learningApi.getSessions()
      setHistory(historyResponse)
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

  const hero = (
    <div className="rounded-[28px] border border-[var(--voc-border)] bg-[linear-gradient(135deg,var(--voc-accent-strong)_0%,var(--voc-accent)_55%,var(--voc-accent-bright)_100%)] p-6 text-white shadow-[0_22px_44px_rgba(134,16,39,0.2)]">
      <div className="inline-flex items-center gap-2 rounded-full border border-white/14 bg-white/10 px-4 py-2 backdrop-blur-md">
        <Sparkles size={14} />
        <span className="text-[11px] font-semibold uppercase tracking-[0.24em] text-white/85">
          Ôn tập từ vựng
        </span>
      </div>
      <h2
        className="mt-5 text-[28px] font-black leading-tight tracking-[-0.05em]"
        style={{ fontFamily: "'Montserrat', sans-serif" }}
      >
        Ba bước, một phiên ôn tập.
      </h2>
    </div>
  )

  return (
    <MainLayout
      eyebrow="Learning"
      title="Bắt đầu một phiên ôn tập"
      description="Chọn phạm vi, chiều trả lời và số lượng câu."
      hero={hero}
      actionSlot={
        <button
          type="button"
          onClick={() => {
            void startSession()
          }}
          disabled={startDisabled}
          className="inline-flex items-center gap-2 rounded-2xl bg-[linear-gradient(135deg,var(--voc-accent)_0%,var(--voc-accent-strong)_100%)] px-4 py-3 text-sm font-bold text-white shadow-[0_14px_28px_var(--voc-shadow-soft)] transition-all hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-55"
        >
          <Play size={16} />
          {isStarting ? 'Đang chuẩn bị...' : 'Bắt đầu ôn tập'}
        </button>
      }
    >
      {error && (
        <div className="mb-6 rounded-3xl border border-[var(--voc-border)] bg-[var(--voc-accent-soft)] px-5 py-4 text-sm text-[var(--voc-accent)]">
          {error}
        </div>
      )}

      <section className="space-y-6">
        <div className="grid gap-4 md:grid-cols-3">
          <SummaryTile icon={<Layers size={18} />} label="Phiên đã bắt đầu" value={String(progress?.overview.totalSessions ?? 0)} />
          <SummaryTile icon={<Flame size={18} />} label="Chuỗi đúng tốt nhất" value={String(progress?.overview.bestAnswerStreak ?? 0)} />
          <SummaryTile icon={<Sparkles size={18} />} label="Điểm thành thạo TB" value={`${progress?.overview.averageMasteryScore ?? 0}%`} />
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.08fr_0.92fr]">
          <div className="rounded-[30px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_18px_50px_var(--voc-shadow-soft)] sm:p-7">
            <div className="space-y-6">
              <div>
                <StepHeader icon={<Layers size={14} />} step={1} title="Phạm vi ôn tập" />
                <div className="mt-3 grid gap-2.5 md:grid-cols-3">
                  <ChoiceCard icon={<Layers size={16} />} title="Tất cả từ" active={mode === 'mixed'} onClick={() => setMode('mixed')} />
                  <ChoiceCard icon={<Hash size={16} />} title="Theo band" active={mode === 'band'} onClick={() => setMode('band')} />
                  <ChoiceCard icon={<Sparkles size={16} />} title="Theo chủ đề" active={mode === 'topic'} onClick={() => setMode('topic')} />
                </div>
              </div>

              {mode === 'band' && (
                <select
                  value={bandId}
                  onChange={(event) => setBandId(event.target.value ? Number(event.target.value) : '')}
                  className="w-full rounded-2xl border border-[var(--voc-border)] bg-white px-4 py-3.5 text-sm outline-none transition-all focus:border-[var(--voc-accent)]"
                >
                  <option value="">Chọn band</option>
                  {bands.map((band) => (
                    <option key={band.id} value={band.id}>
                      {band.name}
                    </option>
                  ))}
                </select>
              )}

              {mode === 'topic' && (
                <select
                  value={topicId}
                  onChange={(event) => setTopicId(event.target.value ? Number(event.target.value) : '')}
                  className="w-full rounded-2xl border border-[var(--voc-border)] bg-white px-4 py-3.5 text-sm outline-none transition-all focus:border-[var(--voc-accent)]"
                >
                  <option value="">Chọn chủ đề</option>
                  {topics.map((topic) => (
                    <option key={topic.id} value={topic.id}>
                      {topic.name}
                    </option>
                  ))}
                </select>
              )}

              <div>
                <StepHeader icon={<ArrowRightLeft size={14} />} step={2} title="Chiều trả lời" />
                <div className="mt-3 grid gap-2.5 md:grid-cols-2">
                  <ChoiceCard icon={<ArrowRightLeft size={16} />} title="Anh → Việt" active={direction === 'en_to_vi'} onClick={() => setDirection('en_to_vi')} />
                  <ChoiceCard icon={<ArrowRightLeft size={16} />} title="Việt → Anh" active={direction === 'vi_to_en'} onClick={() => setDirection('vi_to_en')} />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-3">
                  <StepHeader icon={<Hash size={14} />} step={3} title="Số lượng câu" />
                  <div className="rounded-full bg-[var(--voc-accent-soft)] px-3.5 py-1.5 text-sm font-bold text-[var(--voc-accent)]">
                    {itemCount}
                  </div>
                </div>
                <input
                  type="range"
                  min={4}
                  max={20}
                  step={1}
                  value={itemCount}
                  onChange={(event) => setItemCount(Number(event.target.value))}
                  className="mt-4 w-full accent-[var(--voc-accent)]"
                />
                <div className="mt-2 flex items-center justify-between text-xs text-[var(--voc-text-soft)]">
                  <span>4</span>
                  <span>20</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-[22px] bg-[var(--voc-panel-muted)] p-4">
                <div className="flex flex-wrap gap-2">
                  <span className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[var(--voc-text)] shadow-sm">
                    {modeLabels[mode]}
                  </span>
                  <span className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[var(--voc-text)] shadow-sm">
                    {directionLabels[direction]}
                  </span>
                  <span className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[var(--voc-text)] shadow-sm">
                    {itemCount} câu
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void startSession()
                  }}
                  disabled={startDisabled}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-[linear-gradient(135deg,var(--voc-accent)_0%,var(--voc-accent-strong)_100%)] px-5 py-3 text-sm font-bold text-white shadow-[0_14px_28px_var(--voc-shadow-soft)] transition-all hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {isStarting ? 'Đang chuẩn bị...' : 'Bắt đầu'}
                  <Play size={15} />
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-[30px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_18px_50px_var(--voc-shadow-soft)] sm:p-7">
              <div className="mb-4 flex items-center gap-3">
                <div className="rounded-2xl bg-[var(--voc-surface-strong)] p-2.5 text-[var(--voc-accent)]">
                  <Flame size={16} />
                </div>
                <p className="text-sm font-bold text-[var(--voc-text)]">Tiến độ của bạn</p>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-[16px] bg-[var(--voc-panel-muted)] px-3 py-3 text-center">
                  <p className="text-lg font-black text-[var(--voc-text)]">{progress?.overview.currentStudyStreakDays ?? 0}</p>
                  <p className="mt-1 text-[11px] text-[var(--voc-text-soft)]">ngày liên tục</p>
                </div>
                <div className="rounded-[16px] bg-[var(--voc-panel-muted)] px-3 py-3 text-center">
                  <p className="text-lg font-black text-[var(--voc-text)]">{progress?.overview.masteredWords ?? 0}</p>
                  <p className="mt-1 text-[11px] text-[var(--voc-text-soft)]">từ thành thạo</p>
                </div>
                <div className="rounded-[16px] bg-[var(--voc-panel-muted)] px-3 py-3 text-center">
                  <p className="text-lg font-black text-[var(--voc-text)]">{progress?.overview.wordsInProgress ?? 0}</p>
                  <p className="mt-1 text-[11px] text-[var(--voc-text-soft)]">đang tiến bộ</p>
                </div>
              </div>
            </div>

            <div className="rounded-[30px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_18px_50px_var(--voc-shadow-soft)] sm:p-7">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="rounded-2xl bg-[var(--voc-surface-strong)] p-2.5 text-[var(--voc-accent)]">
                    <Clock3 size={16} />
                  </div>
                  <p className="text-sm font-bold text-[var(--voc-text)]">Phiên gần đây</p>
                </div>
                {history.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedSessionIds(
                        selectedSessionIds.size === history.length ? new Set() : new Set(history.map((item) => item.id))
                      )}
                      className="text-xs font-semibold text-[var(--voc-text-soft)] hover:text-[var(--voc-text)]"
                    >
                      {selectedSessionIds.size === history.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteSelectedHistory()}
                      disabled={selectedSessionIds.size === 0 || isDeletingHistory}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Trash2 size={14} /> {isDeletingHistory ? 'Đang xóa...' : `Xóa (${selectedSessionIds.size})`}
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                {isHistoryLoading ? (
                  <div className="rounded-[20px] border border-dashed border-[var(--voc-border)] bg-[var(--voc-panel-muted)] px-5 py-8 text-center text-sm text-[var(--voc-text-soft)]">
                    Đang tải...
                  </div>
                ) : history.length ? (
                  history.map((session) => (
                    <div
                      key={session.id}
                      className="flex w-full items-center gap-3 rounded-[18px] border border-[var(--voc-border)] bg-[var(--voc-panel-muted)] px-4 py-3.5 text-left transition-all hover:-translate-y-0.5"
                    >
                      <input
                        type="checkbox"
                        checked={selectedSessionIds.has(session.id)}
                        onChange={() => toggleHistorySession(session.id)}
                        aria-label={`Chọn phiên ${session.id}`}
                        className="h-4 w-4 shrink-0 accent-[var(--voc-accent)]"
                      />
                      <button
                        type="button"
                        onClick={() => navigate(`/learning/review/${session.id}`)}
                        className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[var(--voc-text)]">#{session.id} · {directionLabels[session.direction]}</p>
                          <p className="mt-0.5 text-xs text-[var(--voc-text-soft)]">{session.completedItems}/{session.totalItems} câu</p>
                        </div>
                        <span className="shrink-0 rounded-full bg-[var(--voc-accent-soft)] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.1em] text-[var(--voc-accent)]">
                          {session.status}
                        </span>
                      </button>
                    </div>
                  ))
                ) : (
                  <div className="rounded-[20px] border border-dashed border-[var(--voc-border)] bg-[var(--voc-panel-muted)] px-5 py-8 text-center text-sm text-[var(--voc-text-soft)]">
                    Chưa có phiên nào.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </MainLayout>
  )
}
