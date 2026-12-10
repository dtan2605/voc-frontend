import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, ArrowLeft, History, Loader2, Mic, MicOff, RefreshCcw, RotateCcw, Trash2, Volume2, VolumeX } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import MainLayout from '../../layouts/MainLayout'
import { useAuth } from '../../hooks/useAuth'
import { speakingApi } from '../../api/speakingApi'
import type {
  CueCard,
  FeedbackCategory,
  SessionMode,
  SpeakingErrorItem,
  SpeakingPart,
  SpeakingRubricResult,
  SpeakingScoreBreakdown,
  SpeakingSessionResponse,
  SpeakingSessionSummary,
  SpeakingTurnResponse,
  ScoringStatus,
  WebSocketInbound,
} from '../../types/speaking'

type Role = 'idle' | 'listening' | 'thinking' | 'speaking' | 'connecting'

interface SessionConfig {
  part: SpeakingPart
  topic: string
  userGoal: string
  mode: SessionMode
  autoSpeak: boolean
}

interface TurnAnalysis {
  speakingSummary: string
  pronunciationSummary: string
  scoringStatus: ScoringStatus
  scores: SpeakingScoreBreakdown
  errors: SpeakingErrorItem[]
  rephrasing: string
}

const DEFAULT_AUDIO_MIME_TYPE = 'audio/webm;codecs=opus'

function buildWebSocketUrl(path: string, ticket?: string | null): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const configuredBase = import.meta.env.VITE_API_BASE_URL?.trim()
  const query = ticket ? `?ticket=${encodeURIComponent(ticket)}` : ''

  if (!configuredBase) {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${protocol}//${window.location.host}${normalizedPath}${query}`
  }

  const baseUrl = new URL(configuredBase, window.location.origin)
  const protocol = baseUrl.protocol === 'https:' ? 'wss:' : 'ws:'
  const basePath = baseUrl.pathname.replace(/\/$/, '').replace(/\/api$/, '')

  return `${protocol}//${baseUrl.host}${basePath}${normalizedPath}${query}`
}

/** Live microphone input level (0-1), used to make the mic button visibly
 * react while the user is actually speaking instead of only showing a
 * generic "recording" state - a small touch that makes the page feel like a
 * real conversation rather than a form with a record button. Degrades
 * silently (level stays 0) if the Web Audio API is unavailable. */
function useMicLevel(stream: MediaStream | null): number {
  const [level, setLevel] = useState(0)

  useEffect(() => {
    if (!stream) {
      // No explicit reset here - `level` already starts at 0, and the previous
      // effect's cleanup (below) resets it to 0 when a stream goes away, so
      // there is nothing to synchronously set when this effect starts idle.
      return
    }

    let cancelled = false
    let audioContext: AudioContext | null = null
    let rafId: number | null = null

    try {
      const AudioContextCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioContextCtor) return
      audioContext = new AudioContextCtor()
      const source = audioContext.createMediaStreamSource(stream)
      const analyser = audioContext.createAnalyser()
      analyser.fftSize = 256
      source.connect(analyser)
      const buffer = new Uint8Array(analyser.frequencyBinCount)

      const tick = () => {
        if (cancelled) return
        analyser.getByteTimeDomainData(buffer)
        let sumSquares = 0
        for (const value of buffer) {
          const normalized = (value - 128) / 128
          sumSquares += normalized * normalized
        }
        const rms = Math.sqrt(sumSquares / buffer.length)
        setLevel(Math.min(1, rms * 4))
        rafId = requestAnimationFrame(tick)
      }
      tick()
    } catch {
      // Web Audio unavailable - level just stays at whatever it already was (0 initially).
    }

    return () => {
      cancelled = true
      if (rafId != null) cancelAnimationFrame(rafId)
      void audioContext?.close().catch(() => {})
      setLevel(0)
    }
  }, [stream])

  return level
}

const CRITERIA_LABELS: Record<keyof SpeakingScoreBreakdown, string> = {
  fluencyAndCoherence: 'Fluency & Coherence',
  lexicalResource: 'Lexical Resource',
  grammaticalRangeAccuracy: 'Grammatical Range & Accuracy',
  pronunciation: 'Pronunciation',
  overall: 'Overall',
}

function AnalysisPanel({ analysis }: { analysis: TurnAnalysis }) {
  const criteriaOrder: (keyof SpeakingScoreBreakdown)[] = [
    'fluencyAndCoherence',
    'lexicalResource',
    'grammaticalRangeAccuracy',
    'pronunciation',
  ]
  const isPending = analysis.scoringStatus === 'pending'

  return (
    <section className="rounded-[32px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_18px_50px_var(--voc-shadow-soft)] sm:p-7">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--voc-accent)]/70">
          AI ước tính (luyện tập)
        </p>
        {isPending ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--voc-panel-muted)] px-3 py-1 text-xs font-semibold text-[var(--voc-text-soft)]">
            <Loader2 size={12} className="animate-spin" />
            Đang phân tích...
          </span>
        ) : (
          analysis.scores.overall != null && (
            <span className="rounded-full bg-[var(--voc-panel-muted)] px-3 py-1 text-sm font-bold text-[var(--voc-text)]">
              {analysis.scores.overall.toFixed(1)}
            </span>
          )
        )}
      </div>

      {analysis.scoringStatus === 'scoring_unavailable' ? (
        <p className="text-sm text-[var(--voc-accent)]">
          Không chấm được lượt này do lỗi AI - không phải 0 điểm, hãy thử lại.
        </p>
      ) : (
        <>
          <p className="mb-3 text-[11px] text-[var(--voc-text-soft)]">
            Điểm luyện tập do AI ước tính, không phải điểm chính thức.
          </p>
          <div className="mb-4 grid grid-cols-2 gap-2 text-xs">
            {criteriaOrder.map((key) => (
              <div key={key} className="flex items-center justify-between rounded-xl bg-[var(--voc-panel-muted)] px-3 py-2">
                <span className="text-[var(--voc-text-soft)]">{CRITERIA_LABELS[key]}</span>
                <span className="font-semibold text-[var(--voc-text)]">
                  {analysis.scores[key] != null ? analysis.scores[key]!.toFixed(1) : '···'}
                </span>
              </div>
            ))}
          </div>
        </>
      )}

      <p className="mb-2 text-sm text-[var(--voc-text)]">
        <span className="font-semibold">Nhận xét nội dung: </span>
        {analysis.speakingSummary || 'Đang chờ nhận xét...'}
      </p>
      <p className="mb-3 text-sm text-[var(--voc-text-soft)]">
        <span className="font-semibold text-[var(--voc-text)]">Nhận xét phát âm: </span>
        {analysis.pronunciationSummary}
      </p>

      {analysis.errors.length > 0 && (
        <div className="mb-3 space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--voc-text-soft)]">Lỗi cần lưu ý</p>
          {analysis.errors.map((err, index) => (
            <div key={index} className="rounded-xl bg-[var(--voc-panel-muted)] px-3 py-2 text-xs">
              <p className="font-semibold text-[var(--voc-text)]">{err.issue}</p>
              <p className="text-[var(--voc-text-soft)]">
                <span className="font-semibold text-[var(--voc-text)]">Sửa lại: </span>
                {err.correction}
              </p>
              {err.example && (
                <p className="italic text-[var(--voc-text-soft)]">
                  <span className="not-italic font-semibold text-[var(--voc-text)]">Ví dụ: </span>"{err.example}"
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {analysis.rephrasing && !isPending && (
        <div className="rounded-xl bg-[var(--voc-panel-muted)] px-3 py-2 text-xs">
          <p className="font-semibold text-[var(--voc-text)]">Gợi ý diễn đạt lại</p>
          <p className="text-[var(--voc-text-soft)]">{analysis.rephrasing}</p>
        </div>
      )}
    </section>
  )
}

const PART_LABELS: Record<SpeakingPart, string> = {
  part_1: 'Part 1',
  part_2: 'Part 2',
  part_3: 'Part 3',
}

function PartIndicator({ part }: { part: SpeakingPart }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-[var(--voc-panel-muted)] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.24em] text-[var(--voc-text-soft)]">
      Full mock test · {PART_LABELS[part]}
    </span>
  )
}

function CueCardPanel({ cueCard, prepSecondsLeft }: { cueCard: CueCard; prepSecondsLeft: number | null }) {
  return (
    <section className="rounded-[32px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_18px_50px_var(--voc-shadow-soft)] sm:p-7">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--voc-accent)]/70">Cue card - Part 2</p>
        {prepSecondsLeft != null && prepSecondsLeft > 0 && (
          <span className="rounded-full bg-[var(--voc-panel-muted)] px-3 py-1 text-sm font-bold text-[var(--voc-text)]">
            Chuẩn bị: {prepSecondsLeft}s
          </span>
        )}
      </div>
      <p className="mb-2 text-sm font-semibold text-[var(--voc-text)]">{cueCard.topic}</p>
      <ul className="list-disc space-y-1 pl-5 text-sm text-[var(--voc-text-soft)]">
        {cueCard.bulletPoints.map((point, index) => (
          <li key={index}>{point}</li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-[var(--voc-text-soft)]">
        {cueCard.prepSeconds}s chuẩn bị, nói 1-2 phút. Chạm quả cầu để bắt đầu.
      </p>
    </section>
  )
}

type RubricCriterionKey = 'fluencyAndCoherence' | 'lexicalResource' | 'grammaticalRangeAccuracy' | 'pronunciation'

const RUBRIC_CRITERIA: { key: RubricCriterionKey; label: string }[] = [
  { key: 'fluencyAndCoherence', label: 'Fluency & Coherence' },
  { key: 'lexicalResource', label: 'Lexical Resource' },
  { key: 'grammaticalRangeAccuracy', label: 'Grammatical Range & Accuracy' },
  { key: 'pronunciation', label: 'Pronunciation' },
]

const FEEDBACK_CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  score_too_high: 'Điểm quá cao so với thực tế',
  score_too_low: 'Điểm quá thấp so với thực tế',
  wrong_feedback: 'Nhận xét/gợi ý sai hoặc vô lý',
  technical_error: 'Lỗi kỹ thuật (không chấm được, kết quả trống...)',
  other: 'Khác',
}

function FeedbackReportForm({ sessionId }: { sessionId: string }) {
  const [open, setOpen] = useState(false)
  const [category, setCategory] = useState<FeedbackCategory>('score_too_high')
  const [comment, setComment] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<'idle' | 'sent' | 'error'>('idle')

  const handleSubmit = async () => {
    setSubmitting(true)
    const response = await speakingApi.reportFeedback(sessionId, {
      category,
      comment: comment.trim() || undefined,
    })
    setSubmitting(false)
    setResult(response ? 'sent' : 'error')
    if (response) {
      setComment('')
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-4 text-xs font-semibold text-[var(--voc-accent)] underline underline-offset-2 hover:opacity-80"
      >
        Báo lỗi điểm số này
      </button>
    )
  }

  return (
    <div className="mt-4 rounded-2xl border border-[var(--voc-border)] bg-[var(--voc-panel-muted)] p-4">
      <p className="mb-2 text-xs font-semibold text-[var(--voc-text)]">Báo lỗi điểm số</p>
      {result === 'sent' ? (
        <p className="text-xs text-[var(--voc-text-soft)]">Cảm ơn phản hồi, chúng tôi sẽ xem xét.</p>
      ) : (
        <>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value as FeedbackCategory)}
            className="mb-2 w-full rounded-lg border border-[var(--voc-border)] bg-[var(--voc-panel)] px-2 py-1.5 text-xs text-[var(--voc-text)]"
          >
            {Object.entries(FEEDBACK_CATEGORY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <textarea
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            placeholder="Mô tả thêm (không bắt buộc)"
            rows={2}
            className="mb-2 w-full rounded-lg border border-[var(--voc-border)] bg-[var(--voc-panel)] px-2 py-1.5 text-xs text-[var(--voc-text)]"
          />
          {result === 'error' && (
            <p className="mb-2 text-xs text-red-500">Gửi phản hồi thất bại, vui lòng thử lại.</p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="rounded-lg bg-[var(--voc-accent)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              {submitting ? 'Đang gửi...' : 'Gửi phản hồi'}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-[var(--voc-text-soft)]"
            >
              Đóng
            </button>
          </div>
        </>
      )}
    </div>
  )
}

function RubricResultPanel({
  rubric,
  sessionId,
}: {
  rubric: SpeakingRubricResult | null
  sessionId: string | null
}) {
  if (!rubric) {
    return (
      <section className="rounded-[32px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 text-center shadow-[0_18px_50px_var(--voc-shadow-soft)] sm:p-7">
        <Loader2 className="mx-auto mb-3 h-6 w-6 animate-spin text-[var(--voc-accent)]" />
        <p className="text-sm font-semibold text-[var(--voc-text)]">Đang chấm điểm bài thi của bạn...</p>
        <p className="mt-1 text-xs text-[var(--voc-text-soft)]">
          Kết quả sẽ tự hiện ra ở đây - không cần tải lại trang.
        </p>
      </section>
    )
  }

  // "passed" only once a real judged pilot has run and met the accuracy
  // thresholds - defaults to "not_evaluated" until then, so this banner is
  // what keeps the product honest about not having a validated score yet.
  const gatePassed = rubric.qualityGateStatus === 'passed'

  return (
    <section className="rounded-[32px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_18px_50px_var(--voc-shadow-soft)] sm:p-7">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--voc-accent)]/70">
          Kết quả mock test (AI ước tính)
        </p>
        {rubric.overall != null && (
          <span
            className={
              gatePassed
                ? 'rounded-full bg-[var(--voc-panel-muted)] px-3 py-1 text-lg font-bold text-[var(--voc-text)]'
                : 'rounded-full border border-dashed border-[var(--voc-border)] px-3 py-1 text-lg font-bold text-[var(--voc-text-soft)]'
            }
          >
            {rubric.overall.toFixed(1)}
          </span>
        )}
      </div>

      {!gatePassed ? (
        <div className="mb-4 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-2.5">
          <p className="text-xs font-semibold text-amber-600">
            🧪 Kết quả thử nghiệm, độ tin cậy thấp
          </p>
          <p className="mt-1 text-[11px] text-[var(--voc-text-soft)]">
            Chưa đối chiếu với giám khảo thật - chỉ mang tính tham khảo, đừng dùng để quyết định ngày thi.
          </p>
        </div>
      ) : (
        <p className="mb-4 text-[11px] text-[var(--voc-text-soft)]">
          Đây là điểm AI ước tính, không phải điểm IELTS chính thức.
        </p>
      )}

      {rubric.status === 'scoring_unavailable' ? (
        <p className="text-sm text-[var(--voc-accent)]">
          Không chấm được bài thi do lỗi AI - không phải 0 điểm, hãy làm lại.
        </p>
      ) : (
        <div className="space-y-3">
          {RUBRIC_CRITERIA.map(({ key, label }) => {
            const criterion = rubric[key]
            return (
              <div key={key} className="rounded-xl bg-[var(--voc-panel-muted)] px-4 py-3">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-sm font-semibold text-[var(--voc-text)]">{label}</span>
                  <span className="text-sm font-bold text-[var(--voc-text)]">
                    {criterion.band != null ? criterion.band.toFixed(1) : 'Chưa khả dụng'}
                    {criterion.confidence != null && (
                      <span className="ml-2 text-[10px] font-normal text-[var(--voc-text-soft)]">
                        (độ tin cậy {(criterion.confidence * 100).toFixed(0)}%)
                      </span>
                    )}
                  </span>
                </div>
                {criterion.evidence.length > 0 && (
                  <>
                    <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--voc-text-soft)]">Bằng chứng</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-[var(--voc-text-soft)]">
                      {criterion.evidence.map((item, index) => (
                        <li key={index}>{item}</li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )
          })}
        </div>
      )}

      <p className="mt-4 text-[10px] text-[var(--voc-text-soft)]">
        rubric {rubric.rubricVersion} · model {rubric.modelVersion} · prompt {rubric.promptVersion}
      </p>

      {sessionId && <FeedbackReportForm sessionId={sessionId} />}
    </section>
  )
}

interface ConversationEntry {
  key: string
  speaker: 'ai' | 'user'
  text: string
  pending?: boolean
}

function ConversationTranscript({ entries }: { entries: ConversationEntry[] }) {
  const scrollRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [entries])

  if (entries.length === 0) {
    return (
      <section className="rounded-[32px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 text-center shadow-[0_18px_50px_var(--voc-shadow-soft)] sm:p-7">
        <p className="text-sm text-[var(--voc-text-soft)]">Cuộc trò chuyện sẽ hiện ở đây.</p>
      </section>
    )
  }

  return (
    <section className="rounded-[32px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-4 shadow-[0_18px_50px_var(--voc-shadow-soft)] sm:p-5">
      <div ref={scrollRef} className="max-h-[420px] space-y-3 overflow-y-auto px-2 py-2">
        {entries.map((entry) => (
          <div key={entry.key} className={`flex ${entry.speaker === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-6 ${
                entry.speaker === 'user'
                  ? 'bg-[var(--voc-accent)] text-white'
                  : 'bg-[var(--voc-panel-muted)] text-[var(--voc-text)]'
              } ${entry.pending ? 'opacity-70' : ''}`}
            >
              {entry.text}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function ensureAudioConstraints(): MediaStreamConstraints {
  return {
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      sampleRate: 48000,
      channelCount: 1,
    },
    video: false,
  }
}

async function getSupportedMimeType(): Promise<string> {
  const types = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ]
  for (const type of types) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) {
      return type
    }
  }
  return DEFAULT_AUDIO_MIME_TYPE
}

function RoleBadge({ role }: { role: Role }) {
  const label = {
    idle: 'Sẵn sàng',
    listening: 'Đang nghe',
    thinking: 'Đang suy nghĩ',
    speaking: 'Đang nói',
    connecting: 'Đang kết nối',
  }[role]

  const dotColor = {
    idle: 'bg-[var(--voc-text-soft)]',
    listening: 'bg-[#16a34a]',
    thinking: 'bg-[#eab308]',
    speaking: 'bg-[var(--voc-accent)]',
    connecting: 'bg-[#3b82f6]',
  }[role]

  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-[var(--voc-panel-muted)] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.24em] text-[var(--voc-text-soft)]">
      <span className={`inline-flex h-2.5 w-2.5 rounded-full ${dotColor}`} />
      {label}
    </span>
  )
}

function SessionConfigPanel({
  onStart,
  disabled,
}: {
  onStart: (config: SessionConfig) => void
  disabled: boolean
}) {
  const [mode, setMode] = useState<SessionMode>('practice')
  const [part, setPart] = useState<SpeakingPart>('part_1')
  const [topic, setTopic] = useState('')
  const [userGoal, setUserGoal] = useState('')
  const [autoSpeak, setAutoSpeak] = useState(true)

  return (
    <div className="rounded-[32px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_18px_50px_var(--voc-shadow-soft)]">
      <h3 className="mb-4 text-sm font-semibold text-[var(--voc-text)]">Cấu hình phiên</h3>

      <div className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-[var(--voc-text-soft)] mb-1">
            Chế độ
          </label>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as SessionMode)}
            disabled={disabled}
            className="w-full rounded-xl border border-[var(--voc-border)] bg-[var(--voc-panel-muted)] px-3 py-2 text-sm text-[var(--voc-text)]"
          >
            <option value="practice">Luyện tập tự do - chọn một phần</option>
            <option value="full_test">Full mock test - đủ 3 phần, có điểm cuối bài</option>
          </select>
          {mode === 'full_test' && (
            <p className="mt-1 text-[11px] text-[var(--voc-text-soft)]">
              Tự chuyển Part 1 → 2 → 3, chấm điểm khi kết thúc.
            </p>
          )}
        </div>

        <div style={mode === 'full_test' ? { opacity: 0.5, pointerEvents: 'none' } : undefined}>
          <label className="block text-xs font-medium text-[var(--voc-text-soft)] mb-1">
            Phần Speaking
          </label>
          <select
            value={mode === 'full_test' ? 'part_1' : part}
            onChange={(e) => setPart(e.target.value as SpeakingPart)}
            disabled={disabled || mode === 'full_test'}
            className="w-full rounded-xl border border-[var(--voc-border)] bg-[var(--voc-panel-muted)] px-3 py-2 text-sm text-[var(--voc-text)]"
          >
            <option value="part_1">Part 1 - Giới thiệu & phỏng vấn</option>
            <option value="part_2">Part 2 - Bài nói dài</option>
            <option value="part_3">Part 3 - Thảo luận</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-[var(--voc-text-soft)] mb-1">
            Chủ đề (không bắt buộc)
          </label>
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            disabled={disabled}
            placeholder="ví dụ: Travel, Technology, Education"
            className="w-full rounded-xl border border-[var(--voc-border)] bg-[var(--voc-panel-muted)] px-3 py-2 text-sm text-[var(--voc-text)] placeholder:text-[var(--voc-text-soft)]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[var(--voc-text-soft)] mb-1">
            Mục tiêu của bạn (không bắt buộc)
          </label>
          <input
            type="text"
            value={userGoal}
            onChange={(e) => setUserGoal(e.target.value)}
            disabled={disabled}
            placeholder="ví dụ: Improve fluency, Practice vocabulary"
            className="w-full rounded-xl border border-[var(--voc-border)] bg-[var(--voc-panel-muted)] px-3 py-2 text-sm text-[var(--voc-text)] placeholder:text-[var(--voc-text-soft)]"
          />
        </div>

        <label className="flex items-center justify-between rounded-xl border border-[var(--voc-border)] bg-[var(--voc-panel-muted)] px-3 py-2.5">
          <span className="text-xs font-medium text-[var(--voc-text)]">AI tự động đọc phản hồi bằng giọng nói</span>
          <input
            type="checkbox"
            checked={autoSpeak}
            onChange={(e) => setAutoSpeak(e.target.checked)}
            disabled={disabled}
            className="h-4 w-4 accent-[var(--voc-accent)]"
          />
        </label>

        <button
          type="button"
          onClick={() => onStart({ part, topic, userGoal, mode, autoSpeak })}
          disabled={disabled}
          className="w-full rounded-xl bg-[var(--voc-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Bắt đầu phiên
        </button>
      </div>
    </div>
  )
}

const SESSION_MODE_LABELS: Record<SessionMode, string> = {
  practice: 'Luyện tập tự do',
  full_test: 'Full mock test',
}

function formatSessionDate(value: string): string {
  try {
    return new Date(value).toLocaleString('vi-VN')
  } catch {
    return value
  }
}

function turnToAnalysis(turn: SpeakingTurnResponse): TurnAnalysis {
  return {
    speakingSummary: turn.speakingSummary,
    pronunciationSummary: turn.pronunciationSummary,
    scoringStatus: turn.scoringStatus,
    scores: turn.scores,
    errors: turn.errors,
    rephrasing: turn.rephrasing,
  }
}

/** Read-only view of one past session, reusing the same panels shown live
 * (ConversationTranscript/AnalysisPanel/RubricResultPanel) so a learner sees
 * exactly the feedback - strengths, weaknesses, per-turn errors - they would
 * have seen at the time, not a stripped-down summary. */
function SessionHistoryDetail({ session, onBack }: { session: SpeakingSessionResponse; onBack: () => void }) {
  const entries = useMemo(() => {
    const result: { key: string; speaker: 'ai' | 'user'; text: string }[] = []
    session.turns.forEach((turn) => {
      result.push({ key: `${turn.turnId}-q`, speaker: 'ai', text: turn.question })
      result.push({ key: `${turn.turnId}-a`, speaker: 'user', text: turn.userTranscript })
    })
    return result
  }, [session.turns])

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--voc-text-soft)] hover:text-[var(--voc-text)]"
      >
        <ArrowLeft size={15} /> Quay lại lịch sử
      </button>

      <section className="rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_14px_40px_var(--voc-shadow-soft)]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[var(--voc-accent-soft)] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--voc-accent)]">
            {SESSION_MODE_LABELS[session.mode]}
          </span>
          <span className="rounded-full bg-[var(--voc-panel-muted)] px-2.5 py-1 text-[10px] font-semibold text-[var(--voc-text-soft)]">
            {PART_LABELS[session.part]}
          </span>
        </div>
        <h2 className="mt-2 text-xl font-black text-[var(--voc-text)]" style={{ fontFamily: "'Montserrat', sans-serif" }}>
          {session.topic}
        </h2>
        <p className="mt-1 text-xs text-[var(--voc-text-soft)]">{formatSessionDate(session.updatedAtUtc)}</p>
      </section>

      <ConversationTranscript entries={entries} />

      {session.rubricResult && <RubricResultPanel rubric={session.rubricResult} sessionId={session.sessionId} />}

      {session.turns.length > 0 && (
        <section className="space-y-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--voc-accent)]/70">
            Nhận xét theo từng lượt
          </p>
          {session.turns.map((turn, index) => (
            <div key={turn.turnId}>
              <p className="mb-2 text-xs font-semibold text-[var(--voc-text-soft)]">Lượt {index + 1}</p>
              <AnalysisPanel analysis={turnToAnalysis(turn)} />
            </div>
          ))}
        </section>
      )}
    </div>
  )
}

export default function AISpeakingPage() {
  const navigate = useNavigate()
  const { isAuthenticated } = useAuth()
  const [role, setRole] = useState<Role>('connecting')
  const [transcript, setTranscript] = useState('')
  const [assistant, setAssistant] = useState('')
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sessionConfig, setSessionConfig] = useState<SessionConfig | null>(null)
  const [lastAnalysis, setLastAnalysis] = useState<TurnAnalysis | null>(null)
  const [currentPart, setCurrentPart] = useState<SpeakingPart>('part_1')
  const [cueCard, setCueCard] = useState<CueCard | null>(null)
  const [rubricResult, setRubricResult] = useState<SpeakingRubricResult | null>(null)
  const [sessionCompleted, setSessionCompleted] = useState(false)
  const [prepSecondsLeft, setPrepSecondsLeft] = useState<number | null>(null)
  const [completedTurns, setCompletedTurns] = useState<SpeakingTurnResponse[]>([])
  const [autoSpeak, setAutoSpeak] = useState(true)
  const [showHistory, setShowHistory] = useState(false)
  const [history, setHistory] = useState<SpeakingSessionSummary[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [historyDetail, setHistoryDetail] = useState<SpeakingSessionResponse | null>(null)
  const [selectedHistoryIds, setSelectedHistoryIds] = useState<Set<string>>(new Set())
  const [deletingHistory, setDeletingHistory] = useState(false)
  const [historyActionError, setHistoryActionError] = useState<string | null>(null)
  // Mirrors recordingRef for rendering - refs must not be read during render
  // (React hooks rule react-hooks/refs), so the JSX below reads this state
  // instead of recordingRef.current directly.
  const [isRecording, setIsRecordingState] = useState(false)
  const [micStream, setMicStream] = useState<MediaStream | null>(null)
  const micLevel = useMicLevel(micStream)
  // Read from a callback (playAssistantAudio) that must stay referentially
  // stable - `connect` depends on it, and `connect` is itself a dependency of
  // the mount effect below, so letting this be reactive state there would
  // force a full socket reconnect every time the user toggles mute.
  const autoSpeakRef = useRef(true)
  useEffect(() => {
    autoSpeakRef.current = autoSpeak
  }, [autoSpeak])

  const wsRef = useRef<WebSocket | null>(null)
  const mediaStreamRef = useRef<MediaStream | null>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const assistantAudioRef = useRef<HTMLAudioElement | null>(null)
  const recordingRef = useRef(false)
  const assistantFinalRef = useRef(false)
  const retryCountRef = useRef(0)
  const reconnectTimerRef = useRef<number | null>(null)
  // Always holds the latest `connect`, so the reconnect-on-close handler
  // below can call it without referencing `connect` from inside its own
  // definition (a self-reference react-hooks/immutability disallows).
  const connectRef = useRef<(config?: SessionConfig) => void>(() => {})

  const setRecording = useCallback((value: boolean) => {
    recordingRef.current = value
    setIsRecordingState(value)
  }, [])

  const clearReconnectTimer = useCallback(() => {
    if (typeof window !== 'undefined' && reconnectTimerRef.current != null) {
      window.clearTimeout(reconnectTimerRef.current)
      reconnectTimerRef.current = null
    }
  }, [])

  const resetState = useCallback(() => {
    setTranscript('')
    setAssistant('')
    setLastAnalysis(null)
    setCurrentPart('part_1')
    setCueCard(null)
    setRubricResult(null)
    setSessionCompleted(false)
    setPrepSecondsLeft(null)
    setCompletedTurns([])
    assistantFinalRef.current = false
  }, [])

  useEffect(() => {
    if (prepSecondsLeft == null || prepSecondsLeft <= 0) return
    const timer = window.setTimeout(() => setPrepSecondsLeft((value) => (value != null ? value - 1 : null)), 1000)
    return () => window.clearTimeout(timer)
  }, [prepSecondsLeft])

  const playAssistantAudio = useCallback((audioBase64?: string | null, mimeType?: string | null) => {
    if (!audioBase64 || !autoSpeakRef.current) return
    try {
      assistantAudioRef.current?.pause()
      const audio = new Audio(`data:${mimeType || 'audio/wav'};base64,${audioBase64}`)
      assistantAudioRef.current = audio
      void audio.play().catch(() => {
        setError('Trình duyệt chặn tự phát âm thanh - chạm vào trang rồi thử lại.')
      })
    } catch {
      setError('Không thể phát phản hồi âm thanh từ AI.')
    }
  }, [])

  const sendRecordedAudio = useCallback(async (recorder: MediaRecorder) => {
    if (wsRef.current?.readyState !== WebSocket.OPEN) return
    const audioBlob = new Blob(audioChunksRef.current, { type: recorder.mimeType || DEFAULT_AUDIO_MIME_TYPE })
    audioChunksRef.current = []
    if (audioBlob.size === 0) {
      setRole('idle')
      return
    }

    try {
      wsRef.current.send(JSON.stringify({ type: 'audio_start', mimeType: audioBlob.type }))
      const arrayBuffer = await audioBlob.arrayBuffer()
      wsRef.current.send(arrayBuffer)
      wsRef.current.send(JSON.stringify({ type: 'audio_end' }))
      setRole('thinking')
    } catch {
      setError('Không thể gửi âm thanh đã ghi đến dịch vụ nói.')
      setRole('idle')
    }
  }, [])

  const startRecording = useCallback(async () => {
    if (wsRef.current?.readyState !== WebSocket.OPEN) {
      setError('WebSocket chưa kết nối. Vui lòng tải lại trang.')
      return
    }
    if (recordingRef.current) return

    try {
      const stream = await navigator.mediaDevices.getUserMedia(ensureAudioConstraints())
      mediaStreamRef.current = stream
      setMicStream(stream)

      const mimeType = await getSupportedMimeType()
      const recorder = new MediaRecorder(stream, { mimeType })
      mediaRecorderRef.current = recorder
      audioChunksRef.current = []
      setRecording(true)

      recorder.addEventListener('dataavailable', (event: BlobEvent) => {
        if (!event.data || event.data.size === 0) return
        audioChunksRef.current.push(event.data)
      })

      recorder.addEventListener('stop', () => {
        void sendRecordedAudio(recorder)
      })

      recorder.addEventListener('error', (e: Event) => {
        const errorEvent = e as ErrorEvent
        setError('Lỗi ghi âm: ' + (errorEvent.message || 'không xác định'))
        setRecording(false)
        setRole('idle')
      })

      recorder.start()
      setRole('listening')
    } catch (err) {
      setRecording(false)

      if (err instanceof Error) {
        switch (err.name) {
          case 'NotAllowedError':
            setError('Micro bị chặn - cho phép trong cài đặt trình duyệt.')
            break
          case 'NotFoundError':
            setError('Không tìm thấy micro trên thiết bị này.')
            break
          case 'SecurityError':
            setError('Cần HTTPS để truy cập micro (trừ localhost).')
            break
          default:
            setError(`Truy cập micro thất bại: ${err.message}`)
        }
      } else {
        setError('Truy cập micro thất bại: lỗi không xác định')
      }

      setRole('idle')
    }
  }, [sendRecordedAudio, setRecording])

  const stopRecording = useCallback(() => {
    if (!recordingRef.current) return
    setRecording(false)

    try {
      mediaRecorderRef.current?.stop()
    } catch {
      // ignore
    }
    mediaRecorderRef.current = null
  }, [setRecording])

  const releaseMedia = useCallback(() => {
    stopRecording()
    mediaStreamRef.current?.getAudioTracks().forEach((track) => track.stop())
    mediaStreamRef.current = null
    setMicStream(null)
    audioChunksRef.current = []
    assistantAudioRef.current?.pause()
    assistantAudioRef.current = null
    setRecording(false)
  }, [stopRecording, setRecording])

  const connect = useCallback((config?: SessionConfig) => {
    clearReconnectTimer()
    setRole('connecting')

    void (async () => {
      const ticket = await speakingApi.getWsTicket()
      if (!ticket) {
        setError('Không thể xác thực phiên nói. Vui lòng tải lại trang.')
        setRole('idle')
        return
      }

      const socket = new WebSocket(buildWebSocketUrl('/api/speaking/ws', ticket))
      socket.binaryType = 'arraybuffer'
      wsRef.current = socket
      assistantFinalRef.current = false

      socket.onopen = () => {
        if (config) {
          socket.send(
            JSON.stringify({
              type: 'start',
              part: config.part,
              topic: config.topic,
              autoSpeak: config.autoSpeak,
              userGoal: config.userGoal || undefined,
              mode: config.mode,
            })
          )
        }
        setRole('idle')
        setError(null)
      }

      socket.onmessage = (event: MessageEvent<string>) => {
        let payload: WebSocketInbound
        try {
          payload = JSON.parse(event.data) as WebSocketInbound
        } catch {
          return
        }

        if (payload.type === 'assistant_sentence') {
          setAssistant(payload.text || '')
          playAssistantAudio(payload.audioBase64, payload.mimeType)
          assistantFinalRef.current = payload.final
          setRole('speaking')
          return
        }

        if (payload.type === 'segment_started') {
          setRole('thinking')
          return
        }

        if (payload.type === 'segment_empty') {
          setRole('listening')
          return
        }

        if (payload.type === 'transcript' && payload.text) {
          setTranscript((prev) => (prev ? `${prev} ${payload.text}` : payload.text))
          setRole('thinking')
          return
        }

        if (payload.type === 'turn_complete') {
          const session = payload.session as SpeakingSessionResponse
          const turn = payload.turn as SpeakingTurnResponse
          if (session?.sessionId) setSessionId(session.sessionId)
          if (session?.part) setCurrentPart(session.part)
          if (session?.turns) setCompletedTurns(session.turns)
          const assistantText = [turn?.assistantReply, turn?.followUpQuestion]
            .filter((text) => typeof text === 'string' && text?.trim())
            .join('\n\n')
          if (assistantText) {
            setAssistant(assistantText)
          }
          if (turn?.userTranscript) setTranscript(turn.userTranscript)
          setLastAnalysis({
            speakingSummary: turn.speakingSummary,
            pronunciationSummary: turn.pronunciationSummary,
            scoringStatus: turn.scoringStatus,
            scores: turn.scores,
            errors: turn.errors,
            rephrasing: turn.rephrasing,
          })
          assistantFinalRef.current = true
          setRole('idle')
          return
        }

        if (payload.type === 'cue_card') {
          setCueCard({ topic: payload.topic, bulletPoints: payload.bulletPoints, prepSeconds: payload.prepSeconds })
          setCurrentPart('part_2')
          setPrepSecondsLeft(payload.prepSeconds)
          setTranscript('')
          return
        }

        if (payload.type === 'part_transition') {
          setCurrentPart(payload.part)
          setCueCard(null)
          setPrepSecondsLeft(null)
          setTranscript('')
          return
        }

        if (payload.type === 'session_complete') {
          // rubric starts out null - Examiner scoring runs in the background and
          // arrives later via a separate `scoring_ready` message (see below).
          if (payload.rubric) setRubricResult(payload.rubric)
          setSessionCompleted(true)
          setCueCard(null)
          setPrepSecondsLeft(null)
          assistantFinalRef.current = true
          setRole('idle')
          return
        }

        if (payload.type === 'scoring_ready') {
          setRubricResult(payload.rubric)
          return
        }

        if (payload.type === 'analysis') {
          setLastAnalysis({
            speakingSummary: payload.speakingSummary,
            pronunciationSummary: payload.pronunciationSummary,
            scoringStatus: payload.scoringStatus,
            scores: payload.scores,
            errors: payload.errors,
            rephrasing: payload.rephrasing,
          })
          return
        }

        if (payload.type === 'session_started') {
          const session = payload.session as SpeakingSessionResponse
          if (session?.sessionId) setSessionId(session.sessionId)
          if (session?.part) setCurrentPart(session.part)
          if (session?.currentQuestion) setAssistant(session.currentQuestion)
          assistantFinalRef.current = true
          setRole('idle')
          return
        }

        if (payload.type === 'reset_ack') {
          resetState()
          setRole('idle')
          return
        }

        if (payload.type === 'turn_skipped') {
          setRole('idle')
          return
        }

        if (payload.type === 'error') {
          setError(payload.message || 'Lỗi dịch vụ nói.')
          assistantFinalRef.current = true
          setRole('idle')
        }
      }

      socket.onerror = () => {
        setError('Kết nối đến dịch vụ nói thất bại.')
        setRole('idle')
      }

      socket.onclose = (event) => {
        wsRef.current = null
        if (assistantFinalRef.current && !event.wasClean) {
          retryCountRef.current = Math.min(retryCountRef.current + 1, 4)
          const timeout = 1200 * Math.pow(2, retryCountRef.current - 1)
          reconnectTimerRef.current = window.setTimeout(() => {
            connectRef.current(config)
          }, timeout)
          return
        }
        retryCountRef.current = 0
      }
    })()
  }, [clearReconnectTimer, playAssistantAudio, resetState])

  useEffect(() => {
    connectRef.current = connect
  }, [connect])

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/auth', { replace: true })
      return
    }
    ;(() => {
      resetState()
      retryCountRef.current = 0
      connect()
    })()

    return () => {
      clearReconnectTimer()
      releaseMedia()
      try { wsRef.current?.close() } catch { /* ignore */ }
      wsRef.current = null
    }
  }, [isAuthenticated, navigate, clearReconnectTimer, releaseMedia, resetState, connect])

  const handleStartSession = useCallback((config: SessionConfig) => {
    setSessionConfig(config)
    setAutoSpeak(config.autoSpeak)
    resetState()
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'start',
          part: config.part,
          topic: config.topic,
          autoSpeak: config.autoSpeak,
          userGoal: config.userGoal || undefined,
          mode: config.mode,
        })
      )
    } else {
      connect(config)
    }
  }, [connect, resetState])

  const reset = useCallback(() => {
    retryCountRef.current = 0
    clearReconnectTimer()
    releaseMedia()
    try {
      wsRef.current?.send(JSON.stringify({ type: 'reset' }))
    } catch {
      // ignore
    }
    try { wsRef.current?.close() } catch { /* okay */ }
    wsRef.current = null
    resetState()
    setSessionId(null)
    setSessionConfig(null)
    setRole('idle')
  }, [clearReconnectTimer, releaseMedia, resetState])

  const close = useCallback(() => {
    clearReconnectTimer()
    releaseMedia()
    try { wsRef.current?.close() } catch { /* okay */ }
    wsRef.current = null
    setRole('idle')
    setSessionConfig(null)
    setSessionId(null)
    resetState()
  }, [clearReconnectTimer, releaseMedia, resetState])

  const toggleMic = useCallback(async () => {
    if (wsRef.current?.readyState !== WebSocket.OPEN || sessionCompleted) return
    if (recordingRef.current || role === 'listening') {
      stopRecording()
      return
    }
    await startRecording()
  }, [role, sessionCompleted, startRecording, stopRecording])

  const toggleAutoSpeak = useCallback(() => {
    setAutoSpeak((prev) => {
      const next = !prev
      if (!next) {
        assistantAudioRef.current?.pause()
      }
      return next
    })
  }, [])

  const openHistory = useCallback(async () => {
    setShowHistory(true)
    setLoadingHistory(true)
    setHistoryActionError(null)
    setSelectedHistoryIds(new Set())
    const data = await speakingApi.listSessions()
    setHistory(data)
    setLoadingHistory(false)
  }, [])

  const openHistoryDetail = useCallback(async (targetSessionId: string) => {
    const detail = await speakingApi.getSession(targetSessionId)
    if (detail) {
      setHistoryDetail(detail)
      setShowHistory(false)
    }
  }, [])

  const selectableHistoryIds = useMemo(
    () => history.filter((item) => item.sessionId !== sessionId).map((item) => item.sessionId),
    [history, sessionId],
  )

  const toggleHistorySelection = useCallback((targetSessionId: string) => {
    setSelectedHistoryIds((current) => {
      const next = new Set(current)
      if (next.has(targetSessionId)) next.delete(targetSessionId)
      else next.add(targetSessionId)
      return next
    })
  }, [])

  const deleteSelectedHistory = useCallback(async () => {
    const sessionIds = [...selectedHistoryIds]
    if (sessionIds.length === 0 || !window.confirm(`Xóa ${sessionIds.length} phiên luyện nói đã chọn? Thao tác này không thể hoàn tác.`)) {
      return
    }

    setDeletingHistory(true)
    setHistoryActionError(null)
    const deletedCount = await speakingApi.deleteSessions(sessionIds)
    if (deletedCount === null) {
      setHistoryActionError('Không thể xóa các phiên đã chọn. Vui lòng thử lại.')
      setDeletingHistory(false)
      return
    }

    setHistory((current) => current.filter((item) => !selectedHistoryIds.has(item.sessionId)))
    setSelectedHistoryIds(new Set())
    setDeletingHistory(false)
  }, [selectedHistoryIds])

  const conversationEntries = useMemo<ConversationEntry[]>(() => {
    const entries: ConversationEntry[] = []
    completedTurns.forEach((turn) => {
      entries.push({ key: `${turn.turnId}-q`, speaker: 'ai', text: turn.question })
      entries.push({ key: `${turn.turnId}-a`, speaker: 'user', text: turn.userTranscript })
    })
    // The "live" exchange currently in flight - not yet part of `completedTurns`.
    if (transcript && !completedTurns.some((t) => t.userTranscript === transcript)) {
      entries.push({ key: 'live-user', speaker: 'user', text: transcript, pending: role === 'thinking' })
    }
    if (assistant) {
      entries.push({ key: 'live-ai', speaker: 'ai', text: assistant })
    }
    return entries
  }, [completedTurns, transcript, assistant, role])

  const hero = useMemo(
    () => (
      <div className="flex flex-col items-center justify-center gap-8 py-8">
        <div className="flex flex-col items-center gap-3">
          <RoleBadge role={role} />
          <p className="mt-2 text-sm font-semibold text-[var(--voc-text-soft)]">
            {role === 'connecting'
              ? 'Đang kết nối...'
              : sessionConfig
                ? 'Chạm vào quả cầu để nói tự do.'
                : 'Cấu hình rồi bắt đầu phiên.'}
          </p>
        </div>

        {sessionConfig && (
          <div className="flex flex-col items-center gap-4">
            <div className="relative inline-flex h-56 w-56 items-center justify-center">
              <button
                type="button"
                onClick={toggleMic}
                disabled={!sessionId || role === 'connecting' || sessionCompleted}
                className="inline-flex h-56 w-56 items-center justify-center rounded-full border-4 bg-white shadow-[0_22px_60px_rgba(145,34,54,0.12)] transition-transform duration-300 hover:-translate-y-1 disabled:cursor-not-allowed disabled:opacity-55"
                style={{
                  borderColor: 'var(--voc-border)',
                  transform: isRecording ? `scale(${1 + micLevel * 0.08})` : undefined,
                }}
                aria-label={role === 'listening' ? 'Dừng ghi âm' : 'Bắt đầu ghi âm'}
              >
                <span
                  className={`absolute inset-0 rounded-full transition-opacity duration-300 ${
                    ['listening', 'thinking', 'speaking'].includes(role) || isRecording ? 'opacity-100' : 'opacity-0'
                  }`}
                  style={{
                    background:
                      role === 'thinking'
                        ? 'radial-gradient(circle at center, rgba(234,179,8,0.22) 0%, transparent 70%)'
                        : role === 'speaking'
                          ? 'radial-gradient(circle at center, rgba(197,30,58,0.22) 0%, transparent 70%)'
                          : 'radial-gradient(circle at center, rgba(22,163,74,0.22) 0%, transparent 70%)',
                  }}
                />
                {isRecording && (
                  <span
                    className="absolute rounded-full border-2 border-[#16a34a]/50 transition-all duration-100"
                    style={{
                      inset: `-${4 + micLevel * 22}px`,
                      opacity: 0.35 + micLevel * 0.5,
                    }}
                  />
                )}
                <span
                  className={`relative inline-flex h-24 w-24 items-center justify-center rounded-full transition-colors duration-300 ${
                    role === 'listening' || isRecording ? 'bg-[var(--voc-accent)] text-white' : 'bg-[var(--voc-panel-muted)] text-[var(--voc-accent)]'
                  }`}
                >
                  {role === 'listening' || isRecording ? <Mic size={32} /> : <MicOff size={32} />}
                </span>
                {(role === 'listening' || isRecording) && (
                  <span className="absolute -inset-3 rounded-full border-2 border-[var(--voc-accent)]/35 animate-ping" />
                )}
                {['thinking', 'speaking'].includes(role) && !isRecording && (
                  <span className="absolute inset-0 voc-spin-pulse rounded-full border-4 border-dashed border-[var(--voc-accent)]/40" />
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={toggleAutoSpeak}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--voc-border)] bg-[var(--voc-panel)] px-3 py-1.5 text-xs font-semibold text-[var(--voc-text-soft)] transition-all hover:-translate-y-0.5"
              title={autoSpeak ? 'Tắt giọng đọc AI' : 'Bật giọng đọc AI'}
            >
              {autoSpeak ? <Volume2 size={14} /> : <VolumeX size={14} />}
              {autoSpeak ? 'Giọng AI: Bật' : 'Giọng AI: Tắt'}
            </button>
          </div>
        )}

        {role === 'connecting' && (
          <div className="flex items-center gap-2 text-[var(--voc-text-soft)]">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span className="text-sm">Đang kết nối...</span>
          </div>
        )}

        {sessionCompleted && (
          <p className="text-xs font-semibold text-[var(--voc-text-soft)]">Đã hoàn thành - xem kết quả bên dưới.</p>
        )}

        {error && (
          <p className="text-xs text-[var(--voc-accent)]">
            {error}
          </p>
        )}
      </div>
    ),
    [role, sessionId, error, sessionConfig, sessionCompleted, isRecording, micLevel, autoSpeak, toggleMic, toggleAutoSpeak]
  )

  return (
    <MainLayout
      eyebrow="Nói"
      title="Bạn đồng hành Speaking AI"
      description="Nói tự nhiên: chạm vào quả cầu để trò chuyện liên tục."
      hero={hero}
      actionSlot={
        <div className="inline-flex items-center gap-2">
          <button
            type="button"
            onClick={() => void openHistory()}
            className="inline-flex items-center gap-2 rounded-2xl border border-[var(--voc-border)] px-4 py-2.5 text-sm font-semibold text-[var(--voc-text)] hover:-translate-y-0.5"
          >
            <History size={15} />
            Lịch sử
          </button>
          {sessionConfig && (
            <>
              <button
                type="button"
                onClick={reset}
                className="inline-flex items-center gap-2 rounded-2xl border border-[var(--voc-border)] px-4 py-2.5 text-sm font-semibold text-[var(--voc-text)] hover:-translate-y-0.5"
              >
                <RefreshCcw size={15} />
                Đặt lại
              </button>
              <button
                type="button"
                onClick={close}
                className="inline-flex items-center gap-2 rounded-2xl border border-[var(--voc-border)] px-4 py-2.5 text-sm font-semibold text-[var(--voc-text)] hover:-translate-y-0.5"
              >
                <RotateCcw size={15} />
                Đóng
              </button>
            </>
          )}
        </div>
      }
    >
      {historyDetail ? (
        <SessionHistoryDetail session={historyDetail} onBack={() => setHistoryDetail(null)} />
      ) : (
        <>
          {error && (
            <div className="mb-6 rounded-3xl border border-[var(--voc-border)] bg-[var(--voc-accent-soft)] px-5 py-4 text-sm text-[var(--voc-accent)]">
              {error}
            </div>
          )}

          {!sessionConfig ? (
            <SessionConfigPanel onStart={handleStartSession} disabled={role === 'connecting'} />
          ) : (
            <div className="space-y-6">
              {sessionConfig.mode === 'full_test' && !sessionCompleted && (
                <div className="flex justify-center">
                  <PartIndicator part={currentPart} />
                </div>
              )}

              {cueCard && <CueCardPanel cueCard={cueCard} prepSecondsLeft={prepSecondsLeft} />}

              <ConversationTranscript entries={conversationEntries} />

              {sessionCompleted ? (
                <RubricResultPanel rubric={rubricResult} sessionId={sessionId} />
              ) : (
                lastAnalysis && <AnalysisPanel analysis={lastAnalysis} />
              )}
            </div>
          )}
        </>
      )}

      {showHistory && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 pt-12">
          <div className="mx-4 w-full max-w-2xl rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_24px_50px_var(--voc-shadow-strong)]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--voc-accent)]/70">
                Lịch sử luyện nói
              </p>
              <div className="flex items-center gap-2">
                {selectableHistoryIds.length > 0 && !loadingHistory && (
                  <>
                    <button
                      type="button"
                      onClick={() => setSelectedHistoryIds(
                        selectedHistoryIds.size === selectableHistoryIds.length ? new Set() : new Set(selectableHistoryIds)
                      )}
                      className="text-xs font-semibold text-[var(--voc-text-soft)] hover:text-[var(--voc-text)]"
                    >
                      {selectedHistoryIds.size === selectableHistoryIds.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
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
              <p className="py-6 text-center text-sm text-[var(--voc-text-soft)]">Chưa có phiên luyện nói nào.</p>
            ) : (
              <div className="space-y-2">
                {history.map((item) => (
                  <div
                    key={item.sessionId}
                    className="flex w-full items-center gap-3 rounded-2xl border border-[var(--voc-border)] bg-[var(--voc-panel-muted)] px-4 py-3 text-left transition-all hover:-translate-y-0.5 hover:border-[var(--voc-accent)]/30"
                  >
                    <input
                      type="checkbox"
                      checked={selectedHistoryIds.has(item.sessionId)}
                      onChange={() => toggleHistorySelection(item.sessionId)}
                      disabled={item.sessionId === sessionId}
                      aria-label={item.sessionId === sessionId ? 'Phiên đang mở không thể xóa' : `Chọn phiên ${item.topic}`}
                      className="h-4 w-4 shrink-0 accent-[var(--voc-accent)] disabled:cursor-not-allowed disabled:opacity-40"
                    />
                    <button
                      type="button"
                      onClick={() => void openHistoryDetail(item.sessionId)}
                      className="flex min-w-0 flex-1 items-center justify-between gap-4 text-left"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--voc-text)]">{item.topic}</p>
                        <p className="mt-0.5 text-xs text-[var(--voc-text-soft)]">
                          {SESSION_MODE_LABELS[item.mode]} · {PART_LABELS[item.part]} · {item.turnCount} lượt ·{' '}
                          {formatSessionDate(item.updatedAtUtc)}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        {item.overall != null ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--voc-accent-soft)] px-3 py-1 text-sm font-bold text-[var(--voc-accent)]">
                            {item.overall.toFixed(1)}
                          </span>
                        ) : (
                          <span className="text-xs text-[var(--voc-text-soft)]">
                            {item.sessionId === sessionId ? 'Phiên đang mở' : item.status === 'active' ? 'Đang diễn ra' : 'Chưa có điểm'}
                          </span>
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
