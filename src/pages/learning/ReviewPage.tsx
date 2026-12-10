import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Clock3,
  Flame,
  RotateCcw,
  Volume2,
  XCircle,
} from 'lucide-react'
import MainLayout from '../../layouts/MainLayout'
import { useAuth } from '../../hooks/useAuth'
import { learningApi } from '../../api/learningApi'
import type { LearningSessionDetail, SubmitReviewResponse } from '../../types/learning'

function timestamp() {
  return Date.now()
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

export default function ReviewPage() {
  const navigate = useNavigate()
  const { sessionId } = useParams()
  const { isAuthenticated } = useAuth()
  const [sessionDetail, setSessionDetail] = useState<LearningSessionDetail | null>(null)
  const [currentWordId, setCurrentWordId] = useState<number | null>(null)
  const [answer, setAnswer] = useState('')
  const [feedback, setFeedback] = useState<SubmitReviewResponse | null>(null)
  const [pendingNextWordId, setPendingNextWordId] = useState<number | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const answerInputRef = useRef<HTMLInputElement | null>(null)
  const cardStartedAtRef = useRef<number | null>(null)

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/auth', { replace: true })
    }
  }, [isAuthenticated, navigate])

  // Reusable loader for the "move to next card" flow (moveNext below), which
  // needs to pass an explicit nextWordId. The mount/sessionId-change effect
  // has its own inlined copy (with a stale-response guard) rather than
  // calling this, since calling an outer async function from an effect body
  // can't be proven race-condition-safe by the effect's cleanup.
  const loadSession = async (nextWordId?: number | null) => {
    if (!sessionId) {
      navigate('/learning', { replace: true })
      return
    }

    setIsLoading(true)
    setError(null)

    try {
      const response = await learningApi.getSession(Number(sessionId))
      const fallbackNextId =
        response.nextItem?.vocabularyId ??
        response.items.find((item) => !item.reviewedInSession)?.vocabularyId ??
        null

      setSessionDetail(response)
      setCurrentWordId(nextWordId ?? fallbackNextId)
      setAnswer('')
      setFeedback(null)
      setPendingNextWordId(null)
      cardStartedAtRef.current = timestamp()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không thể tải phiên ôn tập.'
      setError(message)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    if (!sessionId) {
      navigate('/learning', { replace: true })
      return
    }

    let ignore = false

    void (async () => {
      setIsLoading(true)
      setError(null)
      try {
        const response = await learningApi.getSession(Number(sessionId))
        if (ignore) return
        const fallbackNextId =
          response.nextItem?.vocabularyId ??
          response.items.find((item) => !item.reviewedInSession)?.vocabularyId ??
          null

        setSessionDetail(response)
        setCurrentWordId(fallbackNextId)
        setAnswer('')
        setFeedback(null)
        setPendingNextWordId(null)
        cardStartedAtRef.current = timestamp()
      } catch (err) {
        if (ignore) return
        const message = err instanceof Error ? err.message : 'Không thể tải phiên ôn tập.'
        setError(message)
      } finally {
        if (!ignore) setIsLoading(false)
      }
    })()

    return () => {
      ignore = true
    }
  }, [sessionId, navigate])

  const currentCard = useMemo(
    () =>
      sessionDetail?.items.find((item) => item.vocabularyId === currentWordId && !item.reviewedInSession) ??
      sessionDetail?.nextItem ??
      null,
    [currentWordId, sessionDetail]
  )

  // Re-focus on every card change AND when feedback arrives (not just when
  // answer is still editable) - the input becomes read-only rather than
  // disabled once feedback is shown specifically so it can keep receiving
  // keydown events, letting a second Enter press advance to the next card
  // the same way the first Enter press submitted the answer.
  useEffect(() => {
    if (currentCard) {
      answerInputRef.current?.focus()
    }
  }, [currentCard, feedback])

  const submitAnswer = async () => {
    if (!sessionDetail || !currentCard || !answer.trim()) {
      return
    }

    setIsSubmitting(true)
    setError(null)

    try {
      const secondsSpent = Math.max(1, Math.round((timestamp() - (cardStartedAtRef.current ?? timestamp())) / 1000))
      const response = await learningApi.submitReview(sessionDetail.session.id, {
        vocabularyId: currentCard.vocabularyId,
        userAnswer: answer.trim(),
        secondsSpent,
      })

      const refreshed = await learningApi.getSession(sessionDetail.session.id)
      setSessionDetail(refreshed)
      setFeedback(response)
      setPendingNextWordId(response.nextItem?.vocabularyId ?? null)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không thể gửi câu trả lời.'
      setError(message)
    } finally {
      setIsSubmitting(false)
    }
  }

  const moveNext = async () => {
    if (!sessionDetail) {
      return
    }

    if (feedback?.sessionCompleted) {
      setCurrentWordId(null)
      setAnswer('')
      setFeedback(null)
      setPendingNextWordId(null)
      return
    }

    await loadSession(pendingNextWordId)
  }

  const hero = (
    <div className="grid gap-4 sm:grid-cols-4">
      <div className="rounded-[26px] bg-[linear-gradient(135deg,var(--voc-accent-strong)_0%,var(--voc-accent)_55%,var(--voc-accent-bright)_100%)] p-5 text-white shadow-[0_20px_44px_rgba(134,16,39,0.22)] sm:col-span-1">
        <Flame size={16} />
        <p className="mt-3 text-2xl font-black" style={{ fontFamily: "'Montserrat', sans-serif" }}>
          #{sessionDetail?.session.id ?? '--'}
        </p>
        <p className="mt-0.5 text-[11px] uppercase tracking-[0.18em] text-white/75">Phiên</p>
      </div>

      {[
        ['Tiến độ', `${sessionDetail?.session.completedItems ?? 0}/${sessionDetail?.session.totalItems ?? 0}`],
        ['Chuỗi hiện tại', String(sessionDetail?.session.currentStreak ?? 0)],
        ['Tốt nhất', String(sessionDetail?.session.bestStreak ?? 0)],
      ].map(([label, value]) => (
        <div key={label} className="rounded-[26px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-5 shadow-[0_12px_32px_var(--voc-shadow-soft)]">
          <p className="text-2xl font-black text-[var(--voc-text)]" style={{ fontFamily: "'Montserrat', sans-serif" }}>
            {value}
          </p>
          <p className="mt-0.5 text-[11px] uppercase tracking-[0.18em] text-[var(--voc-text-soft)]">{label}</p>
        </div>
      ))}
    </div>
  )

  return (
    <MainLayout
      eyebrow="Ôn tập"
      title="Trả lời thẻ ôn tập"
      description="Nhập câu trả lời rồi gửi để xem kết quả."
      hero={hero}
      actionSlot={
        <button
          type="button"
          onClick={() => navigate('/learning')}
          className="inline-flex items-center gap-2 rounded-2xl bg-[linear-gradient(135deg,var(--voc-accent)_0%,var(--voc-accent-strong)_100%)] px-4 py-3 text-sm font-bold text-white shadow-[0_14px_28px_var(--voc-shadow-soft)]"
        >
          <ArrowLeft size={16} />
          Quay lại
        </button>
      }
    >
      {error && (
        <div className="mb-6 rounded-3xl border border-[var(--voc-border)] bg-[var(--voc-accent-soft)] px-5 py-4 text-sm text-[var(--voc-accent)]">
          {error}
        </div>
      )}

      {isLoading || !sessionDetail ? (
        <section className="rounded-[32px] border border-dashed border-[var(--voc-border)] bg-[var(--voc-panel)] px-5 py-20 text-center text-sm text-[var(--voc-text-soft)]">
          Đang tải...
        </section>
      ) : (
        <section className="grid gap-6 xl:grid-cols-[1.08fr_0.92fr]">
          <div className="space-y-6">
            {currentCard ? (
              <div className="rounded-[30px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_18px_50px_var(--voc-shadow-soft)] sm:p-7">
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--voc-accent-soft)] px-3 py-1.5 text-xs font-bold text-[var(--voc-accent)]">
                    <Flame size={13} />
                    {currentCard.masteryScore}%
                  </span>
                  <button
                    type="button"
                    onClick={() => pronounceWord(currentCard.word)}
                    aria-label="Nghe phát âm"
                    className="inline-flex items-center justify-center rounded-full border border-[var(--voc-border)] bg-white p-2.5 text-[var(--voc-text)] transition-colors hover:bg-[var(--voc-accent-soft)] hover:text-[var(--voc-accent)]"
                  >
                    <Volume2 size={16} />
                  </button>
                </div>

                <div className="mt-6 text-center">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--voc-text-soft)]">
                    {currentCard.promptLabel}
                  </p>
                  <h3
                    className="mt-3 text-4xl font-black tracking-[-0.05em] text-[var(--voc-text)]"
                    style={{ fontFamily: "'Montserrat', sans-serif" }}
                  >
                    {currentCard.promptText}
                  </h3>
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 text-xs text-[var(--voc-text-soft)]">
                    {currentCard.partOfSpeech && (
                      <span className="rounded-full bg-[var(--voc-panel-muted)] px-2.5 py-1">{currentCard.partOfSpeech}</span>
                    )}
                    <span className="rounded-full bg-[var(--voc-panel-muted)] px-2.5 py-1">{currentCard.bandName}</span>
                    <span className="rounded-full bg-[var(--voc-panel-muted)] px-2.5 py-1">{currentCard.topicName}</span>
                  </div>
                  {currentCard.examplePreview && (
                    <p className="mx-auto mt-4 max-w-md text-sm italic leading-6 text-[var(--voc-text-soft)]">
                      "{currentCard.examplePreview}"
                    </p>
                  )}
                </div>

                <div className="mx-auto mt-7 max-w-md space-y-3">
                  <input
                    ref={answerInputRef}
                    value={answer}
                    onChange={(event) => setAnswer(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key !== 'Enter') return
                      event.preventDefault()
                      if (feedback) {
                        void moveNext()
                      } else if (answer.trim()) {
                        void submitAnswer()
                      }
                    }}
                    readOnly={Boolean(feedback)}
                    placeholder={currentCard.answerPlaceholder}
                    className="w-full rounded-2xl border border-[var(--voc-border)] bg-white px-4 py-3.5 text-center text-base font-semibold outline-none transition-all focus:border-[var(--voc-accent)] focus:ring-4 focus:ring-[var(--voc-accent)]/10 read-only:opacity-70"
                  />

                  {!feedback ? (
                    <button
                      type="button"
                      disabled={isSubmitting || !answer.trim()}
                      onClick={() => {
                        void submitAnswer()
                      }}
                      className="w-full rounded-2xl bg-[linear-gradient(135deg,var(--voc-accent)_0%,var(--voc-accent-strong)_100%)] px-5 py-3 text-sm font-bold text-white shadow-[0_14px_28px_var(--voc-shadow-soft)] disabled:cursor-not-allowed disabled:opacity-55"
                    >
                      {isSubmitting ? 'Đang kiểm tra...' : 'Gửi câu trả lời'}
                    </button>
                  ) : (
                    <div
                      className="rounded-[22px] border px-5 py-5"
                      style={{
                        borderColor: feedback.isCorrect ? 'rgba(31,122,77,0.24)' : 'rgba(197,30,58,0.24)',
                        background: feedback.isCorrect ? 'rgba(31,122,77,0.08)' : 'rgba(197,30,58,0.08)',
                      }}
                    >
                      <div className="flex items-center justify-center gap-2">
                        {feedback.isCorrect ? (
                          <CheckCircle2 size={20} className="text-[#1F7A4D]" />
                        ) : (
                          <XCircle size={20} className="text-[var(--voc-accent)]" />
                        )}
                        <p className="text-sm font-bold text-[var(--voc-text)]">
                          {feedback.isCorrect ? 'Đáp án đúng' : 'Chưa chính xác'}
                        </p>
                      </div>

                      {!feedback.isCorrect && (
                        <p className="mt-3 text-center text-sm text-[var(--voc-text-soft)]">
                          Đáp án đúng: <span className="font-bold text-[var(--voc-text)]">{feedback.expectedAnswer}</span>
                        </p>
                      )}

                      <div className="mt-4 grid grid-cols-2 gap-2.5">
                        <div className="rounded-2xl bg-white/70 px-3.5 py-2.5 text-center">
                          <p className="text-[11px] uppercase tracking-[0.1em] text-[var(--voc-text-soft)]">Thành thạo</p>
                          <p className="mt-1 text-sm font-bold text-[var(--voc-text)]">{feedback.updatedMasteryScore}%</p>
                        </div>
                        <div className="rounded-2xl bg-white/70 px-3.5 py-2.5 text-center">
                          <p className="text-[11px] uppercase tracking-[0.1em] text-[var(--voc-text-soft)]">Chuỗi / Tốt nhất</p>
                          <p className="mt-1 text-sm font-bold text-[var(--voc-text)]">{feedback.currentStreak} / {feedback.bestStreak}</p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          void moveNext()
                        }}
                        className="mt-4 w-full rounded-2xl bg-[linear-gradient(135deg,var(--voc-accent)_0%,var(--voc-accent-strong)_100%)] px-5 py-3 text-sm font-bold text-white shadow-[0_14px_28px_var(--voc-shadow-soft)]"
                      >
                        {feedback.sessionCompleted ? 'Kết thúc phiên' : 'Thẻ tiếp theo'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-[30px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_18px_50px_var(--voc-shadow-soft)] sm:p-7">
                <div className="flex flex-col items-center justify-center rounded-[24px] bg-[var(--voc-panel-muted)] px-5 py-16 text-center">
                  <CheckCircle2 size={34} className="text-[var(--voc-accent)]" />
                  <h2
                    className="mt-4 text-3xl font-black text-[var(--voc-text)]"
                    style={{ fontFamily: "'Montserrat', sans-serif" }}
                  >
                    Phiên đã hoàn thành
                  </h2>
                  <p className="mt-3 max-w-md text-sm leading-7 text-[var(--voc-text-soft)]">
                    Bắt đầu phiên mới để tiếp tục chuỗi ôn tập.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('/learning')}
                    className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-[linear-gradient(135deg,var(--voc-accent)_0%,var(--voc-accent-strong)_100%)] px-5 py-3 text-sm font-bold text-white shadow-[0_14px_28px_var(--voc-shadow-soft)]"
                  >
                    <RotateCcw size={15} />
                    Bắt đầu phiên khác
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-6">
            <div className="rounded-[30px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_18px_50px_var(--voc-shadow-soft)] sm:p-7">
              <div className="mb-4 flex items-center gap-3">
                <div className="rounded-2xl bg-[var(--voc-surface-strong)] p-2.5 text-[var(--voc-accent)]">
                  <Clock3 size={16} />
                </div>
                <p className="text-sm font-bold text-[var(--voc-text)]">Các thẻ trong phiên</p>
              </div>

              <div className="space-y-2">
                {sessionDetail.items.map((item, index) => {
                  const isCurrent = item.vocabularyId === currentCard?.vocabularyId
                  return (
                    <button
                      key={item.vocabularyId}
                      type="button"
                      disabled={item.reviewedInSession || Boolean(feedback)}
                      onClick={() => {
                        setCurrentWordId(item.vocabularyId)
                        setAnswer('')
                        cardStartedAtRef.current = timestamp()
                      }}
                      title={
                        item.reviewedInSession
                          ? `Bạn đã nhập: ${item.userAnswer || '—'}${item.reviewFeedback ? ` · ${item.reviewFeedback}` : ''}`
                          : undefined
                      }
                      className="flex w-full items-center gap-3 rounded-[16px] border px-3.5 py-2.5 text-left transition-all disabled:cursor-not-allowed"
                      style={{
                        borderColor: isCurrent ? 'rgba(197,30,58,0.28)' : 'var(--voc-border)',
                        background: isCurrent ? 'var(--voc-accent-soft)' : 'var(--voc-panel-muted)',
                      }}
                    >
                      {item.reviewedInSession ? (
                        item.sessionResult === 'correct' ? (
                          <CheckCircle2 size={16} className="shrink-0 text-[#1F7A4D]" />
                        ) : (
                          <XCircle size={16} className="shrink-0 text-[var(--voc-accent)]" />
                        )
                      ) : (
                        <Circle size={16} className="shrink-0 text-[var(--voc-text-soft)]" />
                      )}
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--voc-text)]">
                        {/* item.promptText, not item.word - promptText is
                            already direction-aware (Vietnamese in vi_to_en
                            mode), whereas .word is always the raw English
                            word and was leaking the answer for every
                            not-yet-answered card in the queue. */}
                        {index + 1}. {item.promptText}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </section>
      )}
    </MainLayout>
  )
}
