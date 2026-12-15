import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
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
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !word.trim()) return
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(word)
  utterance.lang = 'en-US'
  utterance.rate = 0.92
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
      setError(err instanceof Error ? err.message : 'Không thể tải phiên ôn tập.')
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
        setError(err instanceof Error ? err.message : 'Không thể tải phiên ôn tập.')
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

  useEffect(() => {
    if (currentCard) {
      answerInputRef.current?.focus()
    }
  }, [currentCard, feedback])

  const submitAnswer = async () => {
    if (!sessionDetail || !currentCard || !answer.trim()) return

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
      setError(err instanceof Error ? err.message : 'Không thể gửi câu trả lời.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const moveNext = async () => {
    if (!sessionDetail) return

    if (feedback?.sessionCompleted) {
      setCurrentWordId(null)
      setAnswer('')
      setFeedback(null)
      setPendingNextWordId(null)
      return
    }

    await loadSession(pendingNextWordId)
  }

  const session = sessionDetail?.session
  const progressPercent = session?.totalItems ? (session.completedItems / session.totalItems) * 100 : 0

  return (
    <MainLayout
      eyebrow="Ôn tập"
      title={`Phiên #${session?.id ?? '—'}`}
      description="Gõ câu trả lời, nhấn Enter để kiểm tra, Enter lần nữa để sang thẻ tiếp theo."
      actionSlot={
        <button type="button" onClick={() => navigate('/learning')} className="btn">
          <ArrowLeft />
          Thoát phiên
        </button>
      }
    >
      {error && (
        <div className="mt-5 rounded border border-[var(--voc-bad)] bg-[var(--voc-bad-soft)] px-4 py-3 text-[13px] text-[var(--voc-bad)]">
          {error}
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-4">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="font-mono text-[11px] text-[var(--voc-ink-3)]">
            {session?.completedItems ?? 0}/{session?.totalItems ?? 0}
          </span>
          <div className="progress flex-1">
            <div className="progress__bar" style={{ width: `${progressPercent}%` }} />
          </div>
        </div>
        <div className="flex items-center gap-3 font-mono text-[11px] text-[var(--voc-ink-2)]">
          <span className="inline-flex items-center gap-1" title="Số câu đúng liên tiếp">
            <Flame size={13} className="text-[var(--voc-accent)]" />
            Chuỗi {session?.currentStreak ?? 0}
          </span>
          <span className="text-[var(--voc-ink-3)]">· tốt nhất {session?.bestStreak ?? 0}</span>
        </div>
      </div>

      {isLoading || !sessionDetail ? (
        <div className="empty panel mt-6">
          <p className="empty__title">Đang tải phiên…</p>
        </div>
      ) : (
        <section className="mt-6 grid gap-4 xl:grid-cols-[1.35fr_0.65fr]">
          <div>
            {currentCard ? (
              <div className="panel">
                <div className="panel__head">
                  <span className="mono-label">
                    {sessionDetail.session.direction === 'en_to_vi' ? 'Anh → Việt' : 'Việt → Anh'}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="badge">{currentCard.masteryScore}%</span>
                    <button
                      type="button"
                      onClick={() => pronounceWord(currentCard.word)}
                      className="btn btn--ghost btn--icon btn--sm"
                      aria-label="Nghe phát âm"
                    >
                      <Volume2 />
                    </button>
                  </div>
                </div>

                <div className="px-6 py-10 text-center sm:px-10 sm:py-14">
                  <h2 className="break-words font-display text-[clamp(2.4rem,6vw,4.2rem)] font-semibold leading-[1.02] tracking-[-0.055em] text-[var(--voc-ink)]">
                    {currentCard.promptText}
                  </h2>

                  <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
                    {currentCard.partOfSpeech && <span className="badge">{currentCard.partOfSpeech}</span>}
                    <span className="badge">{currentCard.bandName}</span>
                    <span className="badge">{currentCard.topicName}</span>
                  </div>

                  {currentCard.examplePreview && (
                    <p className="mx-auto mt-5 max-w-[46ch] border-l-2 border-[var(--voc-accent)] pl-3 text-left text-[13px] italic leading-6 text-[var(--voc-ink-2)]">
                      {currentCard.examplePreview}
                    </p>
                  )}
                </div>

                <div className="border-t border-[var(--voc-line)] p-5 sm:p-6">
                  <label className="field">
                    <span className="field__label">Câu trả lời của bạn</span>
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
                      placeholder={
                        sessionDetail.session.direction === 'en_to_vi'
                          ? 'Nhập nghĩa tiếng Việt'
                          : 'Nhập từ tiếng Anh'
                      }
                      className="input text-center text-[16px] font-medium"
                    />
                  </label>

                  {!feedback ? (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-[11.5px] text-[var(--voc-ink-3)]">
                        <span className="kbd">Enter</span> để kiểm tra
                      </p>
                      <button
                        type="button"
                        disabled={isSubmitting || !answer.trim()}
                        onClick={() => void submitAnswer()}
                        className="btn btn--primary"
                      >
                        {isSubmitting ? 'Đang kiểm tra…' : 'Kiểm tra'}
                      </button>
                    </div>
                  ) : (
                    <div className="mt-4">
                      <div
                        className="rounded border px-4 py-3"
                        style={{
                          borderColor: feedback.isCorrect ? 'var(--voc-good)' : 'var(--voc-bad)',
                          background: feedback.isCorrect ? 'var(--voc-good-soft)' : 'var(--voc-bad-soft)',
                        }}
                      >
                        <div className="flex items-center gap-2">
                          {feedback.isCorrect ? (
                            <CheckCircle2 size={16} className="text-[var(--voc-good)]" />
                          ) : (
                            <XCircle size={16} className="text-[var(--voc-bad)]" />
                          )}
                          <p className="text-[13px] font-semibold text-[var(--voc-ink)]">
                            {feedback.isCorrect ? 'Chính xác' : 'Chưa chính xác'}
                          </p>
                          <span className="ml-auto font-mono text-[11px] text-[var(--voc-ink-2)]">
                            thành thạo {feedback.updatedMasteryScore}%
                          </span>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                          <p className="text-[var(--voc-ink-2)]">
                            Bạn nhập: <span className="font-medium text-[var(--voc-ink)]">{feedback.userAnswer}</span>
                          </p>
                          {!feedback.isCorrect && (
                            <p className="text-[var(--voc-ink-2)]">
                              Đáp án: <span className="font-medium text-[var(--voc-ink)]">{feedback.expectedAnswer}</span>
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                        <p className="text-[11.5px] text-[var(--voc-ink-3)]">
                          <span className="kbd">Enter</span> để tiếp tục
                        </p>
                        <button type="button" onClick={() => void moveNext()} className="btn btn--primary">
                          {feedback.sessionCompleted ? 'Kết thúc phiên' : 'Thẻ tiếp theo'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="panel">
                <div className="empty py-16">
                  <CheckCircle2 size={26} className="text-[var(--voc-good)]" />
                  <p className="empty__title">Phiên đã hoàn thành</p>
                  <p className="empty__text">
                    {session?.completedItems ?? 0} thẻ đã trả lời · chuỗi tốt nhất {session?.bestStreak ?? 0}.
                  </p>
                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    <button type="button" onClick={() => navigate('/learning')} className="btn btn--primary">
                      <RotateCcw />
                      Phiên mới
                    </button>
                    <button type="button" onClick={() => navigate('/home')} className="btn">
                      Về tổng quan
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="panel self-start">
            <div className="panel__head">
              <span className="panel__title">Trong phiên này</span>
              <span className="mono-label">{session?.completedItems ?? 0}/{session?.totalItems ?? 0}</span>
            </div>
            <div className="list">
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
                    className="list-row"
                    style={{
                      background: isCurrent ? 'var(--voc-accent-soft)' : undefined,
                      cursor: item.reviewedInSession ? 'default' : undefined,
                    }}
                  >
                    <span className="w-5 shrink-0 text-right font-mono text-[10px] text-[var(--voc-ink-3)]">
                      {index + 1}
                    </span>
                    {item.reviewedInSession ? (
                      item.sessionResult === 'correct' ? (
                        <CheckCircle2 size={14} className="shrink-0 text-[var(--voc-good)]" />
                      ) : (
                        <XCircle size={14} className="shrink-0 text-[var(--voc-bad)]" />
                      )
                    ) : (
                      <Circle size={14} className="shrink-0 text-[var(--voc-ink-3)]" />
                    )}
                    <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-[var(--voc-ink)]">
                      {item.promptText}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-[var(--voc-ink-3)]">
                      {item.masteryScore}%
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        </section>
      )}
    </MainLayout>
  )
}
