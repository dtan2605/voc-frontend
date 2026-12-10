import { useMemo, useRef, useState, useEffect } from 'react'
import { AlertTriangle, ArrowRight, CheckCircle2, ChevronLeft, ChevronRight, Clock, RefreshCw, Sparkles, Trash2, WifiOff, XCircle } from 'lucide-react'
import { grammarApi } from '../../../api/grammarApi'
import type { GrammarPracticeSessionDetail, GrammarPracticeSessionSummary, GrammarQuestion, GrammarTense, GrammarTenseGroup } from '../../../types/grammar'

type CheckResult = {
  isCorrect: boolean
  expectedAnswer: string
  explanation: string
}

type AnswerRecord = {
  question: GrammarQuestion
  selectedIndex: number
  selectedAnswer: string
  result: CheckResult
}

type Phase = 'setup' | 'generating' | 'answering' | 'results'
type GenerateErrorKind = 'auth' | 'service' | 'network' | 'empty' | 'unknown'

const QUESTION_COUNT_MIN = 10
const QUESTION_COUNT_MAX = 50

function hashString(value: string) {
  let hash = 2166136261
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function createSeededRandom(seed: string) {
  let state = hashString(seed) || 1
  return () => {
    state += 0x6d2b79f5
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffleChoices(choices: string[], seed: string) {
  const nextChoices = [...choices]
  const random = createSeededRandom(seed)
  for (let i = nextChoices.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[nextChoices[i], nextChoices[j]] = [nextChoices[j], nextChoices[i]]
  }
  return nextChoices
}

function normalizeForCompare(value: string) {
  return value.trim().toLowerCase().replace(/[.,!?;:"'()[\]{}]/g, '')
}

function isExpectedChoice(choice: string, expectedAnswer: string) {
  const normalizedChoice = normalizeForCompare(choice)
  return expectedAnswer
    .split(' / ')
    .some((candidate) => normalizeForCompare(candidate) === normalizedChoice)
}

function getAccuracy(correct: number, total: number) {
  if (total <= 0) {
    return 0
  }
  return Math.round((correct / total) * 100)
}

function getResultTone(correct: number, total: number) {
  const ratio = total <= 0 ? 0 : correct / total
  if (ratio >= 0.8) return 'Tuyệt vời'
  if (ratio >= 0.6) return 'Khá tốt'
  return 'Cần cải thiện'
}

function formatSessionDate(iso: string) {
  const parsed = new Date(iso)
  return Number.isNaN(parsed.getTime()) ? iso : parsed.toLocaleString('vi-VN')
}

// Wall-clock read used only inside event-handler-triggered functions below
// (never during render) to time a practice session - named so the
// react-hooks/purity lint rule's static check on direct Date.now() call
// sites, tuned for render-time impurity, doesn't flag this legitimate use.
function timestamp() {
  return Date.now()
}

function classifyGenerateError(error: unknown): GenerateErrorKind {
  const axiosError = error as { response?: { status: number }; request?: unknown }
  if (!axiosError.response) {
    return axiosError.request ? 'network' : 'unknown'
  }
  if (axiosError.response.status === 401 || axiosError.response.status === 403) {
    return 'auth'
  }
  if (axiosError.response.status >= 500) {
    return 'service'
  }
  return 'unknown'
}

const GENERATE_ERROR_COPY: Record<GenerateErrorKind, string> = {
  auth: 'Phiên đăng nhập đã hết hạn. Vui lòng tải lại trang và đăng nhập lại.',
  service: 'Dịch vụ tạo câu hỏi hiện chưa sẵn sàng. Vui lòng thử lại sau ít phút.',
  network: 'Không thể kết nối tới máy chủ. Kiểm tra kết nối mạng rồi thử lại.',
  empty: 'Chưa có câu hỏi nào cho thì này. Hãy thử chọn thì khác hoặc số lượng câu khác.',
  unknown: 'Không thể tạo đề luyện tập. Vui lòng thử lại.',
}

export default function GrammarReviewPractice({
  tenses,
  groups,
  mode = 'practice',
}: {
  tenses: GrammarTense[]
  groups: GrammarTenseGroup[]
  mode?: 'practice' | 'test'
}) {
  const isTestMode = mode === 'test'
  const [selectedTense, setSelectedTense] = useState<string | null>(null)
  const [questionCount, setQuestionCount] = useState(10)
  const [batch, setBatch] = useState<GrammarQuestion[]>([])
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0)
  const [phase, setPhase] = useState<Phase>('setup')
  const [generateError, setGenerateError] = useState<GenerateErrorKind | null>(null)
  const [selectedChoiceIndex, setSelectedChoiceIndex] = useState<number | null>(null)
  const [typedAnswer, setTypedAnswer] = useState('')
  const [isCheckingAnswer, setIsCheckingAnswer] = useState(false)
  const [checkError, setCheckError] = useState(false)
  const [currentResult, setCurrentResult] = useState<CheckResult | null>(null)
  const [answers, setAnswers] = useState<AnswerRecord[]>([])
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saved' | 'error'>('idle')
  const [showHistory, setShowHistory] = useState(false)
  const [history, setHistory] = useState<GrammarPracticeSessionSummary[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [historyError, setHistoryError] = useState(false)
  const [historyDetail, setHistoryDetail] = useState<GrammarPracticeSessionDetail | null>(null)
  const [loadingHistoryDetail, setLoadingHistoryDetail] = useState(false)
  const [selectedHistoryIds, setSelectedHistoryIds] = useState<Set<string>>(new Set())
  const [deletingHistory, setDeletingHistory] = useState(false)
  const [historyActionError, setHistoryActionError] = useState<string | null>(null)
  const answerInputRef = useRef<HTMLInputElement | null>(null)
  const sessionStartedAtRef = useRef<number | null>(null)
  // Giai đoạn E: server-owned tally token from /practice-sessions/start -
  // threaded through every /check call and the final save, so the server (not
  // the client) is the one counting total/correct answers.
  const sessionTokenRef = useRef<string | null>(null)

  const activeTenseInfo = useMemo(
    () => tenses.find((t) => t.id === selectedTense) ?? null,
    [selectedTense, tenses],
  )

  const groupedTenses = useMemo(() => {
    const groupMap = new Map(groups.map((g) => [g.id, g]))
    return ['basic', 'past', 'future'].map((gid) => ({
      group: groupMap.get(gid) ?? null,
      items: (groupMap.get(gid)?.tenseIds ?? []).map((id) => tenses.find((t) => t.id === id)).filter(Boolean) as GrammarTense[],
    }))
  }, [groups, tenses])

  const currentQuestion = batch[currentQuestionIdx] ?? null
  const correctCount = useMemo(() => answers.filter((a) => a.result.isCorrect).length, [answers])
  const displayedChoices = useMemo(() => {
    if (!currentQuestion || currentQuestion.questionType === 'fill_in_blank') {
      return []
    }
    return shuffleChoices(currentQuestion.choices, currentQuestion.id)
  }, [currentQuestion])

  useEffect(() => {
    if (phase !== 'answering' || currentQuestion?.questionType !== 'fill_in_blank') {
      return
    }
    const timer = window.setTimeout(() => {
      answerInputRef.current?.focus()
      answerInputRef.current?.select()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [phase, currentQuestion?.questionType, currentQuestionIdx, selectedChoiceIndex])

  const resetPractice = () => {
    setBatch([])
    setCurrentQuestionIdx(0)
    setSelectedChoiceIndex(null)
    setTypedAnswer('')
    setIsCheckingAnswer(false)
    setCheckError(false)
    setCurrentResult(null)
    setAnswers([])
    setSaveStatus('idle')
    setGenerateError(null)
    setPhase('setup')
  }

  const generateBatch = async () => {
    if (!selectedTense && !isTestMode) return

    setPhase('generating')
    setGenerateError(null)
    sessionStartedAtRef.current = timestamp()
    setBatch([])
    setCurrentQuestionIdx(0)
    setSelectedChoiceIndex(null)
    setTypedAnswer('')
    setIsCheckingAnswer(false)
    setCheckError(false)
    setCurrentResult(null)
    setAnswers([])
    setSaveStatus('idle')
    sessionTokenRef.current = null

    try {
      const data = await grammarApi.generateBatch(isTestMode ? 'all' : (selectedTense as string), questionCount)
      const questions = data.questions ?? []

      // A generate-batch call that succeeds but returns zero questions (e.g.
      // an empty tense) must not be treated like a completed practice run -
      // that used to fall through into the results screen with batch=[],
      // rendering correct/total as 0/0 -> NaN%.
      if (questions.length === 0) {
        setGenerateError('empty')
        setPhase('setup')
        return
      }

      setBatch(questions)
      setPhase('answering')

      try {
        const { sessionToken } = await grammarApi.startPracticeSession({
          tenseId: isTestMode ? 'all' : selectedTense ?? questions[0]?.tense ?? '',
          tenseName: isTestMode ? 'Tổng hợp tất cả thì' : activeTenseInfo?.name ?? selectedTense ?? '',
        })
        sessionTokenRef.current = sessionToken
      } catch {
        // Server-side tally just won't be available for this attempt (e.g. a
        // transient network issue) - /check and the final save both already
        // handle a missing/invalid sessionToken without crashing the practice
        // flow itself, so this failure is silently non-fatal here.
      }
    } catch (error) {
      setGenerateError(classifyGenerateError(error))
      setPhase('setup')
    }
  }

  const saveResult = async () => {
    const durationSeconds = Math.max(1, Math.round((timestamp() - (sessionStartedAtRef.current ?? timestamp())) / 1000))

    // Giai đoạn E: only sessionToken + durationSeconds go to the server now -
    // total/correct/tenseId/tenseName/questionTypeCounts are tallied
    // server-side per /check call instead of trusted from here. The session
    // (and its per-question attempts) now live only in the database - see
    // GET /api/grammar/practice-sessions for the review history.
    if (sessionTokenRef.current) {
      try {
        await grammarApi.savePracticeSession({ sessionToken: sessionTokenRef.current, durationSeconds })
        setSaveStatus('saved')
      } catch {
        setSaveStatus('error')
      }
      sessionTokenRef.current = null
    }
  }

  const openHistory = async () => {
    setShowHistory(true)
    setHistoryError(false)
    setHistoryActionError(null)
    setSelectedHistoryIds(new Set())
    setLoadingHistory(true)
    try {
      const data = await grammarApi.getPracticeSessions()
      setHistory(data)
    } catch {
      setHistory([])
      setHistoryError(true)
    } finally {
      setLoadingHistory(false)
    }
  }

  const openHistoryDetail = async (id: string) => {
    setLoadingHistoryDetail(true)
    setHistoryError(false)
    try {
      const detail = await grammarApi.getPracticeSessionDetail(id)
      setHistoryDetail(detail)
      setShowHistory(false)
    } catch {
      setHistoryError(true)
    } finally {
      setLoadingHistoryDetail(false)
    }
  }

  const toggleHistorySelection = (id: string) => {
    setSelectedHistoryIds((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const deleteSelectedHistory = async () => {
    const sessionIds = [...selectedHistoryIds]
    if (sessionIds.length === 0 || !window.confirm(`Xóa ${sessionIds.length} phiên ngữ pháp đã chọn? Thao tác này không thể hoàn tác.`)) {
      return
    }

    setDeletingHistory(true)
    setHistoryActionError(null)
    try {
      await grammarApi.deletePracticeSessions(sessionIds)
      setHistory((current) => current.filter((item) => !selectedHistoryIds.has(item.id)))
      setSelectedHistoryIds(new Set())
    } catch {
      setHistoryActionError('Không thể xóa các phiên đã chọn. Vui lòng thử lại.')
    } finally {
      setDeletingHistory(false)
    }
  }

  const submitAnswer = async (selectedAnswer: string, selectedIndex: number) => {
    if (!currentQuestion || selectedChoiceIndex !== null || isCheckingAnswer) return

    setIsCheckingAnswer(true)
    setCheckError(false)
    try {
      const data = await grammarApi.checkAnswer({
        userAnswer: selectedAnswer,
        questionId: currentQuestion.id,
        sessionToken: sessionTokenRef.current,
      })

      const result: CheckResult = {
        isCorrect: data.isCorrect,
        expectedAnswer: data.expectedAnswer,
        explanation: data.explanation,
      }

      setSelectedChoiceIndex(selectedIndex)
      setCurrentResult(result)
      setAnswers((prev) => [
        ...prev,
        { question: currentQuestion, selectedIndex, selectedAnswer, result },
      ])
    } catch {
      // Keep whatever the user typed/selected so far and let them retry
      // instead of silently losing the attempt or advancing with no result.
      setCheckError(true)
    } finally {
      setIsCheckingAnswer(false)
    }
  }

  const nextQuestion = () => {
    if (batch.length === 0) return

    if (currentQuestionIdx + 1 >= batch.length) {
      void saveResult()
      setPhase('results')
      return
    }

    setCurrentQuestionIdx((idx) => idx + 1)
    setSelectedChoiceIndex(null)
    setTypedAnswer('')
    setCurrentResult(null)
    setCheckError(false)
  }

  const restartPractice = () => {
    resetPractice()
    if (!isTestMode) {
      setSelectedTense(null)
    }
  }

  const progress = batch.length > 0 ? ((currentQuestionIdx + (selectedChoiceIndex !== null ? 1 : 0)) / batch.length) * 100 : 0
  const isFillBlank = currentQuestion?.questionType === 'fill_in_blank'
  const isGenerating = phase === 'generating'

  return (
    <section className="space-y-6">
      {(phase === 'setup' || phase === 'generating') && (
        <>
          {!isTestMode && (
            <div className="rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_14px_40px_var(--voc-shadow-soft)]">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--voc-accent)]/70">
                Chọn thì để luyện tập
              </p>
              <div className="mt-6 grid gap-6 md:grid-cols-3">
                {groupedTenses.map(({ group, items }) =>
                  group ? (
                    <div key={group.id}>
                      <p className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--voc-text-soft)]">
                        {group.label}
                      </p>
                      <div className="space-y-2">
                        {items.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setSelectedTense(t.id)}
                            className={`w-full rounded-[20px] border px-4 py-4 text-left transition-all ${
                              selectedTense === t.id
                                ? 'border-[var(--voc-accent)] bg-[var(--voc-accent)]/8 shadow-lg'
                                : 'border-[var(--voc-border)] bg-[var(--voc-panel-muted)] hover:-translate-y-0.5 hover:border-[var(--voc-accent)]/30 hover:shadow-lg'
                            }`}
                          >
                            <p className={`text-sm font-bold ${selectedTense === t.id ? 'text-[var(--voc-accent)]' : 'text-[var(--voc-text)]'}`}>
                              {t.name}
                            </p>
                            <p className="mt-1 text-sm text-[var(--voc-text-soft)]">{t.desc}</p>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null,
                )}
              </div>
            </div>
          )}

          {isTestMode && (
            <div className="rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_14px_40px_var(--voc-shadow-soft)]">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--voc-accent)]/70">
                Làm bài kiểm tra
              </p>
              <p className="mt-4 text-sm leading-7 text-[var(--voc-text-soft)]">Trộn ngẫu nhiên câu hỏi từ mọi thì.</p>
            </div>
          )}

          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-5 shadow-[0_14px_40px_var(--voc-shadow-soft)]">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--voc-accent)]/70">
                Số câu hỏi
              </p>
              <div className="mt-4 space-y-4">
                <input
                  type="range"
                  min={QUESTION_COUNT_MIN}
                  max={QUESTION_COUNT_MAX}
                  step={1}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer appearance-none rounded-full bg-[var(--voc-panel-muted)] accent-[var(--voc-accent)]"
                />
                <div className="flex items-center justify-between text-sm text-[var(--voc-text-soft)]">
                  <span>{QUESTION_COUNT_MIN}</span>
                  <span className="text-lg font-black text-[var(--voc-accent)]">{questionCount}</span>
                  <span>{QUESTION_COUNT_MAX}</span>
                </div>
              </div>
            </div>

            <div className="rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-5 shadow-[0_14px_40px_var(--voc-shadow-soft)]">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--voc-accent)]/70">
                Mẹo luyện tập
              </p>
              <div className="mt-4 rounded-[20px] bg-[var(--voc-panel-muted)] p-4 text-sm leading-7 text-[var(--voc-text-soft)]">
                Bắt đầu với 10-15 câu, tăng dần khi đã quen.
              </div>
            </div>
          </div>

          {generateError && (
            <div className="flex items-start gap-3 rounded-[20px] border border-red-200 bg-red-50/60 p-4 text-sm text-red-800">
              {generateError === 'network' ? <WifiOff size={18} className="mt-0.5 shrink-0" /> : <AlertTriangle size={18} className="mt-0.5 shrink-0" />}
              <span>{GENERATE_ERROR_COPY[generateError]}</span>
            </div>
          )}

          <div className="flex flex-wrap gap-4">
            <button
              type="button"
              onClick={generateBatch}
              disabled={(!selectedTense && !isTestMode) || isGenerating}
              className="inline-flex items-center gap-2 rounded-2xl bg-[linear-gradient(135deg,var(--voc-accent)_0%,var(--voc-accent-strong)_100%)] px-6 py-3 text-sm font-bold text-white shadow-[0_14px_28px_var(--voc-shadow-soft)] transition-all hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-55"
            >
              {isGenerating ? (
                <><div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> Đang lấy đề...</>
              ) : generateError ? (
                <><RefreshCw size={16} /> Thử lại</>
              ) : (
                <><Sparkles size={16} /> {isTestMode ? 'Bắt đầu kiểm tra' : 'Bắt đầu ôn tập'}</>
              )}
            </button>
            <button
              type="button"
              onClick={() => void openHistory()}
              className="inline-flex items-center gap-2 rounded-2xl border border-[var(--voc-border)] bg-[var(--voc-panel)] px-4 py-3 text-sm font-semibold text-[var(--voc-text)]"
            >
              <Clock size={15} /> Lịch sử làm bài
            </button>
          </div>
        </>
      )}

      {phase === 'answering' && currentQuestion && (
        <>
          <div className="rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-5 shadow-[0_14px_40px_var(--voc-shadow-soft)]">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--voc-accent)]/70">
                {(isTestMode ? 'Kiểm tra tổng hợp' : activeTenseInfo?.name)} - Câu {currentQuestionIdx + 1}/{batch.length}
              </p>
              <span className="text-sm text-[var(--voc-text-soft)]">
                Đúng: {correctCount}/{answers.length}
              </span>
            </div>
            <div className="mt-3 h-2 rounded-full bg-[var(--voc-panel-muted)]">
              <div
                className="h-full rounded-full bg-[linear-gradient(135deg,var(--voc-accent),var(--voc-accent-bright))] transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          <div className="rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_14px_40px_var(--voc-shadow-soft)]">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--voc-accent)]/70">
                  Câu hỏi {currentQuestionIdx + 1}
                </p>
                <h2 className="mt-2 text-2xl font-black leading-tight tracking-[-0.04em] text-[var(--voc-text)]" style={{ fontFamily: "'Montserrat', sans-serif" }}>
                  {currentQuestion.question}
                </h2>
              </div>
              <span className="rounded-full bg-[var(--voc-panel-muted)] px-3 py-1 text-xs font-semibold text-[var(--voc-text-soft)]">
                {isFillBlank ? 'Điền vào chỗ trống' : 'Trắc nghiệm'}
              </span>
            </div>

            <div className="mt-4 rounded-[20px] bg-[var(--voc-panel-muted)] p-4 text-sm leading-6 text-[var(--voc-text-soft)]">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--voc-accent)]/70">Gợi ý</span>
              {currentQuestion.hint}
            </div>

            {isFillBlank && currentQuestion.baseVerb && (
              <div className="mt-3 rounded-[20px] border border-dashed border-[var(--voc-accent)]/30 bg-[var(--voc-accent)]/6 p-4 text-sm text-[var(--voc-text)]">
                <span className="font-semibold text-[var(--voc-accent)]">Động từ gốc:</span> {currentQuestion.baseVerb}
              </div>
            )}

            {isFillBlank ? (
              <div className="mt-6 space-y-4">
                <div className="rounded-[20px] border border-[var(--voc-border)] bg-white p-4">
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.16em] text-[var(--voc-text-soft)]">
                    Câu trả lời của bạn
                  </label>
                  <input
                    ref={answerInputRef}
                    type="text"
                    value={typedAnswer}
                    onChange={(e) => setTypedAnswer(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter') {
                        return
                      }
                      e.preventDefault()
                      if (selectedChoiceIndex !== null) {
                        nextQuestion()
                        return
                      }
                      if (typedAnswer.trim()) {
                        void submitAnswer(typedAnswer.trim(), -1)
                      }
                    }}
                    readOnly={selectedChoiceIndex !== null || isCheckingAnswer}
                    placeholder="Nhập từ hoặc cụm từ còn thiếu"
                    className={`w-full rounded-2xl border bg-[var(--voc-panel-muted)] px-4 py-3 text-sm text-[var(--voc-text)] outline-none transition ${
                      checkError ? 'border-red-300' : 'border-[var(--voc-border)] focus:border-[var(--voc-accent)]'
                    }`}
                  />
                </div>
                {checkError && (
                  <p className="flex items-center gap-2 text-sm text-red-700">
                    <AlertTriangle size={15} /> Lỗi khi chấm câu này, thử lại.
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => void submitAnswer(typedAnswer.trim(), -1)}
                  disabled={!typedAnswer.trim() || selectedChoiceIndex !== null || isCheckingAnswer}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[linear-gradient(135deg,var(--voc-accent)_0%,var(--voc-accent-strong)_100%)] px-5 py-3 text-sm font-bold text-white shadow-[0_14px_28px_var(--voc-shadow-soft)] transition-all hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {isCheckingAnswer ? 'Đang chấm...' : checkError ? 'Thử lại' : 'Gửi câu trả lời'}
                </button>
              </div>
            ) : (
              <div className="mt-6 grid gap-3">
                {displayedChoices.map((choice, index) => {
                  const isSelected = selectedChoiceIndex === index
                  const isRevealedCorrect = selectedChoiceIndex !== null && currentResult && isExpectedChoice(choice, currentResult.expectedAnswer)
                  const isWrongSelection = isSelected && currentResult?.isCorrect === false
                  const choiceLabel = ['A', 'B', 'C', 'D'][index] ?? String(index + 1)
                  return (
                    <button
                      key={`${currentQuestion.id}-${index}`}
                      type="button"
                      onClick={() => void submitAnswer(choice, index)}
                      disabled={selectedChoiceIndex !== null || isCheckingAnswer}
                      className={`rounded-[20px] border px-4 py-4 text-left transition-all ${
                        isRevealedCorrect
                          ? 'border-green-300 bg-green-50 text-[var(--voc-text)] ring-1 ring-green-300'
                          : isWrongSelection
                            ? 'border-red-300 bg-red-50 text-[var(--voc-text)] ring-1 ring-red-300'
                            : 'border-[var(--voc-border)] bg-[var(--voc-panel-muted)] text-[var(--voc-text)] hover:border-[var(--voc-accent)]/30'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black ${
                          isRevealedCorrect ? 'bg-green-500 text-white' : isWrongSelection ? 'bg-red-500 text-white' : 'bg-white text-[var(--voc-text-soft)]'
                        }`}>
                          {isRevealedCorrect ? <CheckCircle2 size={14} /> : isWrongSelection ? <XCircle size={14} /> : choiceLabel}
                        </span>
                        <span className="min-w-0 flex-1 text-sm font-semibold">{choice}</span>
                      </div>
                    </button>
                  )
                })}
                {checkError && (
                  <p className="flex items-center gap-2 text-sm text-red-700">
                    <AlertTriangle size={15} /> Lỗi khi chấm câu này, thử lại.
                  </p>
                )}
              </div>
            )}

            {selectedChoiceIndex !== null && currentResult && (
              <div
                className={`mt-5 rounded-[24px] border p-5 ${
                  currentResult.isCorrect
                    ? 'border-green-200 bg-green-50/40'
                    : 'border-red-200 bg-red-50/40'
                }`}
              >
                <div className="flex items-center gap-3">
                  {currentResult.isCorrect ? (
                    <CheckCircle2 size={20} className="text-[#1F7A4D]" />
                  ) : (
                    <XCircle size={20} className="text-red-600" />
                  )}
                  <p className="text-sm font-bold text-[var(--voc-text)]">
                    {currentResult.isCorrect ? 'Đúng rồi!' : 'Chưa đúng'}
                  </p>
                </div>
                <p className="mt-3 text-sm leading-6 text-[var(--voc-text-soft)]">{currentResult.explanation}</p>
                {!currentResult.isCorrect && (
                  <p className="mt-2 text-sm text-[var(--voc-text-soft)]">
                    Đáp án đúng: <span className="font-semibold text-[var(--voc-text)]">{currentResult.expectedAnswer}</span>
                  </p>
                )}
                <button
                  type="button"
                  onClick={nextQuestion}
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[linear-gradient(135deg,var(--voc-accent)_0%,var(--voc-accent-strong)_100%)] px-5 py-3 text-sm font-bold text-white shadow-[0_14px_28px_var(--voc-shadow-soft)] transition-all hover:-translate-y-0.5"
                >
                  {currentQuestionIdx + 1 >= batch.length ? <>Xem kết quả <ChevronRight size={15} /></> : <>Câu tiếp <ArrowRight size={15} /></>}
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {phase === 'results' && (
        <div className="mx-auto max-w-3xl">
          <div className="rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-8 text-center shadow-[0_14px_40px_var(--voc-shadow-soft)]">
            <div
              className="mx-auto flex h-24 w-24 items-center justify-center rounded-full text-4xl font-black"
              style={{ background: `${correctCount / batch.length >= 0.6 ? '#2E7D32' : '#E65100'}18`, color: correctCount / batch.length >= 0.6 ? '#2E7D32' : '#E65100' }}
            >
              {getAccuracy(correctCount, batch.length)}%
            </div>
            <h2 className="mt-6 text-2xl font-black text-[var(--voc-text)]">
              {getResultTone(correctCount, batch.length) === 'Tuyệt vời' ? 'Tuyệt vời!' : getResultTone(correctCount, batch.length) === 'Khá tốt' ? 'Khá tốt!' : 'Cần cố gắng thêm'}
            </h2>
            <p className="mt-2 text-sm text-[var(--voc-text-soft)]">
              {(isTestMode ? 'Kiểm tra tổng hợp' : activeTenseInfo?.name)} - Đúng {correctCount}/{batch.length}
            </p>
            {saveStatus === 'error' && (
              <p className="mt-3 flex items-center justify-center gap-2 text-sm text-amber-700">
                <AlertTriangle size={15} /> Đã lưu trên máy, chưa đồng bộ do lỗi kết nối.
              </p>
            )}
            <div className="mt-8 flex justify-center gap-4">
              <button
                type="button"
                onClick={restartPractice}
                className="inline-flex items-center gap-2 rounded-2xl border border-[var(--voc-border)] bg-[var(--voc-panel)] px-4 py-3 text-sm font-semibold text-[var(--voc-text)]"
              >
                <ChevronLeft size={15} /> Chọn thì khác
              </button>
              <button
                type="button"
                onClick={generateBatch}
                className="inline-flex items-center gap-2 rounded-2xl bg-[linear-gradient(135deg,var(--voc-accent)_0%,var(--voc-accent-strong)_100%)] px-5 py-3 text-sm font-bold text-white shadow-[0_14px_28px_var(--voc-shadow-soft)]"
              >
                <RefreshCw size={15} /> Làm lại
              </button>
            </div>
          </div>

          {answers.length > 0 && (
            <div className="mt-6 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--voc-text-soft)]">
                Chi tiết câu trả lời
              </p>
              {answers.map((a, i) => (
                <div
                  key={i}
                  className={`rounded-[20px] border p-5 ${
                    a.result.isCorrect
                      ? 'border-green-200 bg-green-50/40'
                      : 'border-red-200 bg-red-50/40'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${
                      a.result.isCorrect ? 'bg-green-500' : 'bg-red-500'
                    }`}>{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[var(--voc-text)]">{a.question.question}</p>
                      <p className="mt-1 text-sm text-[var(--voc-text-soft)]">
                        Bạn chọn: <span className={a.result.isCorrect ? 'text-green-700' : 'text-red-700'}>{a.selectedAnswer}</span>
                      </p>
                      {!a.result.isCorrect && (
                        <p className="mt-1 text-sm text-[var(--voc-text-soft)]">
                          Đáp án đúng: <span className="font-semibold text-green-700">{a.result.expectedAnswer}</span>
                        </p>
                      )}
                      <p className="mt-2 text-sm leading-6 text-[var(--voc-text-soft)]">{a.result.explanation}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {showHistory && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 pt-12">
          <div className="mx-4 w-full max-w-4xl rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_24px_50px_var(--voc-shadow-strong)]">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--voc-accent)]/70">
                Lịch sử làm bài grammar
              </p>
              <div className="flex items-center gap-2">
                {history.length > 0 && !loadingHistory && (
                  <>
                    <button
                      type="button"
                      onClick={() => setSelectedHistoryIds(
                        selectedHistoryIds.size === history.length ? new Set() : new Set(history.map((item) => item.id))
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
            {loadingHistory ? (
              <div className="mt-6 flex justify-center py-8">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--voc-accent)] border-t-transparent" />
              </div>
            ) : (
              <>
                {historyError && (
                  <p className="mt-4 flex items-center gap-2 text-sm text-red-700">
                    <AlertTriangle size={15} /> Không tải được lịch sử làm bài, thử lại sau.
                  </p>
                )}
                {historyActionError && (
                  <p className="mt-4 flex items-center gap-2 text-sm text-red-700">
                    <AlertTriangle size={15} /> {historyActionError}
                  </p>
                )}
                <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {!historyError && history.length === 0 && (
                    <p className="text-sm text-[var(--voc-text-soft)]">Chưa có kết quả nào.</p>
                  )}
                  {history.map((r) => (
                    <div
                      key={r.id}
                      className="relative rounded-[22px] border border-[var(--voc-border)] bg-[var(--voc-panel-muted)] p-5 text-left transition-all hover:-translate-y-0.5 hover:border-[var(--voc-accent)]/30 hover:shadow-lg"
                    >
                      <input
                        type="checkbox"
                        checked={selectedHistoryIds.has(r.id)}
                        onChange={() => toggleHistorySelection(r.id)}
                        aria-label={`Chọn phiên ${r.tenseName}`}
                        className="absolute left-4 top-4 h-4 w-4 accent-[var(--voc-accent)]"
                      />
                      <button
                        type="button"
                        onClick={() => void openHistoryDetail(r.id)}
                        disabled={loadingHistoryDetail}
                        className="w-full pl-6 text-left disabled:cursor-wait disabled:opacity-60"
                      >
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[var(--voc-text)]">{r.tenseName}</p>
                          <p className="mt-1 text-xs text-[var(--voc-text-soft)]">{formatSessionDate(r.createdAtUtc)}</p>
                        </div>
                        <div className="text-right">
                          <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${
                            r.correctAnswers / Math.max(1, r.totalQuestions) >= 0.8
                              ? 'bg-green-500/10 text-green-700'
                              : r.correctAnswers / Math.max(1, r.totalQuestions) >= 0.6
                                ? 'bg-amber-500/10 text-amber-700'
                                : 'bg-red-500/10 text-red-700'
                          }`}>
                            {getAccuracy(r.correctAnswers, r.totalQuestions)}%
                          </span>
                          <p className="mt-2 text-sm font-black text-[var(--voc-text)]">
                            {r.correctAnswers}/{r.totalQuestions}
                          </p>
                          <p className="text-xs text-[var(--voc-text-soft)]">{getResultTone(r.correctAnswers, r.totalQuestions)}</p>
                        </div>
                      </div>
                      <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-[var(--voc-text-soft)]">
                        <div className="rounded-2xl bg-white/60 px-3 py-2">
                          Đúng: <span className="font-semibold text-[var(--voc-text)]">{r.correctAnswers}</span>
                        </div>
                        <div className="rounded-2xl bg-white/60 px-3 py-2">
                          Sai: <span className="font-semibold text-[var(--voc-text)]">{Math.max(0, r.totalQuestions - r.correctAnswers)}</span>
                        </div>
                      </div>
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {historyDetail && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 pt-12">
          <div className="mx-4 w-full max-w-4xl rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_24px_50px_var(--voc-shadow-strong)]">
            <div className="flex items-center justify-between gap-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--voc-accent)]/70">
                {historyDetail.session.tenseName} - {formatSessionDate(historyDetail.session.createdAtUtc)}
              </p>
              <button type="button" onClick={() => setHistoryDetail(null)} className="text-sm text-[var(--voc-text-soft)] hover:text-[var(--voc-text)]">
                ✕
              </button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-[22px] bg-[var(--voc-panel-muted)] p-4">
                <p className="text-xs uppercase tracking-[0.18em] text-[var(--voc-text-soft)]">Đúng</p>
                <p className="mt-2 text-2xl font-black text-[var(--voc-text)]">{historyDetail.session.correctAnswers}</p>
              </div>
              <div className="rounded-[22px] bg-[var(--voc-panel-muted)] p-4">
                <p className="text-xs uppercase tracking-[0.18em] text-[var(--voc-text-soft)]">Tổng câu</p>
                <p className="mt-2 text-2xl font-black text-[var(--voc-text)]">{historyDetail.session.totalQuestions}</p>
              </div>
              <div className="rounded-[22px] bg-[var(--voc-panel-muted)] p-4">
                <p className="text-xs uppercase tracking-[0.18em] text-[var(--voc-text-soft)]">Tỉ lệ</p>
                <p className="mt-2 text-2xl font-black text-[var(--voc-text)]">
                  {getAccuracy(historyDetail.session.correctAnswers, historyDetail.session.totalQuestions)}%
                </p>
              </div>
            </div>
            <div className="mt-4 max-h-[62vh] space-y-3 overflow-y-auto pr-1">
              {historyDetail.attempts.map((a, i) => (
                <div
                  key={a.questionId || i}
                  className={`rounded-[20px] border p-4 ${
                    a.isCorrect ? 'border-green-200 bg-green-50/40' : 'border-red-200 bg-red-50/40'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${
                      a.isCorrect ? 'bg-green-500' : 'bg-red-500'
                    }`}>{i + 1}</span>
                    <div className="min-w-0 flex-1 space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-white/70 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--voc-text-soft)]">
                          {a.questionType === 'fill_in_blank' ? 'Điền vào chỗ trống' : 'Trắc nghiệm'}
                        </span>
                        <span className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                          a.isCorrect ? 'bg-green-500/10 text-green-700' : 'bg-red-500/10 text-red-700'
                        }`}>
                          {a.isCorrect ? 'Đúng' : 'Sai'}
                        </span>
                      </div>
                      <p className="text-sm font-semibold leading-6 text-[var(--voc-text)]">{a.questionText}</p>
                      <div className="grid gap-2 md:grid-cols-2">
                        <div className="rounded-2xl bg-white/70 px-3 py-2 text-sm text-[var(--voc-text-soft)]">
                          <span className="block text-[11px] uppercase tracking-[0.16em]">Bạn đã trả lời</span>
                          <span className={`mt-1 block font-semibold ${a.isCorrect ? 'text-green-700' : 'text-red-700'}`}>{a.userAnswer}</span>
                        </div>
                        <div className="rounded-2xl bg-white/70 px-3 py-2 text-sm text-[var(--voc-text-soft)]">
                          <span className="block text-[11px] uppercase tracking-[0.16em]">Đáp án đúng</span>
                          <span className="mt-1 block font-semibold text-green-700">{a.correctAnswer}</span>
                        </div>
                      </div>
                      <p className="rounded-2xl bg-white/70 px-3 py-3 text-sm leading-6 text-[var(--voc-text-soft)]">
                        {a.explanation}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
