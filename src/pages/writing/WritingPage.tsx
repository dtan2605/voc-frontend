import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, ArrowLeft, CheckCircle2, Clock, History, Loader2, PenLine, Send, Sparkles, Trash2 } from 'lucide-react'
import MainLayout from '../../layouts/MainLayout'
import { writingApi } from '../../api/writingApi'
import WritingVisualPanel from './components/WritingVisualPanel'
import type {
  RubricCriterionResult,
  WritingPrompt,
  WritingSubmission,
  WritingSubmissionSummary,
  WritingTaskType,
} from '../../types/writing'

type Phase = 'setup' | 'writing' | 'submitting' | 'result'

const TASK_TYPE_LABELS: Record<WritingTaskType, string> = {
  task1_academic: 'Task 1 - Academic (biểu đồ)',
  task1_general: 'Task 1 - General (thư)',
  task2: 'Task 2 (luận)',
}

const TASK_TYPES: WritingTaskType[] = ['task2', 'task1_academic', 'task1_general']

const PROMPT_SOURCE_LABELS: Record<WritingPrompt['source'], string> = {
  preset: 'Đề có sẵn',
  ai: 'AI tạo',
  preset_fallback: 'Đề dự phòng',
}

function taskResponseLabel(taskType: WritingTaskType): string {
  return taskType === 'task2' ? 'Task Response' : 'Task Achievement'
}

function formatDate(value: string): string {
  try {
    return new Date(value).toLocaleString('vi-VN')
  } catch {
    return value
  }
}

function countWords(text: string): number {
  const matches = text.trim().match(/[A-Za-zÀ-ỹ']+/g)
  return matches ? matches.length : 0
}

function formatTime(totalSeconds: number | null): string {
  if (totalSeconds == null) return '--:--'
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

function CriterionRow({ label, criterion }: { label: string; criterion: RubricCriterionResult }) {
  return (
    <div className="py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[13px] font-medium text-[var(--voc-ink)]">{label}</span>
        <span className="font-mono text-[13px] text-[var(--voc-ink)]">
          {criterion.band != null ? criterion.band.toFixed(1) : 'Chưa khả dụng'}
        </span>
      </div>
      {criterion.evidence.length > 0 && (
        <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-[11.5px] leading-5 text-[var(--voc-ink-2)]">
          {criterion.evidence.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

function ResultView({ submission, onWriteAnother }: { submission: WritingSubmission; onWriteAnother: () => void }) {
  const { result } = submission

  return (
    <div className="mt-6 space-y-4">
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <section className="panel">
          <div className="panel__head">
            <span className="panel__title">Kết quả chấm (AI ước tính)</span>
            {result.overall != null && <span className="badge badge--accent">{result.overall.toFixed(1)}</span>}
          </div>
          <div className="panel__body">
            <p className="text-[11.5px] text-[var(--voc-ink-3)]">
              Điểm AI ước tính, không phải điểm chính thức. Bài viết {submission.wordCount} từ (tối thiểu{' '}
              {submission.minWords}).
            </p>

            {result.status === 'scoring_unavailable' ? (
              <p className="mt-3 border-l-2 border-[var(--voc-bad)] pl-3 text-[13px] text-[var(--voc-bad)]">
                Không chấm được bài viết này do lỗi AI — không phải 0 điểm, hãy thử lại.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-[var(--voc-line)] border-y border-[var(--voc-line)]">
                <CriterionRow label={taskResponseLabel(submission.taskType)} criterion={result.taskResponse} />
                <CriterionRow label="Coherence & Cohesion" criterion={result.coherenceCohesion} />
                <CriterionRow label="Lexical Resource" criterion={result.lexicalResource} />
                <CriterionRow label="Grammatical Range & Accuracy" criterion={result.grammaticalRangeAccuracy} />
              </div>
            )}

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {result.strengths.length > 0 && (
                <div>
                  <p className="mono-label text-[var(--voc-good)]">Điểm mạnh</p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[12.5px] leading-5 text-[var(--voc-ink-2)]">
                    {result.strengths.map((item, index) => (
                      <li key={index}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
              {result.improvements.length > 0 && (
                <div>
                  <p className="mono-label text-[var(--voc-warn)]">Cần cải thiện</p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[12.5px] leading-5 text-[var(--voc-ink-2)]">
                    {result.improvements.map((item, index) => (
                      <li key={index}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {result.suggestedRewrite && (
              <div className="mt-4 border-l-2 border-[var(--voc-accent)] pl-3">
                <p className="mono-label">Gợi ý diễn đạt lại</p>
                <p className="mt-1 text-[12.5px] leading-6 text-[var(--voc-ink-2)]">{result.suggestedRewrite}</p>
              </div>
            )}

            <p className="mt-4 font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--voc-ink-3)]">
              rubric {result.rubricVersion} · model {result.modelVersion} · prompt {result.promptVersion}
            </p>
          </div>
        </section>

        <aside className="space-y-4">
          <div className="panel">
            <div className="panel__head">
              <span className="panel__title">Đề bài</span>
              {submission.promptTopic && <span className="badge badge--accent">{submission.promptTopic}</span>}
            </div>
            <div className="panel__body">
              {submission.promptSource !== 'preset' && (
                <span className="badge mb-2">{PROMPT_SOURCE_LABELS[submission.promptSource]}</span>
              )}
              <p className="whitespace-pre-wrap text-[12.5px] leading-6 text-[var(--voc-ink-2)]">{submission.promptText}</p>
              {(submission.promptVisualData || submission.promptDataText) && (
                <div className="mt-3">
                  <WritingVisualPanel
                    visualType={submission.promptVisualType}
                    visualData={submission.promptVisualData}
                    fallbackText={submission.promptDataText}
                  />
                </div>
              )}
            </div>
          </div>

          <div className="panel">
            <div className="panel__head">
              <span className="panel__title">Bài viết của bạn</span>
              <span className="mono-label">{submission.wordCount} từ</span>
            </div>
            <p className="max-h-[420px] overflow-y-auto whitespace-pre-wrap px-4 py-4 text-[12.5px] leading-6 text-[var(--voc-ink)]">
              {submission.essayText}
            </p>
          </div>
        </aside>
      </div>

      <button type="button" onClick={onWriteAnother} className="btn btn--primary">
        <PenLine />
        Viết bài khác
      </button>
    </div>
  )
}

export default function WritingPage() {
  const [phase, setPhase] = useState<Phase>('setup')
  const [taskType, setTaskType] = useState<WritingTaskType>('task2')
  const [prompts, setPrompts] = useState<WritingPrompt[]>([])
  const [loadingPrompts, setLoadingPrompts] = useState(true)
  const [promptLoadError, setPromptLoadError] = useState<string | null>(null)
  const [promptReloadKey, setPromptReloadKey] = useState(0)
  const [generatingPrompt, setGeneratingPrompt] = useState(false)
  const [generationError, setGenerationError] = useState<string | null>(null)
  const [selectedPrompt, setSelectedPrompt] = useState<WritingPrompt | null>(null)
  const [started, setStarted] = useState(false)
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null)
  const [essayText, setEssayText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<WritingSubmission | null>(null)
  const [showHistory, setShowHistory] = useState(false)
  const [history, setHistory] = useState<WritingSubmissionSummary[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [historyDetail, setHistoryDetail] = useState<WritingSubmission | null>(null)
  const [selectedHistoryIds, setSelectedHistoryIds] = useState<Set<string>>(new Set())
  const [deletingHistory, setDeletingHistory] = useState(false)
  const [historyActionError, setHistoryActionError] = useState<string | null>(null)
  const generationAbortRef = useRef<AbortController | null>(null)
  const timeUpHandledRef = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    void writingApi
      .getPrompts(taskType, controller.signal)
      .then((data) => {
        if (!active) return
        setPrompts(data)
      })
      .catch(() => {
        if (!active || controller.signal.aborted) return
        setPromptLoadError('Không thể tải danh sách đề. Vui lòng thử lại.')
      })
      .finally(() => {
        if (!active) return
        setLoadingPrompts(false)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [promptReloadKey, taskType])

  useEffect(() => () => generationAbortRef.current?.abort(), [])

  // Ticks the countdown while the timed writing session is active. Stops
  // itself (via the phase check) as soon as a submit - manual or auto -
  // moves the page out of the 'writing' phase.
  useEffect(() => {
    if (!started || phase !== 'writing') return
    const interval = window.setInterval(() => {
      setRemainingSeconds((prev) => (prev === null || prev <= 0 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(interval)
  }, [started, phase])

  const wordCount = useMemo(() => countWords(essayText), [essayText])
  const underMinWords = selectedPrompt != null && wordCount < selectedPrompt.minWords
  const timeExpired = started && remainingSeconds === 0

  const startWriting = useCallback((prompt: WritingPrompt) => {
    timeUpHandledRef.current = false
    setSelectedPrompt(prompt)
    setEssayText('')
    setError(null)
    setStarted(false)
    setRemainingSeconds(null)
    setPhase('writing')
  }, [])

  const beginWriting = useCallback(() => {
    if (!selectedPrompt) return
    timeUpHandledRef.current = false
    setStarted(true)
    setRemainingSeconds(selectedPrompt.suggestedMinutes * 60)
  }, [selectedPrompt])

  const changeTaskType = useCallback((type: WritingTaskType) => {
    if (type === taskType) return
    generationAbortRef.current?.abort()
    generationAbortRef.current = null
    setGeneratingPrompt(false)
    setGenerationError(null)
    setLoadingPrompts(true)
    setPromptLoadError(null)
    setSelectedPrompt(null)
    setStarted(false)
    setRemainingSeconds(null)
    setPrompts([])
    setTaskType(type)
  }, [taskType])

  const generateRandomPrompt = useCallback(async () => {
    const requestedTaskType = taskType
    const controller = new AbortController()

    generationAbortRef.current?.abort()
    generationAbortRef.current = controller
    setGeneratingPrompt(true)
    setGenerationError(null)

    try {
      const prompt = await writingApi.generatePrompt(requestedTaskType, controller.signal)
      if (controller.signal.aborted || generationAbortRef.current !== controller) return
      if (prompt.taskType !== requestedTaskType) {
        setGenerationError('AI trả về đề không đúng loại bài đã chọn. Vui lòng thử lại.')
        return
      }

      setPrompts((current) => [prompt, ...current.filter((item) => item.id !== prompt.id)])
      setPromptLoadError(null)
      startWriting(prompt)
    } catch {
      if (controller.signal.aborted || generationAbortRef.current !== controller) return
      setGenerationError('Không thể tạo chủ đề bằng AI lúc này. Vui lòng thử lại.')
    } finally {
      if (generationAbortRef.current === controller) {
        generationAbortRef.current = null
        setGeneratingPrompt(false)
      }
    }
  }, [startWriting, taskType])

  const handleSubmit = useCallback(async () => {
    if (!selectedPrompt || !essayText.trim()) return
    setPhase('submitting')
    setError(null)
    const submission = await writingApi.submitEssay(selectedPrompt.id, essayText)
    if (!submission) {
      setError('Không thể chấm bài viết này ngay bây giờ. Vui lòng thử lại.')
      setPhase('writing')
      return
    }
    setResult(submission)
    setPhase('result')
  }, [selectedPrompt, essayText])

  // Fires once per timed session when the countdown reaches zero: submits
  // automatically if the candidate wrote anything, otherwise leaves the page
  // locked with nothing to grade (the backend rejects empty submissions).
  useEffect(() => {
    if (remainingSeconds !== 0 || phase !== 'writing' || timeUpHandledRef.current) return
    timeUpHandledRef.current = true
    if (essayText.trim()) {
      ;(() => {
        void handleSubmit()
      })()
    }
  }, [remainingSeconds, phase, essayText, handleSubmit])

  const resetToSetup = useCallback(() => {
    setPhase('setup')
    setSelectedPrompt(null)
    setStarted(false)
    setRemainingSeconds(null)
    setEssayText('')
    setResult(null)
    setHistoryDetail(null)
  }, [])

  const openHistory = useCallback(async () => {
    setShowHistory(true)
    setLoadingHistory(true)
    setHistoryActionError(null)
    setSelectedHistoryIds(new Set())
    const data = await writingApi.getSubmissions()
    setHistory(data)
    setLoadingHistory(false)
  }, [])

  const openHistoryDetail = useCallback(async (submissionId: string) => {
    const detail = await writingApi.getSubmission(submissionId)
    if (detail) {
      setHistoryDetail(detail)
      setShowHistory(false)
    }
  }, [])

  const toggleHistorySelection = useCallback((submissionId: string) => {
    setSelectedHistoryIds((current) => {
      const next = new Set(current)
      if (next.has(submissionId)) next.delete(submissionId)
      else next.add(submissionId)
      return next
    })
  }, [])

  const deleteSelectedHistory = useCallback(async () => {
    const submissionIds = [...selectedHistoryIds]
    if (submissionIds.length === 0 || !window.confirm(`Xóa ${submissionIds.length} bài viết đã chọn? Thao tác này không thể hoàn tác.`)) {
      return
    }

    setDeletingHistory(true)
    setHistoryActionError(null)
    const deletedCount = await writingApi.deleteSubmissions(submissionIds)
    if (deletedCount === null) {
      setHistoryActionError('Không thể xóa các bài viết đã chọn. Vui lòng thử lại.')
      setDeletingHistory(false)
      return
    }

    setHistory((current) => current.filter((item) => !selectedHistoryIds.has(item.submissionId)))
    setSelectedHistoryIds(new Set())
    setDeletingHistory(false)
  }, [selectedHistoryIds])

  return (
    <MainLayout
      eyebrow="Viết"
      title="Luyện Writing"
      description="Chọn đề, viết trong thời gian quy định, rồi đọc phản hồi theo bốn tiêu chí chấm."
      actionSlot={
        <button type="button" onClick={() => void openHistory()} className="btn">
          <History />
          Lịch sử bài viết
        </button>
      }
    >
      {historyDetail ? (
        <div className="mt-6">
          <button type="button" onClick={() => setHistoryDetail(null)} className="btn btn--sm">
            <ArrowLeft />
            Quay lại
          </button>
          <ResultView submission={historyDetail} onWriteAnother={resetToSetup} />
        </div>
      ) : phase === 'setup' ? (
        <div className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {TASK_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => changeTaskType(type)}
                aria-pressed={taskType === type}
                className={`chip${taskType === type ? ' is-active' : ''}`}
              >
                {TASK_TYPE_LABELS[type]}
              </button>
            ))}
            <button
              type="button"
              onClick={() => void generateRandomPrompt()}
              disabled={generatingPrompt || loadingPrompts}
              aria-busy={generatingPrompt}
              aria-describedby="writing-prompt-generation-status"
              className="btn ml-auto"
            >
              {generatingPrompt ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
              {generatingPrompt ? 'AI đang tạo đề…' : 'Đề ngẫu nhiên từ AI'}
            </button>
          </div>

          <div
            id="writing-prompt-generation-status"
            aria-live="polite"
            className={generationError ? undefined : 'sr-only'}
          >
            {generatingPrompt && !generationError && <span>AI đang tạo chủ đề mới.</span>}
            {generationError && (
              <div className="flex flex-wrap items-center justify-between gap-3 border border-[var(--voc-bad)] bg-[var(--voc-bad-soft)] px-4 py-3 text-[13px] text-[var(--voc-bad)]">
                <span className="inline-flex items-center gap-2">
                  <AlertTriangle size={15} aria-hidden="true" /> {generationError}
                </span>
                <button
                  type="button"
                  onClick={() => void generateRandomPrompt()}
                  disabled={generatingPrompt}
                  className="font-medium underline underline-offset-2 disabled:opacity-55"
                >
                  Thử lại
                </button>
              </div>
            )}
          </div>

          {loadingPrompts ? (
            <div className="panel">
              <div className="empty">
                <Loader2 size={18} className="animate-spin" aria-hidden="true" />
                <p className="empty__title">Đang tải đề bài…</p>
              </div>
            </div>
          ) : promptLoadError ? (
            <div className="panel">
              <div className="empty">
                <AlertTriangle size={20} className="text-[var(--voc-warn)]" aria-hidden="true" />
                <p className="empty__title">{promptLoadError}</p>
                <button
                  type="button"
                  onClick={() => {
                    setLoadingPrompts(true)
                    setPromptLoadError(null)
                    setPrompts([])
                    setPromptReloadKey((current) => current + 1)
                  }}
                  className="btn btn--sm mt-2"
                >
                  Tải lại danh sách đề
                </button>
              </div>
            </div>
          ) : prompts.length === 0 ? (
            <div className="panel">
              <div className="empty">
                <PenLine size={20} />
                <p className="empty__title">Chưa có đề cho loại bài này</p>
                <p className="empty__text">Bấm “Đề ngẫu nhiên từ AI” để tạo một đề mới cùng loại.</p>
              </div>
            </div>
          ) : (
            <div className="panel">
              <div className="panel__head">
                <span className="panel__title">Chọn đề</span>
                <span className="mono-label">{prompts.length} đề</span>
              </div>
              <div className="list">
                {prompts.map((prompt) => (
                  <button
                    key={prompt.id}
                    type="button"
                    onClick={() => startWriting(prompt)}
                    className="list-row items-start text-left"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                        <span className="text-[13.5px] font-medium text-[var(--voc-ink)]">{prompt.title}</span>
                        <span className="badge">{prompt.topic}</span>
                        {prompt.source !== 'preset' && <span className="badge">{PROMPT_SOURCE_LABELS[prompt.source]}</span>}
                      </span>
                      <span className="mt-1 block line-clamp-2 text-[12px] leading-5 text-[var(--voc-ink-2)]">
                        {prompt.instructions}
                      </span>
                      <span className="mt-1.5 flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--voc-ink-3)]">
                        <span className="inline-flex items-center gap-1">
                          <Clock size={11} /> {prompt.suggestedMinutes} phút
                        </span>
                        <span>Tối thiểu {prompt.minWords} từ</span>
                      </span>
                    </span>
                    <span className="shrink-0 self-center font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--voc-ink-3)]">
                      Chọn →
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (phase === 'writing' || phase === 'submitting') && selectedPrompt ? (
        <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="panel">
            <div className="panel__head">
              <span className="panel__title">Bài viết của bạn</span>
              {started ? (
                <span
                  className={`inline-flex items-center gap-1.5 font-mono text-[12px] font-medium tabular-nums ${
                    timeExpired
                      ? 'text-[var(--voc-bad)]'
                      : remainingSeconds !== null && remainingSeconds <= 60
                        ? 'text-[var(--voc-warn)]'
                        : 'text-[var(--voc-ink)]'
                  }`}
                >
                  <Clock size={13} /> {formatTime(remainingSeconds)}
                </span>
              ) : (
                <span className="mono-label">{selectedPrompt.suggestedMinutes} phút</span>
              )}
            </div>

            {!started ? (
              <div className="empty">
                <PenLine size={20} />
                <p className="empty__title">Sẵn sàng bắt đầu?</p>
                <p className="empty__text">
                  <strong className="text-[var(--voc-ink)]">{selectedPrompt.suggestedMinutes} phút</strong> tính từ khi
                  bấm bắt đầu. Hết giờ sẽ tự động nộp bài.
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <button type="button" onClick={resetToSetup} className="btn btn--sm">
                    <ArrowLeft />
                    Chọn đề khác
                  </button>
                  <button type="button" onClick={beginWriting} className="btn btn--primary">
                    <PenLine />
                    Bắt đầu viết
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-4">
                <textarea
                  value={essayText}
                  onChange={(e) => setEssayText(e.target.value)}
                  readOnly={phase === 'submitting' || timeExpired}
                  placeholder="Viết bài của bạn vào đây…"
                  rows={14}
                  className="textarea min-h-[320px] resize-y text-[14px] leading-7"
                />

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <span
                    className={`font-mono text-[11px] uppercase tracking-[0.08em] ${
                      underMinWords ? 'text-[var(--voc-warn)]' : 'text-[var(--voc-ink-3)]'
                    }`}
                  >
                    {wordCount} từ{underMinWords && ` · tối thiểu ${selectedPrompt.minWords}`}
                  </span>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={resetToSetup} disabled={phase === 'submitting'} className="btn btn--sm">
                      <ArrowLeft />
                      Chọn đề khác
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSubmit()}
                      disabled={phase === 'submitting' || !essayText.trim()}
                      className="btn btn--primary"
                    >
                      {phase === 'submitting' ? (
                        <>
                          <Loader2 className="animate-spin" /> Đang chấm…
                        </>
                      ) : (
                        <>
                          <Send /> Nộp bài
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {timeExpired && !essayText.trim() && phase === 'writing' && (
                  <p className="mt-3 flex items-center gap-2 text-[12.5px] text-[var(--voc-bad)]">
                    <AlertTriangle size={14} /> Đã hết giờ, chưa có nội dung để nộp — chọn đề khác để luyện lại.
                  </p>
                )}
                {error && (
                  <p className="mt-3 flex items-center gap-2 text-[12.5px] text-[var(--voc-bad)]">
                    <AlertTriangle size={14} /> {error}
                  </p>
                )}
                {phase === 'submitting' && (
                  <p className="mt-2 text-[11.5px] text-[var(--voc-ink-3)]">Có thể mất tới 3 phút — đừng đóng trang.</p>
                )}
              </div>
            )}
          </section>

          <aside className="space-y-4 lg:sticky lg:top-[78px] lg:self-start">
            <div className="panel">
              <div className="panel__head">
                <span className="panel__title">Đề bài</span>
                <span className="badge badge--accent">{selectedPrompt.topic}</span>
              </div>
              <div className="panel__body">
                <p className="mono-label">{TASK_TYPE_LABELS[selectedPrompt.taskType]}</p>
                <h2 className="mt-1.5 font-display text-[16px] font-semibold tracking-[-0.02em] text-[var(--voc-ink)]">
                  {selectedPrompt.title}
                </h2>
                <p className="mt-2 whitespace-pre-wrap text-[12.5px] leading-6 text-[var(--voc-ink-2)]">
                  {selectedPrompt.instructions}
                </p>
                {selectedPrompt.source === 'preset_fallback' && (
                  <p className="mt-3 border-l-2 border-[var(--voc-warn)] bg-[var(--voc-warn-soft)] px-3 py-2 text-[11.5px] leading-5 text-[var(--voc-warn)]">
                    AI chưa tạo được đề mới — đã chọn tạm một đề có sẵn cùng loại.
                  </p>
                )}
                {(selectedPrompt.visualData || selectedPrompt.dataText) && (
                  <div className="mt-3">
                    <WritingVisualPanel
                      visualType={selectedPrompt.visualType}
                      visualData={selectedPrompt.visualData}
                      fallbackText={selectedPrompt.dataText}
                    />
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      ) : phase === 'result' && result ? (
        <ResultView submission={result} onWriteAnother={resetToSetup} />
      ) : null}

      {showHistory && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 px-4 pt-10">
          <div className="w-full max-w-2xl rounded border border-[var(--voc-line-strong)] bg-[var(--voc-panel)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--voc-line)] px-5 py-3.5">
              <div>
                <p className="mono-label">Lịch sử</p>
                <p className="mt-0.5 text-[13px] font-medium text-[var(--voc-ink)]">Bài viết đã nộp</p>
              </div>
              <div className="flex items-center gap-1.5">
                {history.length > 0 && !loadingHistory && (
                  <>
                    <button
                      type="button"
                      onClick={() => setSelectedHistoryIds(
                        selectedHistoryIds.size === history.length ? new Set() : new Set(history.map((item) => item.submissionId))
                      )}
                      className="btn btn--ghost btn--sm"
                    >
                      {selectedHistoryIds.size === history.length ? 'Bỏ chọn' : 'Chọn hết'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteSelectedHistory()}
                      disabled={selectedHistoryIds.size === 0 || deletingHistory}
                      className="btn btn--danger btn--sm"
                    >
                      <Trash2 /> {deletingHistory ? 'Đang xoá…' : `Xoá (${selectedHistoryIds.size})`}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setShowHistory(false)}
                  className="btn btn--ghost btn--icon btn--sm"
                  aria-label="Đóng"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="max-h-[70vh] overflow-y-auto p-3">
              {historyActionError && (
                <p className="mb-3 flex items-center gap-2 border border-[var(--voc-bad)] bg-[var(--voc-bad-soft)] px-3 py-2 text-[12px] text-[var(--voc-bad)]">
                  <AlertTriangle size={14} /> {historyActionError}
                </p>
              )}
              {loadingHistory ? (
                <div className="flex items-center gap-2 px-2 py-8 text-[13px] text-[var(--voc-ink-3)]">
                  <Loader2 size={15} className="animate-spin" /> Đang tải…
                </div>
              ) : history.length === 0 ? (
                <p className="px-2 py-10 text-center text-[13px] text-[var(--voc-ink-3)]">Chưa có bài viết nào.</p>
              ) : (
                <div className="divide-y divide-[var(--voc-line)]">
                  {history.map((item) => (
                    <div key={item.submissionId} className="flex items-center gap-3 px-2 py-2.5">
                      <input
                        type="checkbox"
                        checked={selectedHistoryIds.has(item.submissionId)}
                        onChange={() => toggleHistorySelection(item.submissionId)}
                        aria-label={`Chọn bài viết ${item.promptTitle}`}
                        className="h-3.5 w-3.5 shrink-0 accent-[var(--voc-accent)]"
                      />
                      <button
                        type="button"
                        onClick={() => void openHistoryDetail(item.submissionId)}
                        className="flex min-w-0 flex-1 items-center justify-between gap-4 text-left"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-medium text-[var(--voc-ink)]">{item.promptTitle}</span>
                          <span className="mt-0.5 block truncate text-[11px] text-[var(--voc-ink-3)]">
                            {item.promptTopic && <>{item.promptTopic} · </>}
                            {TASK_TYPE_LABELS[item.taskType]}
                            {item.promptSource !== 'preset' && <> · {PROMPT_SOURCE_LABELS[item.promptSource]}</>} ·{' '}
                            {formatDate(item.createdAtUtc)}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          {item.overall != null ? (
                            <span className="badge badge--accent">
                              <CheckCircle2 size={11} /> {item.overall.toFixed(1)}
                            </span>
                          ) : (
                            <span className="text-[11px] text-[var(--voc-ink-3)]">Chưa có điểm</span>
                          )}
                        </span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </MainLayout>
  )
}
