import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Flame,
  Loader2,
  Play,
  Sparkles,
  Volume2,
} from 'lucide-react'
import MainLayout from '../../layouts/MainLayout'
import { useAuth } from '../../hooks/useAuth'
import { learningApi } from '../../api/learningApi'
import { grammarApi } from '../../api/grammarApi'
import type { LearningProgressResponse } from '../../types/learning'
import type { GrammarPracticeSummaryResponse } from '../../types/grammar'

function pronounceWord(word: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !word.trim()) return
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(word)
  utterance.lang = 'en-US'
  utterance.rate = 0.92
  window.speechSynthesis.speak(utterance)
}

function greeting() {
  const hour = new Date().getHours()
  if (hour < 11) return 'Chào buổi sáng'
  if (hour < 14) return 'Chào buổi trưa'
  if (hour < 18) return 'Chào buổi chiều'
  return 'Chào buổi tối'
}

function formatToday() {
  return new Date().toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
  })
}

function shortDay(iso: string) {
  const parsed = new Date(iso)
  return Number.isNaN(parsed.getTime()) ? iso : parsed.toLocaleDateString('vi-VN', { day: '2-digit' })
}

export default function HomePage() {
  const navigate = useNavigate()
  const { user, fetchProfile, isAuthenticated } = useAuth()
  const [learning, setLearning] = useState<LearningProgressResponse | null>(null)
  const [grammar, setGrammar] = useState<GrammarPracticeSummaryResponse | null>(null)
  const [, setLoading] = useState(true)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/auth', { replace: true })
      return
    }
    if (!user) void fetchProfile()
  }, [fetchProfile, isAuthenticated, navigate, user])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    const [learningResult, grammarResult] = await Promise.allSettled([
      learningApi.getProgress(),
      grammarApi.getPracticeSummary(),
    ])
    if (learningResult.status === 'fulfilled') setLearning(learningResult.value)
    if (grammarResult.status === 'fulfilled') setGrammar(grammarResult.value)
    if (learningResult.status === 'rejected' && grammarResult.status === 'rejected') {
      setError('Chưa tải được dữ liệu học tập. Kiểm tra kết nối rồi thử lại.')
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    ;(() => {
      void load()
    })()
  }, [load])

  const startSession = async () => {
    setStarting(true)
    setError(null)
    try {
      const session = await learningApi.startSession({
        mode: 'mixed',
        direction: 'en_to_vi',
        itemCount: 10,
      })
      navigate(`/learning/review/${session.session.id}`)
    } catch {
      setError('Không thể bắt đầu phiên ôn tập lúc này. Thử lại sau ít phút.')
      setStarting(false)
    }
  }

  const overview = learning?.overview
  const hasHistory = (overview?.totalReviews ?? 0) > 0 || (overview?.totalSessions ?? 0) > 0
  const wordsInLibrary = useMemo(
    () => (learning?.bandProgress ?? []).reduce((sum, band) => sum + band.totalWords, 0),
    [learning]
  )

  const activity = useMemo(() => {
    const learningDays = learning?.dailyActivity ?? []
    const grammarDays = grammar?.dailyActivity ?? []
    const size = Math.max(learningDays.length, grammarDays.length)
    const days = Array.from({ length: size }, (_, index) => {
      const learningDay = learningDays[index]
      const grammarDay = grammarDays[index]
      return {
        date: learningDay?.date ?? grammarDay?.date ?? '',
        reviews: learningDay?.reviewCount ?? 0,
        questions: grammarDay?.questionCount ?? 0,
      }
    })
    return days.slice(-14)
  }, [learning, grammar])

  const maxActivity = Math.max(1, ...activity.map((day) => day.reviews + day.questions))
  const hasActivity = activity.some((day) => day.reviews + day.questions > 0)
  const weeklyReviews = activity.slice(-7).reduce((sum, day) => sum + day.reviews + day.questions, 0)
  const weeklyTarget = 50

  const focusWords = (learning?.focusWords ?? []).slice(0, 4)
  const weakTenses = useMemo(
    () => [...(grammar?.tenseProgress ?? [])].sort((a, b) => a.averageAccuracy - b.averageAccuracy).slice(0, 4),
    [grammar]
  )

  const recentSessions = (learning?.recentSessions ?? []).slice(0, 4)

  return (
    <MainLayout
      eyebrow="Hôm nay"
      title={`${greeting()}${user?.fullName ? `, ${user.fullName.split(' ').slice(-1)[0]}` : ''}.`}
      documentTitle="Hôm nay"
      description={`${formatToday()} · ${hasHistory ? 'Tiếp tục đúng việc còn dở, đừng học lại từ đầu.' : 'Bắt đầu bằng một phiên ngắn để hệ thống biết bạn đang ở đâu.'}`}
      actionSlot={
        <button type="button" onClick={() => navigate('/grammar')} className="btn">
          <BookOpen />
          Luyện ngữ pháp
        </button>
      }
    >
      {error && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded border border-[var(--voc-bad)] bg-[var(--voc-bad-soft)] px-4 py-3 text-[13px] text-[var(--voc-bad)]">
          <span>{error}</span>
          <button type="button" onClick={() => void load()} className="btn btn--sm">
            Thử lại
          </button>
        </div>
      )}

      <section className="page-section grid gap-4 lg:grid-cols-[1.45fr_0.55fr]">
        <div className="panel flex flex-col justify-between overflow-hidden">
          <div className="p-6 sm:p-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mono-label">{hasHistory ? 'Phiên đề xuất' : 'Bắt đầu'}</span>
              <span className="badge">{hasHistory ? '10 thẻ · Anh → Việt' : '10 thẻ đầu tiên'}</span>
            </div>

            <h2 className="mt-4 text-[clamp(1.6rem,2.6vw,2.3rem)] leading-[1.05] tracking-[-0.045em] text-[var(--voc-ink)]">
              {hasHistory
                ? 'Mười từ, khoảng bốn phút.'
                : 'Làm quen với cách ôn tập.'}
            </h2>

            <p className="mt-3 max-w-[54ch] text-[13.5px] leading-6 text-[var(--voc-ink-2)]">
              {hasHistory
                ? 'Hệ thống chọn từ theo mức thành thạo và lần ôn gần nhất. Trả lời xong mỗi thẻ, điểm sẽ tự cập nhật.'
                : 'Bạn sẽ thấy từ tiếng Anh, nhập nghĩa tiếng Việt. Đúng sai đều được ghi lại để phiên sau chọn từ phù hợp hơn.'}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => void startSession()} className="btn btn--primary" disabled={starting}>
                {starting ? <Loader2 className="animate-spin" /> : <Play />}
                {starting ? 'Đang chuẩn bị…' : hasHistory ? 'Bắt đầu phiên 10 thẻ' : 'Làm 10 thẻ đầu tiên'}
              </button>
              <button type="button" onClick={() => navigate('/vocabulary')} className="btn">
                Xem sổ từ
                <ArrowRight />
              </button>
            </div>
          </div>

          <div className="border-t border-[var(--voc-line)] bg-[var(--voc-paper-2)] px-6 py-4 sm:px-7">
            {focusWords.length > 0 ? (
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                <span className="mono-label">Từ cần chú ý</span>
                {focusWords.map((word) => (
                  <span key={word.vocabularyId} className="inline-flex items-center gap-1.5 text-[12.5px] text-[var(--voc-ink-2)]">
                    <button
                      type="button"
                      onClick={() => pronounceWord(word.word)}
                      className="text-[var(--voc-ink-3)] transition-colors hover:text-[var(--voc-accent)]"
                      aria-label={`Nghe ${word.word}`}
                    >
                      <Volume2 size={13} />
                    </button>
                    <span className="font-medium text-[var(--voc-ink)]">{word.word}</span>
                    <span className="text-[var(--voc-ink-3)]">· {word.masteryScore}%</span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[12.5px] text-[var(--voc-ink-3)]">
                {wordsInLibrary > 0
                  ? `${wordsInLibrary.toLocaleString('vi-VN')} từ trong sổ · chưa có từ nào được đánh dấu yếu.`
                  : 'Sổ từ đang trống. Quản trị viên cần nhập dữ liệu từ vựng trước.'}
              </p>
            )}
          </div>
        </div>

        {hasHistory ? (
        <div className="panel">
          <div className="panel__head">
            <span className="panel__title">Tuần này</span>
            <span className="mono-label">Mục tiêu {weeklyTarget} lượt</span>
          </div>
          <div className="panel__body">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="stat__value">{weeklyReviews}</p>
                <p className="mt-1 text-[11.5px] text-[var(--voc-ink-3)]">lượt ôn trong 7 ngày</p>
              </div>
              <Flame size={22} className="text-[var(--voc-accent)]" strokeWidth={1.5} />
            </div>
            <div className="progress mt-4">
              <div className="progress__bar" style={{ width: `${Math.min(100, (weeklyReviews / weeklyTarget) * 100)}%` }} />
            </div>
            <dl className="mt-5 space-y-2.5 border-t border-[var(--voc-line)] pt-4 text-[12.5px]">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--voc-ink-3)]">Chuỗi ngày</dt>
                <dd className="font-mono text-[12px] text-[var(--voc-ink)]">{overview?.currentStudyStreakDays ?? 0}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--voc-ink-3)]">Thành thạo TB</dt>
                <dd className="font-mono text-[12px] text-[var(--voc-ink)]">{overview?.averageMasteryScore ?? 0}%</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--voc-ink-3)]">Grammar chính xác</dt>
                <dd className="font-mono text-[12px] text-[var(--voc-ink)]">
                  {grammar?.overview.averageAccuracy ?? 0}%
                </dd>
              </div>
            </dl>
          </div>
        </div>
        ) : (
        <div className="panel">
          <div className="panel__head">
            <span className="panel__title">Cách hoạt động</span>
            <span className="mono-label">3 bước</span>
          </div>
          <div className="panel__body">
            <ol className="space-y-4">
              {[
                ['01', 'Mỗi thẻ là một từ', 'Bạn thấy từ tiếng Anh, gõ nghĩa tiếng Việt bạn nhớ.'],
                ['02', 'Đúng sai đều được lưu', 'Hệ thống ghi lại mức thành thạo của từng từ.'],
                ['03', 'Phiên sau chọn lại', 'Từ còn yếu quay lại sớm hơn, từ đã chắc thưa dần.'],
              ].map(([step, title, text]) => (
                <li key={step} className="flex gap-3">
                  <span className="font-mono text-[10.5px] text-[var(--voc-accent)]">{step}</span>
                  <span>
                    <span className="block text-[12.5px] font-medium text-[var(--voc-ink)]">{title}</span>
                    <span className="mt-0.5 block text-[11.5px] leading-5 text-[var(--voc-ink-3)]">{text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
        )}
      </section>

      {hasActivity && (
      <section className="page-section">
        <div className="section-head">
          <h2 className="section-head__title">Nhịp 14 ngày</h2>
          <span className="section-head__meta">Từ vựng + câu ngữ pháp</span>
        </div>
        <div className="panel mt-4 p-5">
            <div className="flex h-28 items-end gap-1.5" role="img" aria-label="Số lượt học mỗi ngày trong 14 ngày gần nhất">
              {activity.map((day) => {
                const total = day.reviews + day.questions
                const height = total === 0 ? 3 : Math.max(8, (total / maxActivity) * 100)
                return (
                  <div
                    key={day.date}
                    className="group relative flex h-full flex-1 flex-col items-center justify-end"
                    title={`${shortDay(day.date)}: ${day.reviews} từ vựng, ${day.questions} câu ngữ pháp`}
                  >
                    <span
                      className="w-full max-w-[26px] rounded-[2px] transition-colors"
                      style={{
                        height: `${height}%`,
                        background: total === 0 ? 'var(--voc-line)' : 'var(--voc-accent)',
                        opacity: total === 0 ? 0.6 : 0.85,
                      }}
                    />
                    <span className="absolute bottom-full mb-1 hidden whitespace-nowrap rounded border border-[var(--voc-line)] bg-[var(--voc-panel)] px-2 py-1 font-mono text-[9px] text-[var(--voc-ink)] shadow-sm group-hover:block">
                      {day.reviews + day.questions} lượt
                    </span>
                  </div>
                )
              })}
            </div>
            <div className="mt-2 flex justify-between font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--voc-ink-3)]">
              <span>{activity[0]?.date ? shortDay(activity[0].date) : ''}</span>
              <span>Hôm nay</span>
            </div>
          </div>
      </section>
      )}

      {hasHistory && (
      <section className="page-section grid gap-4 lg:grid-cols-2">
        <div className="panel">
          <div className="panel__head">
            <span className="panel__title">Từ nên ôn lại</span>
            <span className="mono-label">Theo mức thành thạo</span>
          </div>
          {focusWords.length > 0 ? (
            <div className="list">
              {focusWords.map((word) => (
                <button
                  type="button"
                  key={word.vocabularyId}
                  onClick={() => navigate(`/vocabulary/${word.vocabularyId}`)}
                  className="list-row"
                >
                  <span className="flex w-11 shrink-0 items-center justify-between font-mono text-[10px] text-[var(--voc-ink-3)]">
                    <span>{word.masteryScore}%</span>
                  </span>
                  <span className="list-row__main">
                    <span className="list-row__title">{word.word}</span>
                    <span className="list-row__meta">{word.meaning}</span>
                  </span>
                  <ArrowRight size={14} className="shrink-0 text-[var(--voc-ink-3)]" />
                </button>
              ))}
            </div>
          ) : (
            <div className="empty">
              <Sparkles size={20} />
              <p className="empty__title">
                {hasHistory ? 'Không còn từ yếu' : 'Chưa có từ nào cần ôn'}
              </p>
              <p className="empty__text">
                {hasHistory ? 'Mức thành thạo đang ổn. Làm thêm một phiên để giữ nhịp.' : 'Hoàn thành phiên đầu tiên để nhận danh sách từ cần chú ý.'}
              </p>
            </div>
          )}
        </div>

        <div className="panel">
          <div className="panel__head">
            <span className="panel__title">Ngữ pháp còn yếu</span>
            <button type="button" onClick={() => navigate('/grammar')} className="btn btn--ghost btn--sm">
              Mở ngữ pháp
              <ArrowRight />
            </button>
          </div>
          {weakTenses.length > 0 ? (
            <div className="list">
              {weakTenses.map((tense) => (
                <button
                  type="button"
                  key={tense.tenseId}
                  onClick={() => navigate('/grammar')}
                  className="list-row"
                >
                  <span className="list-row__main">
                    <span className="list-row__title">{tense.tenseName}</span>
                    <span className="list-row__meta">{tense.totalQuestions} câu đã làm</span>
                  </span>
                  <span className="flex w-24 items-center gap-2">
                    <span className="progress flex-1">
                      <span className="progress__bar" style={{ width: `${tense.averageAccuracy}%` }} />
                    </span>
                    <span className="w-8 text-right font-mono text-[11px] text-[var(--voc-ink-2)]">
                      {tense.averageAccuracy}%
                    </span>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="empty">
              <CheckCircle2 size={20} />
              <p className="empty__title">Chưa có dữ liệu ngữ pháp</p>
              <p className="empty__text">Làm một bài ngắn để biết thì nào đang yếu.</p>
              <button type="button" onClick={() => navigate('/grammar')} className="btn btn--sm mt-2">
                Luyện ngữ pháp
              </button>
            </div>
          )}
        </div>
      </section>
      )}

      {recentSessions.length > 0 && (
      <section className="page-section">
        <div className="section-head">
          <h2 className="section-head__title">Phiên gần đây</h2>
          <button type="button" onClick={() => navigate('/learning')} className="btn btn--ghost btn--sm">
            Tất cả phiên
            <ArrowRight />
          </button>
        </div>
        <div className="table-wrap panel mt-4">
            <table className="table">
              <thead>
                <tr>
                  <th>Phiên</th>
                  <th>Chiều</th>
                  <th>Tiến độ</th>
                  <th>Trạng thái</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {recentSessions.map((session) => (
                  <tr key={session.id}>
                    <td className="font-mono text-[12px]">#{session.id}</td>
                    <td className="text-[var(--voc-ink-2)]">
                      {session.direction === 'en_to_vi' ? 'Anh → Việt' : 'Việt → Anh'}
                    </td>
                    <td>
                      <span className="inline-flex items-center gap-2">
                        <span className="progress w-24">
                          <span
                            className="progress__bar"
                            style={{
                              width: `${session.totalItems ? (session.completedItems / session.totalItems) * 100 : 0}%`,
                            }}
                          />
                        </span>
                        <span className="font-mono text-[11px] text-[var(--voc-ink-3)]">
                          {session.completedItems}/{session.totalItems}
                        </span>
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${session.status === 'Completed' ? 'badge--good' : ''}`}>
                        {session.status === 'Completed' ? 'Hoàn thành' : 'Đang học'}
                      </span>
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={() => navigate(`/learning/review/${session.id}`)}
                        className="btn btn--ghost btn--sm"
                      >
                        {session.status === 'Completed' ? 'Xem lại' : 'Tiếp tục'}
                        <ArrowRight />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
      </section>
      )}
    </MainLayout>
  )
}
