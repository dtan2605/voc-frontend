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
    <div className="rounded-xl bg-[var(--voc-panel-muted)] px-4 py-3">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-sm font-semibold text-[var(--voc-text)]">{label}</span>
        <span className="text-sm font-bold text-[var(--voc-text)]">
          {criterion.band != null ? criterion.band.toFixed(1) : 'Chưa khả dụng'}
        </span>
      </div>
      {criterion.evidence.length > 0 && (
        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-[var(--voc-text-soft)]">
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
    <div className="space-y-6">
      <section className="rounded-[32px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_18px_50px_var(--voc-shadow-soft)] sm:p-7">
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--voc-accent)]/70">
            AI ước tính (luyện tập)
          </p>
          {result.overall != null && (
            <span className="rounded-full bg-[var(--voc-panel-muted)] px-3 py-1 text-lg font-bold text-[var(--voc-text)]">
              {result.overall.toFixed(1)}
            </span>
          )}
        </div>

        <p className="mb-4 text-[11px] text-[var(--voc-text-soft)]">
          Điểm AI ước tính, không phải điểm chính thức. Bài viết {submission.wordCount} từ (tối thiểu {submission.minWords}).
        </p>

        {result.status === 'scoring_unavailable' ? (
          <p className="text-sm text-[var(--voc-accent)]">
            Không chấm được bài viết này do lỗi AI - không phải 0 điểm, hãy thử lại.
          </p>
        ) : (
          <div className="space-y-3">
            <CriterionRow label={taskResponseLabel(submission.taskType)} criterion={result.taskResponse} />
            <CriterionRow label="Coherence & Cohesion" criterion={result.coherenceCohesion} />
            <CriterionRow label="Lexical Resource" criterion={result.lexicalResource} />
            <CriterionRow label="Grammatical Range & Accuracy" criterion={result.grammaticalRangeAccuracy} />
          </div>
        )}

        {result.strengths.length > 0 && (
          <div className="mt-4 rounded-xl bg-[var(--voc-panel-muted)] px-3 py-2.5">
            <p className="mb-1 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--voc-text-soft)]">Điểm mạnh</p>
            <ul className="list-disc space-y-0.5 pl-5 text-sm text-[var(--voc-text)]">
              {result.strengths.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        {result.improvements.length > 0 && (
          <div className="mt-3 rounded-xl bg-[var(--voc-panel-muted)] px-3 py-2.5">
            <p className="mb-1 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--voc-text-soft)]">Cần cải thiện</p>
            <ul className="list-disc space-y-0.5 pl-5 text-sm text-[var(--voc-text)]">
              {result.improvements.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        {result.suggestedRewrite && (
          <div className="mt-3 rounded-xl bg-[var(--voc-panel-muted)] px-3 py-2.5">
            <p className="mb-1 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--voc-text-soft)]">Gợi ý diễn đạt lại</p>
            <p className="text-sm text-[var(--voc-text)]">{result.suggestedRewrite}</p>
          </div>
        )}

        <p className="mt-4 text-[10px] text-[var(--voc-text-soft)]">
          rubric {result.rubricVersion} · model {result.modelVersion} · prompt {result.promptVersion}
        </p>
      </section>

      <section className="rounded-[32px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_18px_50px_var(--voc-shadow-soft)] sm:p-7">
        <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--voc-accent)]/70">Đề bài</p>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {submission.promptTopic && (
            <span className="rounded-full bg-[var(--voc-accent-soft)] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--voc-accent)]">
              {submission.promptTopic}
            </span>
          )}
          {submission.promptSource !== 'preset' && (
            <span className="rounded-full bg-[var(--voc-panel-muted)] px-2.5 py-1 text-[10px] font-semibold text-[var(--voc-text-soft)]">
              {PROMPT_SOURCE_LABELS[submission.promptSource]}
            </span>
          )}
        </div>
        <p className="mb-4 whitespace-pre-wrap text-sm leading-6 text-[var(--voc-text-soft)]">{submission.promptText}</p>
        {(submission.promptVisualData || submission.promptDataText) && (
          <div className="mb-4">
            <WritingVisualPanel
              visualType={submission.promptVisualType}
              visualData={submission.promptVisualData}
              fallbackText={submission.promptDataText}
            />
          </div>
        )}
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--voc-accent)]/70">Bài viết của bạn</p>
        <p className="whitespace-pre-wrap text-sm leading-6 text-[var(--voc-text)]">{submission.essayText}</p>
      </section>

      <button
        type="button"
        onClick={onWriteAnother}
        className="inline-flex items-center gap-2 rounded-2xl bg-[linear-gradient(135deg,var(--voc-accent)_0%,var(--voc-accent-strong)_100%)] px-5 py-3 text-sm font-bold text-white shadow-[0_14px_28px_var(--voc-shadow-soft)] transition-all hover:-translate-y-0.5"
      >
        <PenLine size={16} /> Viết bài khác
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
      title="Luyện IELTS Writing"
      description="Chọn đề, viết bài, nhận phản hồi từ AI."
      actionSlot={
        <button
          type="button"
          onClick={() => void openHistory()}
          className="inline-flex items-center gap-2 rounded-2xl border border-[var(--voc-border)] px-4 py-2.5 text-sm font-semibold text-[var(--voc-text)] hover:-translate-y-0.5"
        >
          <History size={15} /> Lịch sử bài viết
        </button>
      }
    >
      {historyDetail ? (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => setHistoryDetail(null)}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--voc-text-soft)] hover:text-[var(--voc-text)]"
          >
            <ArrowLeft size={15} /> Quay lại
          </button>
          <ResultView submission={historyDetail} onWriteAnother={resetToSetup} />
        </div>
      ) : phase === 'setup' ? (
        <div className="space-y-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-3" role="group" aria-label="Chọn loại bài IELTS Writing">
              {TASK_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => changeTaskType(type)}
                  aria-pressed={taskType === type}
                  className={`rounded-2xl border px-4 py-2.5 text-sm font-semibold transition-all ${
                    taskType === type ? '' : 'hover:-translate-y-0.5'
                  }`}
                  style={{
                    borderColor: taskType === type ? 'var(--voc-accent)' : 'var(--voc-border)',
                    background: taskType === type ? 'var(--voc-accent-soft)' : 'var(--voc-panel)',
                    color: taskType === type ? 'var(--voc-accent)' : 'var(--voc-text)',
                  }}
                >
                  {TASK_TYPE_LABELS[type]}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void generateRandomPrompt()}
              disabled={generatingPrompt || loadingPrompts}
              aria-busy={generatingPrompt}
              aria-describedby="writing-prompt-generation-status"
              className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-2xl bg-[linear-gradient(135deg,var(--voc-accent)_0%,var(--voc-accent-strong)_100%)] px-4 py-2.5 text-sm font-bold text-white shadow-[0_14px_28px_var(--voc-shadow-soft)] transition-all hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-55 sm:w-auto"
            >
              {generatingPrompt ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Sparkles size={16} aria-hidden="true" />}
              {generatingPrompt ? 'AI đang tạo chủ đề...' : 'Chủ đề ngẫu nhiên từ AI'}
            </button>
          </div>

          <div
            id="writing-prompt-generation-status"
            aria-live="polite"
            className={generationError ? undefined : 'sr-only'}
          >
            {generatingPrompt && !generationError && <span>AI đang tạo chủ đề mới.</span>}
            {generationError && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm text-red-700">
                <span className="inline-flex items-center gap-2">
                  <AlertTriangle size={15} aria-hidden="true" /> {generationError}
                </span>
                <button
                  type="button"
                  onClick={() => void generateRandomPrompt()}
                  disabled={generatingPrompt}
                  className="font-semibold underline underline-offset-4 disabled:opacity-55"
                >
                  Thử lại
                </button>
              </div>
            )}
          </div>

          {loadingPrompts ? (
            <div className="flex items-center gap-2 py-8 text-sm text-[var(--voc-text-soft)]" role="status">
              <Loader2 size={16} className="animate-spin" aria-hidden="true" /> Đang tải đề bài...
            </div>
          ) : promptLoadError ? (
            <div className="rounded-2xl border border-amber-500/25 bg-amber-500/10 px-4 py-5 text-sm text-[var(--voc-text)]" role="alert">
              <p className="flex items-center gap-2">
                <AlertTriangle size={16} className="text-amber-600" aria-hidden="true" /> {promptLoadError}
              </p>
              <button
                type="button"
                onClick={() => {
                  setLoadingPrompts(true)
                  setPromptLoadError(null)
                  setPrompts([])
                  setPromptReloadKey((current) => current + 1)
                }}
                className="mt-3 rounded-xl border border-[var(--voc-border)] bg-[var(--voc-panel)] px-3 py-2 font-semibold text-[var(--voc-text)] hover:border-[var(--voc-accent)]/40"
              >
                Tải lại danh sách đề
              </button>
            </div>
          ) : prompts.length === 0 ? (
            <div className="rounded-2xl border border-[var(--voc-border)] bg-[var(--voc-panel)] px-4 py-8 text-center text-sm text-[var(--voc-text-soft)]">
              Chưa có đề cho loại bài này - thử tạo chủ đề bằng AI.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {prompts.map((prompt) => (
                <button
                  key={prompt.id}
                  type="button"
                  onClick={() => startWriting(prompt)}
                  className="rounded-[24px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-5 text-left shadow-[0_14px_36px_var(--voc-shadow-soft)] transition-all hover:-translate-y-0.5 hover:border-[var(--voc-accent)]/40"
                >
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[var(--voc-accent-soft)] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--voc-accent)]">
                      {prompt.topic}
                    </span>
                    {prompt.source !== 'preset' && (
                      <span className="rounded-full bg-[var(--voc-panel-muted)] px-2.5 py-1 text-[10px] font-semibold text-[var(--voc-text-soft)]">
                        {PROMPT_SOURCE_LABELS[prompt.source]}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-bold text-[var(--voc-text)]">{prompt.title}</p>
                  <p className="mt-2 line-clamp-3 text-xs leading-5 text-[var(--voc-text-soft)]">{prompt.instructions}</p>
                  <div className="mt-3 flex items-center gap-3 text-[11px] text-[var(--voc-text-soft)]">
                    <span className="inline-flex items-center gap-1">
                      <Clock size={12} /> {prompt.suggestedMinutes} phút
                    </span>
                    <span>Tối thiểu {prompt.minWords} từ</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (phase === 'writing' || phase === 'submitting') && selectedPrompt ? (
        <div className="space-y-6">
          <section className="rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_14px_40px_var(--voc-shadow-soft)]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--voc-accent)]/70">
              {TASK_TYPE_LABELS[selectedPrompt.taskType]}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[var(--voc-accent-soft)] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--voc-accent)]">
                {selectedPrompt.topic}
              </span>
              {selectedPrompt.source !== 'preset' && (
                <span className="rounded-full bg-[var(--voc-panel-muted)] px-2.5 py-1 text-[10px] font-semibold text-[var(--voc-text-soft)]">
                  {PROMPT_SOURCE_LABELS[selectedPrompt.source]}
                </span>
              )}
            </div>
            <h2 className="mt-2 text-xl font-black text-[var(--voc-text)]" style={{ fontFamily: "'Montserrat', sans-serif" }}>
              {selectedPrompt.title}
            </h2>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-[var(--voc-text-soft)]">{selectedPrompt.instructions}</p>
            {selectedPrompt.source === 'preset_fallback' && (
              <p className="mt-3 rounded-2xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-xs leading-5 text-amber-700">
                AI chưa tạo được đề mới - đã chọn tạm một đề có sẵn cùng loại.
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
          </section>

          {!started ? (
            <section className="rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_14px_40px_var(--voc-shadow-soft)]">
              <div className="flex flex-col items-center gap-4 py-6 text-center">
                <p className="max-w-md text-sm leading-6 text-[var(--voc-text-soft)]">
                  <strong className="text-[var(--voc-text)]">{selectedPrompt.suggestedMinutes} phút</strong> kể từ khi
                  bấm Bắt đầu. Hết giờ sẽ tự động nộp bài.
                </p>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={resetToSetup}
                    className="inline-flex items-center gap-2 rounded-2xl border border-[var(--voc-border)] px-4 py-2.5 text-sm font-semibold text-[var(--voc-text)] hover:-translate-y-0.5"
                  >
                    <ArrowLeft size={15} /> Chọn đề khác
                  </button>
                  <button
                    type="button"
                    onClick={beginWriting}
                    className="inline-flex items-center gap-2 rounded-2xl bg-[linear-gradient(135deg,var(--voc-accent)_0%,var(--voc-accent-strong)_100%)] px-5 py-2.5 text-sm font-bold text-white shadow-[0_14px_28px_var(--voc-shadow-soft)] transition-all hover:-translate-y-0.5"
                  >
                    <PenLine size={16} /> Bắt đầu viết
                  </button>
                </div>
              </div>
            </section>
          ) : (
            <section className="rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_14px_40px_var(--voc-shadow-soft)]">
              <div className="mb-3 flex items-center justify-between gap-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--voc-accent)]/70">
                  Bài viết của bạn
                </p>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold tabular-nums ${
                    timeExpired
                      ? 'bg-red-500/15 text-red-600'
                      : remainingSeconds !== null && remainingSeconds <= 60
                        ? 'bg-amber-500/15 text-amber-600'
                        : 'bg-[var(--voc-accent-soft)] text-[var(--voc-accent)]'
                  }`}
                >
                  <Clock size={14} /> {formatTime(remainingSeconds)}
                </span>
              </div>
              <textarea
                value={essayText}
                onChange={(e) => setEssayText(e.target.value)}
                readOnly={phase === 'submitting' || timeExpired}
                placeholder="Viết bài của bạn vào đây..."
                rows={16}
                className="w-full resize-none rounded-2xl border border-[var(--voc-border)] bg-[var(--voc-panel-muted)] px-4 py-3 text-sm leading-6 text-[var(--voc-text)] outline-none focus:border-[var(--voc-accent)] read-only:opacity-70"
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <span className={`text-sm font-semibold ${underMinWords ? 'text-amber-600' : 'text-[var(--voc-text-soft)]'}`}>
                  {wordCount} từ {underMinWords && `(tối thiểu ${selectedPrompt.minWords} từ)`}
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={resetToSetup}
                    disabled={phase === 'submitting'}
                    className="inline-flex items-center gap-2 rounded-2xl border border-[var(--voc-border)] px-4 py-2.5 text-sm font-semibold text-[var(--voc-text)] hover:-translate-y-0.5 disabled:opacity-55"
                  >
                    <ArrowLeft size={15} /> Chọn đề khác
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSubmit()}
                    disabled={phase === 'submitting' || !essayText.trim()}
                    className="inline-flex items-center gap-2 rounded-2xl bg-[linear-gradient(135deg,var(--voc-accent)_0%,var(--voc-accent-strong)_100%)] px-5 py-2.5 text-sm font-bold text-white shadow-[0_14px_28px_var(--voc-shadow-soft)] transition-all hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    {phase === 'submitting' ? (
                      <>
                        <Loader2 size={15} className="animate-spin" /> Đang chấm điểm...
                      </>
                    ) : (
                      <>
                        <Send size={15} /> Nộp bài chấm điểm
                      </>
                    )}
                  </button>
                </div>
              </div>
              {timeExpired && !essayText.trim() && phase === 'writing' && (
                <p className="mt-3 flex items-center gap-2 text-sm text-red-600">
                  <AlertTriangle size={15} /> Đã hết giờ, chưa có nội dung để nộp - chọn đề khác để luyện lại.
                </p>
              )}
              {error && (
                <p className="mt-3 flex items-center gap-2 text-sm text-red-600">
                  <AlertTriangle size={15} /> {error}
                </p>
              )}
              {phase === 'submitting' && (
                <p className="mt-2 text-xs text-[var(--voc-text-soft)]">Có thể mất tới 3 phút - đừng đóng trang.</p>
              )}
            </section>
          )}
        </div>
      ) : phase === 'result' && result ? (
        <ResultView submission={result} onWriteAnother={resetToSetup} />
      ) : null}

      {showHistory && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 pt-12">
          <div className="mx-4 w-full max-w-2xl rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_24px_50px_var(--voc-shadow-strong)]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--voc-accent)]/70">
                Lịch sử bài viết
              </p>
              <div className="flex items-center gap-2">
                {history.length > 0 && !loadingHistory && (
                  <>
                    <button
                      type="button"
                      onClick={() => setSelectedHistoryIds(
                        selectedHistoryIds.size === history.length ? new Set() : new Set(history.map((item) => item.submissionId))
                      )}
                      className="text-xs font-semibold text-[var(--voc-text-soft)] hover:text-[var(--voc-text)]"
                    >
                      {selectedHistoryIds.size === history.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteSelectedHistory()}
                      disabled={selectedHistoryIds.size === 0 || deletingHistory}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Trash2 size={14} /> {deletingHistory ? 'Đang xóa...' : `Xóa (${selectedHistoryIds.size})`}
                    </button>
                  </>
                )}
                <button type="button" onClick={() => setShowHistory(false)} className="text-sm text-[var(--voc-text-soft)] hover:text-[var(--voc-text)]">
                  ✕
                </button>
              </div>
            </div>
            {historyActionError && (
              <p className="mb-4 flex items-center gap-2 text-sm text-red-700">
                <AlertTriangle size={15} /> {historyActionError}
              </p>
            )}
            {loadingHistory ? (
              <div className="flex items-center gap-2 py-6 text-sm text-[var(--voc-text-soft)]">
                <Loader2 size={16} className="animate-spin" /> Đang tải...
              </div>
            ) : history.length === 0 ? (
              <p className="py-6 text-center text-sm text-[var(--voc-text-soft)]">Chưa có bài viết nào.</p>
            ) : (
              <div className="space-y-2">
                {history.map((item) => (
                  <div
                    key={item.submissionId}
                    className="flex w-full items-center gap-3 rounded-2xl border border-[var(--voc-border)] bg-[var(--voc-panel-muted)] px-4 py-3 text-left transition-all hover:-translate-y-0.5 hover:border-[var(--voc-accent)]/30"
                  >
                    <input
                      type="checkbox"
                      checked={selectedHistoryIds.has(item.submissionId)}
                      onChange={() => toggleHistorySelection(item.submissionId)}
                      aria-label={`Chọn bài viết ${item.promptTitle}`}
                      className="h-4 w-4 shrink-0 accent-[var(--voc-accent)]"
                    />
                    <button
                      type="button"
                      onClick={() => void openHistoryDetail(item.submissionId)}
                      className="flex min-w-0 flex-1 items-center justify-between gap-4 text-left"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--voc-text)]">{item.promptTitle}</p>
                        <p className="mt-0.5 text-xs text-[var(--voc-text-soft)]">
                          {item.promptTopic && <>{item.promptTopic} · </>}
                          {TASK_TYPE_LABELS[item.taskType]}
                          {item.promptSource !== 'preset' && <> · {PROMPT_SOURCE_LABELS[item.promptSource]}</>} ·{' '}
                          {formatDate(item.createdAtUtc)}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        {item.overall != null ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--voc-accent-soft)] px-3 py-1 text-sm font-bold text-[var(--voc-accent)]">
                            <CheckCircle2 size={13} /> {item.overall.toFixed(1)}
                          </span>
                        ) : (
                          <span className="text-xs text-[var(--voc-text-soft)]">Chưa có điểm</span>
                        )}
                      </div>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </MainLayout>
  )
}
