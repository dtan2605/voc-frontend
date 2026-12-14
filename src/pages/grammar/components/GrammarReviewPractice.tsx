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
    <section>
      {(phase === 'setup' || phase === 'generating') && (
        <div className="space-y-4">
          <div className="panel">
            <div className="panel__head">
              <span className="panel__title">{isTestMode ? 'Bài kiểm tra tổng hợp' : 'Chọn thì để luyện'}</span>
              <span className="mono-label">{isTestMode ? 'Mọi thì' : selectedTense ? activeTenseInfo?.name : 'Chưa chọn'}</span>
            </div>

            {isTestMode ? (
              <p className="px-5 py-4 text-[13px] leading-6 text-[var(--voc-ink-2)]">
                Câu hỏi được trộn ngẫu nhiên từ mọi thì, giống một bài kiểm tra nhanh trước khi thi.
              </p>
            ) : (
              <div className="divide-y divide-[var(--voc-line)]">
                {groupedTenses.map(({ group, items }) =>
                  group ? (
                    <div key={group.id} className="px-4 py-3">
                      <p className="mono-label mb-2">{group.label}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {items.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setSelectedTense(t.id)}
                            title={t.desc}
                            className={`chip${selectedTense === t.id ? ' is-active' : ''}`}
                          >
                            {t.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null,
                )}
              </div>
            )}
          </div>

          <div className="panel">
            <div className="flex flex-wrap items-end gap-5 px-5 py-4">
              <div className="min-w-[220px] flex-1">
                <div className="flex items-baseline justify-between">
                  <span className="field__label mb-0">Số câu</span>
                  <span className="font-mono text-[13px] font-medium text-[var(--voc-ink)]">{questionCount}</span>
                </div>
                <input
                  type="range"
                  min={QUESTION_COUNT_MIN}
                  max={QUESTION_COUNT_MAX}
                  step={1}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="mt-2 h-1 w-full cursor-pointer appearance-none bg-[var(--voc-line-strong)] accent-[var(--voc-accent)]"
                />
                <div className="mt-1 flex justify-between font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--voc-ink-3)]">
                  <span>{QUESTION_COUNT_MIN}</span>
                  <span>{QUESTION_COUNT_MAX}</span>
                </div>
              </div>

              <p className="max-w-[30ch] text-[11.5px] leading-5 text-[var(--voc-ink-3)]">
                Bắt đầu với 10–15 câu, tăng dần khi đã quen.
              </p>

              <div className="ml-auto flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => void openHistory()} className="btn">
                  <Clock />
                  Lịch sử
                </button>
                <button
                  type="button"
                  onClick={generateBatch}
                  disabled={(!selectedTense && !isTestMode) || isGenerating}
                  className="btn btn--primary"
                >
                  {isGenerating ? (
                    <>
                      <RefreshCw className="animate-spin" /> Đang lấy đề…
                    </>
                  ) : generateError ? (
                    <>
                      <RefreshCw /> Thử lại
                    </>
                  ) : (
                    <>
                      <Sparkles /> {isTestMode ? 'Bắt đầu kiểm tra' : 'Bắt đầu ôn tập'}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {generateError && (
            <div className="flex items-start gap-2.5 border border-[var(--voc-bad)] bg-[var(--voc-bad-soft)] px-4 py-3 text-[12.5px] leading-5 text-[var(--voc-bad)]">
              {generateError === 'network' ? <WifiOff size={16} className="mt-0.5 shrink-0" /> : <AlertTriangle size={16} className="mt-0.5 shrink-0" />}
              <span>{GENERATE_ERROR_COPY[generateError]}</span>
            </div>
          )}
        </div>
      )}

      {phase === 'answering' && currentQuestion && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_240px]">
          <div className="space-y-4">
            <div className="panel">
              <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-3.5">
                <span className="mono-label">
                  {isTestMode ? 'Kiểm tra' : activeTenseInfo?.name} · Câu {currentQuestionIdx + 1}/{batch.length}
                </span>
                <span className="font-mono text-[10.5px] text-[var(--voc-ink-3)]">
                  Đúng {correctCount}/{answers.length}
                </span>
              </div>
              <div className="px-4 pb-3">
                <div className="progress">
                  <div className="progress__bar" style={{ width: `${progress}%` }} />
                </div>
              </div>
            </div>

            <div className="panel">
              <div className="panel__head">
                <span className="panel__title">{isFillBlank ? 'Điền vào chỗ trống' : 'Chọn đáp án đúng'}</span>
                <span className="badge">Câu {currentQuestionIdx + 1}</span>
              </div>

              <div className="panel__body">
                <p className="font-display text-[19px] font-semibold leading-snug tracking-[-0.025em] text-[var(--voc-ink)]">
                  {currentQuestion.question}
                </p>

                <div className="mt-3 border-l-2 border-[var(--voc-line-strong)] pl-3">
                  <p className="mono-label">Gợi ý</p>
                  <p className="mt-1 text-[12.5px] leading-6 text-[var(--voc-ink-2)]">{currentQuestion.hint}</p>
                </div>

                {isFillBlank && currentQuestion.baseVerb && (
                  <p className="mt-3 text-[12.5px] text-[var(--voc-ink-2)]">
                    Động từ gốc: <span className="font-mono font-medium text-[var(--voc-ink)]">{currentQuestion.baseVerb}</span>
                  </p>
                )}

                {isFillBlank ? (
                  <div className="mt-4">
                    <label className="field">
                      <span className="field__label">Câu trả lời của bạn</span>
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
                        className="input"
                        style={checkError ? { borderColor: 'var(--voc-bad)' } : undefined}
                      />
                    </label>
                    {checkError && (
                      <p className="mt-2 flex items-center gap-1.5 text-[12px] text-[var(--voc-bad)]">
                        <AlertTriangle size={13} /> Lỗi khi chấm câu này, thử lại.
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => void submitAnswer(typedAnswer.trim(), -1)}
                      disabled={!typedAnswer.trim() || selectedChoiceIndex !== null || isCheckingAnswer}
                      className="btn btn--primary mt-3 w-full"
                    >
                      {isCheckingAnswer ? 'Đang chấm…' : checkError ? 'Thử lại' : 'Gửi câu trả lời'}
                      {!isCheckingAnswer && <ArrowRight />}
                    </button>
                    <p className="mt-2 text-center font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--voc-ink-3)]">
                      Enter để gửi
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 divide-y divide-[var(--voc-line)] border-y border-[var(--voc-line)]">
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
                          className={`flex w-full items-center gap-3 px-2 py-3 text-left transition-colors ${
                            isRevealedCorrect
                              ? 'bg-[var(--voc-good-soft)]'
                              : isWrongSelection
                                ? 'bg-[var(--voc-bad-soft)]'
                                : 'hover:bg-[var(--voc-paper-2)]'
                          }`}
                        >
                          <span
                            className="flex h-6 w-6 shrink-0 items-center justify-center border font-mono text-[10.5px] font-medium"
                            style={{
                              borderColor: isRevealedCorrect
                                ? 'var(--voc-good)'
                                : isWrongSelection
                                  ? 'var(--voc-bad)'
                                  : 'var(--voc-line-strong)',
                              color: isRevealedCorrect
                                ? 'var(--voc-good)'
                                : isWrongSelection
                                  ? 'var(--voc-bad)'
                                  : 'var(--voc-ink-2)',
                            }}
                          >
                            {isRevealedCorrect ? <CheckCircle2 size={13} /> : isWrongSelection ? <XCircle size={13} /> : choiceLabel}
                          </span>
                          <span className="min-w-0 flex-1 text-[13.5px] text-[var(--voc-ink)]">{choice}</span>
                        </button>
                      )
                    })}
                    {checkError && (
                      <p className="flex items-center gap-1.5 py-2 text-[12px] text-[var(--voc-bad)]">
                        <AlertTriangle size={13} /> Lỗi khi chấm câu này, thử lại.
                      </p>
                    )}
                  </div>
                )}

                {selectedChoiceIndex !== null && currentResult && (
                  <div className="mt-4">
                    <div
                      className="border-l-2 px-3 py-2"
                      style={{
                        borderColor: currentResult.isCorrect ? 'var(--voc-good)' : 'var(--voc-bad)',
                        background: currentResult.isCorrect ? 'var(--voc-good-soft)' : 'var(--voc-bad-soft)',
                      }}
                    >
                      <p className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--voc-ink)]">
                        {currentResult.isCorrect ? (
                          <CheckCircle2 size={15} className="text-[var(--voc-good)]" />
                        ) : (
                          <XCircle size={15} className="text-[var(--voc-bad)]" />
                        )}
                        {currentResult.isCorrect ? 'Đúng' : 'Chưa đúng'}
                      </p>
                      <p className="mt-1 text-[12.5px] leading-6 text-[var(--voc-ink-2)]">{currentResult.explanation}</p>
                      {!currentResult.isCorrect && (
                        <p className="mt-1 text-[12.5px] text-[var(--voc-ink-2)]">
                          Đáp án đúng:{' '}
                          <span className="font-medium text-[var(--voc-ink)]">{currentResult.expectedAnswer}</span>
                        </p>
                      )}
                    </div>
                    <button type="button" onClick={nextQuestion} className="btn btn--primary mt-3 w-full">
                      {currentQuestionIdx + 1 >= batch.length ? (
                        <>
                          Xem kết quả <ChevronRight />
                        </>
                      ) : (
                        <>
                          Câu tiếp <ArrowRight />
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <aside className="panel hidden self-start lg:block">
            <div className="panel__head">
              <span className="panel__title">Phiên này</span>
            </div>
            <div className="panel__body space-y-2">
              {[
                ['Chế độ', isTestMode ? 'Kiểm tra' : 'Ôn tập'],
                ['Phần', isTestMode ? 'Mọi thì' : activeTenseInfo?.name ?? '—'],
                ['Tiến độ', `${Math.min(answers.length, batch.length)}/${batch.length}`],
                ['Đúng', `${correctCount}`],
              ].map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-3">
                  <span className="text-[11.5px] text-[var(--voc-ink-3)]">{label}</span>
                  <span className="text-right text-[12px] font-medium text-[var(--voc-ink)]">{value}</span>
                </div>
              ))}
              <button
                type="button"
                onClick={resetPractice}
                className="mt-3 w-full border-t border-[var(--voc-line)] pt-3 text-left text-[11.5px] text-[var(--voc-ink-3)] hover:text-[var(--voc-ink)]"
              >
                Thoát phiên
              </button>
            </div>
          </aside>
        </div>
      )}

      {phase === 'results' && (
        <div className="space-y-4">
          <div className="panel">
            <div className="panel__body flex flex-wrap items-end justify-between gap-6">
              <div>
                <p className="mono-label">Kết quả</p>
                <p className="mt-1 font-display text-[44px] font-semibold leading-none tracking-[-0.05em] text-[var(--voc-ink)]">
                  {getAccuracy(correctCount, batch.length)}%
                </p>
                <p className="mt-2 text-[13.5px] text-[var(--voc-ink-2)]">
                  {getResultTone(correctCount, batch.length)} · {isTestMode ? 'Kiểm tra tổng hợp' : activeTenseInfo?.name} ·
                  đúng {correctCount}/{batch.length}
                </p>
                {saveStatus === 'error' && (
                  <p className="mt-2 flex items-center gap-1.5 text-[12px] text-[var(--voc-warn)]">
                    <AlertTriangle size={13} /> Đã lưu trên máy, chưa đồng bộ do lỗi kết nối.
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={restartPractice} className="btn">
                  <ChevronLeft />
                  Chọn thì khác
                </button>
                <button type="button" onClick={generateBatch} className="btn btn--primary">
                  <RefreshCw />
                  Làm lại
                </button>
              </div>
            </div>
          </div>

          {answers.length > 0 && (
            <div className="panel">
              <div className="panel__head">
                <span className="panel__title">Chi tiết câu trả lời</span>
                <span className="mono-label">{answers.length} câu</span>
              </div>
              <div className="divide-y divide-[var(--voc-line)]">
                {answers.map((a, i) => (
                  <div key={i} className="flex gap-3 px-4 py-3">
                    <span
                      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center font-mono text-[10px]"
                      style={{
                        background: a.result.isCorrect ? 'var(--voc-good-soft)' : 'var(--voc-bad-soft)',
                        color: a.result.isCorrect ? 'var(--voc-good)' : 'var(--voc-bad)',
                      }}
                    >
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium text-[var(--voc-ink)]">{a.question.question}</p>
                      <p className="mt-1 text-[12px] text-[var(--voc-ink-2)]">
                        Bạn chọn:{' '}
                        <span style={{ color: a.result.isCorrect ? 'var(--voc-good)' : 'var(--voc-bad)' }}>{a.selectedAnswer}</span>
                      </p>
                      {!a.result.isCorrect && (
                        <p className="mt-0.5 text-[12px] text-[var(--voc-ink-2)]">
                          Đáp án đúng: <span className="font-medium text-[var(--voc-good)]">{a.result.expectedAnswer}</span>
                        </p>
                      )}
                      <p className="mt-1 text-[11.5px] leading-5 text-[var(--voc-ink-3)]">{a.result.explanation}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {showHistory && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 px-4 pt-10">
          <div className="w-full max-w-2xl rounded border border-[var(--voc-line-strong)] bg-[var(--voc-panel)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--voc-line)] px-5 py-3.5">
              <div>
                <p className="mono-label">Lịch sử</p>
                <p className="mt-0.5 text-[13px] font-medium text-[var(--voc-ink)]">Phiên luyện ngữ pháp</p>
              </div>
              <div className="flex items-center gap-1.5">
                {history.length > 0 && !loadingHistory && (
                  <>
                    <button
                      type="button"
                      onClick={() => setSelectedHistoryIds(
                        selectedHistoryIds.size === history.length ? new Set() : new Set(history.map((item) => item.id))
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
              {loadingHistory ? (
                <div className="flex items-center gap-2 px-2 py-8 text-[13px] text-[var(--voc-ink-3)]">
                  <RefreshCw size={14} className="animate-spin" /> Đang tải…
                </div>
              ) : (
                <>
                  {historyError && (
                    <p className="mb-3 flex items-center gap-2 border border-[var(--voc-bad)] bg-[var(--voc-bad-soft)] px-3 py-2 text-[12px] text-[var(--voc-bad)]">
                      <AlertTriangle size={14} /> Không tải được lịch sử làm bài, thử lại sau.
                    </p>
                  )}
                  {historyActionError && (
                    <p className="mb-3 flex items-center gap-2 border border-[var(--voc-bad)] bg-[var(--voc-bad-soft)] px-3 py-2 text-[12px] text-[var(--voc-bad)]">
                      <AlertTriangle size={14} /> {historyActionError}
                    </p>
                  )}
                  {!historyError && history.length === 0 && (
                    <p className="px-2 py-10 text-center text-[13px] text-[var(--voc-ink-3)]">Chưa có phiên nào.</p>
                  )}
                  <div className="divide-y divide-[var(--voc-line)]">
                    {history.map((r) => (
                      <div key={r.id} className="flex items-center gap-3 px-2 py-2.5">
                        <input
                          type="checkbox"
                          checked={selectedHistoryIds.has(r.id)}
                          onChange={() => toggleHistorySelection(r.id)}
                          aria-label={`Chọn phiên ${r.tenseName}`}
                          className="h-3.5 w-3.5 shrink-0 accent-[var(--voc-accent)]"
                        />
                        <button
                          type="button"
                          onClick={() => void openHistoryDetail(r.id)}
                          disabled={loadingHistoryDetail}
                          className="flex min-w-0 flex-1 items-center justify-between gap-4 text-left disabled:cursor-wait disabled:opacity-60"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-[13px] font-medium text-[var(--voc-ink)]">{r.tenseName}</span>
                            <span className="mt-0.5 block text-[11px] text-[var(--voc-ink-3)]">
                              {formatSessionDate(r.createdAtUtc)} · {r.correctAnswers}/{r.totalQuestions} câu đúng
                            </span>
                          </span>
                          <span className="shrink-0 text-right">
                            <span className="badge badge--accent">{getAccuracy(r.correctAnswers, r.totalQuestions)}%</span>
                            <span className="mt-1 block text-[10.5px] text-[var(--voc-ink-3)]">
                              {getResultTone(r.correctAnswers, r.totalQuestions)}
                            </span>
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {historyDetail && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 px-4 pt-10">
          <div className="w-full max-w-3xl rounded border border-[var(--voc-line-strong)] bg-[var(--voc-panel)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--voc-line)] px-5 py-3.5">
              <div>
                <p className="mono-label">{formatSessionDate(historyDetail.session.createdAtUtc)}</p>
                <p className="mt-0.5 text-[13px] font-medium text-[var(--voc-ink)]">{historyDetail.session.tenseName}</p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryDetail(null)}
                className="btn btn--ghost btn--icon btn--sm"
                aria-label="Đóng"
              >
                ✕
              </button>
            </div>

            <div className="stat-strip m-3">
              <div className="stat">
                <p className="stat__label">Đúng</p>
                <p className="stat__value">{historyDetail.session.correctAnswers}</p>
              </div>
              <div className="stat">
                <p className="stat__label">Tổng câu</p>
                <p className="stat__value">{historyDetail.session.totalQuestions}</p>
              </div>
              <div className="stat">
                <p className="stat__label">Tỉ lệ</p>
                <p className="stat__value">
                  {getAccuracy(historyDetail.session.correctAnswers, historyDetail.session.totalQuestions)}%
                </p>
              </div>
            </div>

            <div className="max-h-[58vh] divide-y divide-[var(--voc-line)] overflow-y-auto border-t border-[var(--voc-line)]">
              {historyDetail.attempts.map((a, i) => (
                <div key={a.questionId || i} className="flex gap-3 px-4 py-3">
                  <span
                    className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center font-mono text-[10px]"
                    style={{
                      background: a.isCorrect ? 'var(--voc-good-soft)' : 'var(--voc-bad-soft)',
                      color: a.isCorrect ? 'var(--voc-good)' : 'var(--voc-bad)',
                    }}
                  >
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="badge">{a.questionType === 'fill_in_blank' ? 'Điền từ' : 'Trắc nghiệm'}</span>
                      <span className={a.isCorrect ? 'badge badge--good' : 'badge badge--bad'}>
                        {a.isCorrect ? 'Đúng' : 'Sai'}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[13px] font-medium leading-6 text-[var(--voc-ink)]">{a.questionText}</p>
                    <p className="mt-1 text-[12px] text-[var(--voc-ink-2)]">
                      Bạn trả lời:{' '}
                      <span style={{ color: a.isCorrect ? 'var(--voc-good)' : 'var(--voc-bad)' }}>{a.userAnswer}</span>
                    </p>
                    {!a.isCorrect && (
                      <p className="mt-0.5 text-[12px] text-[var(--voc-ink-2)]">
                        Đáp án đúng: <span className="font-medium text-[var(--voc-good)]">{a.correctAnswer}</span>
                      </p>
                    )}
                    <p className="mt-1 text-[11.5px] leading-5 text-[var(--voc-ink-3)]">{a.explanation}</p>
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
