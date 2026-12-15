import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, ArrowLeft, Check, History, Loader2, Mic, MicOff, RefreshCcw, RotateCcw, Trash2, Volume2, VolumeX } from 'lucide-react'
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
    <section className="panel">
      <div className="panel__head">
        <span className="panel__title">Nhận xét lượt vừa nói</span>
        {isPending ? (
          <span className="badge">
            <Loader2 size={11} className="animate-spin" />
            Đang phân tích
          </span>
        ) : (
          analysis.scores.overall != null && (
            <span className="badge badge--accent">{analysis.scores.overall.toFixed(1)}</span>
          )
        )}
      </div>

      <div className="panel__body">
        {analysis.scoringStatus === 'scoring_unavailable' ? (
          <p className="text-[13px] text-[var(--voc-bad)]">
            Không chấm được lượt này do lỗi AI — không phải 0 điểm, hãy thử lại.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-px border border-[var(--voc-line)] bg-[var(--voc-line)]">
              {criteriaOrder.map((key) => (
                <div key={key} className="bg-[var(--voc-panel)] px-3 py-2.5">
                  <p className="text-[10.5px] leading-4 text-[var(--voc-ink-3)]">{CRITERIA_LABELS[key]}</p>
                  <p className="mt-1 font-mono text-[15px] font-medium text-[var(--voc-ink)]">
                    {analysis.scores[key] != null ? analysis.scores[key]!.toFixed(1) : '···'}
                  </p>
                </div>
              ))}
            </div>
            <p className="mt-2.5 text-[11px] text-[var(--voc-ink-3)]">
              Điểm luyện tập do AI ước tính, không phải điểm chính thức.
            </p>
          </>
        )}

        <div className="mt-4 space-y-2.5 border-t border-[var(--voc-line)] pt-4">
          <p className="text-[13px] leading-6 text-[var(--voc-ink)]">
            <span className="font-medium">Nội dung: </span>
            {analysis.speakingSummary || 'Đang chờ nhận xét…'}
          </p>
          <p className="text-[12.5px] leading-6 text-[var(--voc-ink-2)]">
            <span className="font-medium text-[var(--voc-ink)]">Phát âm: </span>
            {analysis.pronunciationSummary}
          </p>
        </div>

        {analysis.errors.length > 0 && (
          <div className="mt-4 border-t border-[var(--voc-line)] pt-4">
            <p className="mono-label">Lỗi cần lưu ý</p>
            <div className="mt-2 divide-y divide-[var(--voc-line)]">
              {analysis.errors.map((err, index) => (
                <div key={index} className="py-2 text-[12.5px] leading-5">
                  <p className="font-medium text-[var(--voc-ink)]">{err.issue}</p>
                  <p className="text-[var(--voc-ink-2)]">Sửa: {err.correction}</p>
                  {err.example && (
                    <p className="mt-0.5 italic text-[var(--voc-ink-3)]">“{err.example}”</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {analysis.rephrasing && !isPending && (
          <div className="mt-4 border-l-2 border-[var(--voc-accent)] pl-3">
            <p className="mono-label">Cách diễn đạt lại</p>
            <p className="mt-1 text-[12.5px] leading-6 text-[var(--voc-ink-2)]">{analysis.rephrasing}</p>
          </div>
        )}
      </div>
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
    <span className="badge">
      Full mock test · {PART_LABELS[part]}
    </span>
  )
}

function CueCardPanel({ cueCard, prepSecondsLeft }: { cueCard: CueCard; prepSecondsLeft: number | null }) {
  return (
    <section className="panel">
      <div className="panel__head">
        <span className="panel__title">Cue card · Part 2</span>
        {prepSecondsLeft != null && prepSecondsLeft > 0 && (
          <span className="badge badge--warn">Chuẩn bị: {prepSecondsLeft}s</span>
        )}
      </div>
      <div className="panel__body">
        <p className="text-[13.5px] font-medium text-[var(--voc-ink)]">{cueCard.topic}</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-[12.5px] leading-6 text-[var(--voc-ink-2)]">
          {cueCard.bulletPoints.map((point, index) => (
            <li key={index}>{point}</li>
          ))}
        </ul>
        <p className="mt-3 text-[11px] text-[var(--voc-ink-3)]">
          {cueCard.prepSeconds}s chuẩn bị, nói 1–2 phút. Bấm nút micro để bắt đầu.
        </p>
      </div>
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
        className="mt-4 text-[11.5px] font-medium text-[var(--voc-ink-3)] underline underline-offset-2 hover:text-[var(--voc-ink)]"
      >
        Báo lỗi điểm số này
      </button>
    )
  }

  return (
    <div className="mt-4 border border-[var(--voc-line)] bg-[var(--voc-paper-2)] p-4">
      <p className="text-[12px] font-medium text-[var(--voc-ink)]">Báo lỗi điểm số</p>
      {result === 'sent' ? (
        <p className="mt-2 text-[12px] text-[var(--voc-ink-2)]">Cảm ơn phản hồi, chúng tôi sẽ xem xét.</p>
      ) : (
        <>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value as FeedbackCategory)}
            className="select mb-2 mt-2 text-[12px]"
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
            className="textarea mb-2 text-[12px]"
          />
          {result === 'error' && (
            <p className="mb-2 text-[12px] text-[var(--voc-bad)]">Gửi phản hồi thất bại, vui lòng thử lại.</p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="btn btn--primary btn--sm"
            >
              {submitting ? 'Đang gửi…' : 'Gửi phản hồi'}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="btn btn--ghost btn--sm"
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
      <section className="panel">
        <div className="empty">
          <Loader2 size={20} className="animate-spin" />
          <p className="empty__title">Đang chấm điểm bài thi…</p>
          <p className="empty__text">Kết quả sẽ tự hiện ra ở đây, không cần tải lại trang.</p>
        </div>
      </section>
    )
  }

  // "passed" only once a real judged pilot has run and met the accuracy
  // thresholds - defaults to "not_evaluated" until then, so this banner is
  // what keeps the product honest about not having a validated score yet.
  const gatePassed = rubric.qualityGateStatus === 'passed'

  return (
    <section className="panel">
      <div className="panel__head">
        <span className="panel__title">Kết quả mock test (AI ước tính)</span>
        {rubric.overall != null && (
          <span className={gatePassed ? 'badge badge--accent' : 'badge'}>{rubric.overall.toFixed(1)}</span>
        )}
      </div>

      <div className="panel__body">
        {!gatePassed ? (
          <div className="mb-4 border border-[var(--voc-warn)]/40 bg-[var(--voc-warn-soft)] px-3.5 py-2.5">
            <p className="text-[12px] font-medium text-[var(--voc-warn)]">Kết quả thử nghiệm, độ tin cậy thấp</p>
            <p className="mt-0.5 text-[11.5px] leading-5 text-[var(--voc-ink-2)]">
              Chưa đối chiếu với giám khảo thật — chỉ mang tính tham khảo, đừng dùng để quyết định ngày thi.
            </p>
          </div>
        ) : (
          <p className="mb-4 text-[11.5px] text-[var(--voc-ink-3)]">
            Đây là điểm AI ước tính, không phải điểm IELTS chính thức.
          </p>
        )}

        {rubric.status === 'scoring_unavailable' ? (
          <p className="text-[13px] text-[var(--voc-bad)]">
            Không chấm được bài thi do lỗi AI — không phải 0 điểm, hãy làm lại.
          </p>
        ) : (
          <div className="divide-y divide-[var(--voc-line)] border-y border-[var(--voc-line)]">
            {RUBRIC_CRITERIA.map(({ key, label }) => {
              const criterion = rubric[key]
              return (
                <div key={key} className="py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-[13px] font-medium text-[var(--voc-ink)]">{label}</span>
                    <span className="font-mono text-[13px] text-[var(--voc-ink)]">
                      {criterion.band != null ? criterion.band.toFixed(1) : 'Chưa khả dụng'}
                      {criterion.confidence != null && (
                        <span className="ml-2 text-[10px] text-[var(--voc-ink-3)]">
                          {(criterion.confidence * 100).toFixed(0)}%
                        </span>
                      )}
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
            })}
          </div>
        )}

        <p className="mt-3 font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--voc-ink-3)]">
          rubric {rubric.rubricVersion} · model {rubric.modelVersion} · prompt {rubric.promptVersion}
        </p>

        {sessionId && <FeedbackReportForm sessionId={sessionId} />}
      </div>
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
      <section className="panel">
        <div className="empty">
          <Mic size={20} />
          <p className="empty__title">Cuộc trò chuyện sẽ hiện ở đây</p>
          <p className="empty__text">Bấm micro, nói một câu, rồi bấm lần nữa để gửi.</p>
        </div>
      </section>
    )
  }

  return (
    <section className="panel">
      <div className="panel__head">
        <span className="panel__title">Hội thoại</span>
        <span className="mono-label">{entries.length} lượt</span>
      </div>
      <div ref={scrollRef} className="max-h-[460px] overflow-y-auto p-4">
        <div className="space-y-3">
          {entries.map((entry) => (
            <div key={entry.key} className={`flex ${entry.speaker === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[86%] whitespace-pre-wrap px-3.5 py-2.5 text-[13px] leading-6 ${
                  entry.speaker === 'user'
                    ? 'bg-[var(--voc-ink)] text-[var(--voc-paper)]'
                    : 'border border-[var(--voc-line)] bg-[var(--voc-paper-2)] text-[var(--voc-ink)]'
                } ${entry.pending ? 'opacity-60' : ''}`}
              >
                {entry.text}
              </div>
            </div>
          ))}
        </div>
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
    thinking: 'Đang xử lý',
    speaking: 'AI đang nói',
    connecting: 'Đang kết nối',
  }[role]

  const dotColor = {
    idle: 'var(--voc-ink-3)',
    listening: 'var(--voc-good)',
    thinking: 'var(--voc-warn)',
    speaking: 'var(--voc-accent)',
    connecting: 'var(--voc-ink-3)',
  }[role]

  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--voc-ink-2)]">
      <span className="inline-flex h-1.5 w-1.5 rounded-full" style={{ backgroundColor: dotColor }} />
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

  const partOptions: { value: SpeakingPart; label: string }[] = [
    { value: 'part_1', label: 'Part 1 · Giới thiệu' },
    { value: 'part_2', label: 'Part 2 · Nói dài' },
    { value: 'part_3', label: 'Part 3 · Thảo luận' },
  ]

  return (
    <div className="panel">
      <div className="panel__head">
        <span className="panel__title">Thiết lập phiên nói</span>
        <span className="mono-label">Tuỳ chọn</span>
      </div>

      <div className="panel__body space-y-5">
        <div>
          <p className="field__label">Chế độ</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [
                ['practice', 'Luyện một phần', 'Chọn Part 1, 2 hoặc 3 và nói tự do.'],
                ['full_test', 'Full mock test', 'Đủ 3 phần, chấm điểm khi kết thúc.'],
              ] as const
            ).map(([value, label, hint]) => (
              <button
                key={value}
                type="button"
                disabled={disabled}
                onClick={() => setMode(value)}
                className="border px-3.5 py-3 text-left transition-colors disabled:opacity-50"
                style={{
                  borderColor: mode === value ? 'var(--voc-ink)' : 'var(--voc-line)',
                  background: mode === value ? 'var(--voc-paper-2)' : 'transparent',
                }}
              >
                <span className="block text-[13px] font-medium text-[var(--voc-ink)]">{label}</span>
                <span className="mt-0.5 block text-[11.5px] leading-4 text-[var(--voc-ink-3)]">{hint}</span>
              </button>
            ))}
          </div>
        </div>

        <div className={mode === 'full_test' ? 'pointer-events-none opacity-45' : undefined}>
          <p className="field__label">Phần Speaking</p>
          <div className="flex flex-wrap gap-1.5">
            {partOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                disabled={disabled || mode === 'full_test'}
                onClick={() => setPart(option.value)}
                className={`chip${mode !== 'full_test' && part === option.value ? ' is-active' : ''}`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="field">
            <span className="field__label">Chủ đề (không bắt buộc)</span>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              disabled={disabled}
              placeholder="Travel, Technology…"
              className="input"
            />
          </label>

          <label className="field">
            <span className="field__label">Mục tiêu (không bắt buộc)</span>
            <input
              type="text"
              value={userGoal}
              onChange={(e) => setUserGoal(e.target.value)}
              disabled={disabled}
              placeholder="Cải thiện độ trôi chảy…"
              className="input"
            />
          </label>
        </div>

        <div className="flex items-center justify-between gap-3 border-y border-[var(--voc-line)] py-3">
          <span>
            <span className="block text-[13px] font-medium text-[var(--voc-ink)]">AI tự đọc phản hồi</span>
            <span className="block text-[11.5px] text-[var(--voc-ink-3)]">Bật giọng đọc để nghe câu hỏi tiếp theo.</span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={autoSpeak}
            aria-label="AI tự đọc phản hồi"
            disabled={disabled}
            onClick={() => setAutoSpeak((value) => !value)}
            className="flex h-5 w-5 shrink-0 items-center justify-center border transition-colors disabled:opacity-50"
            style={{
              borderColor: autoSpeak ? 'var(--voc-ink)' : 'var(--voc-line-strong)',
              background: autoSpeak ? 'var(--voc-ink)' : 'transparent',
              color: 'var(--voc-paper)',
            }}
          >
            {autoSpeak && <Check size={13} strokeWidth={2.5} />}
          </button>
        </div>

        <button
          type="button"
          onClick={() => onStart({ part, topic, userGoal, mode, autoSpeak })}
          disabled={disabled}
          className="btn btn--primary w-full sm:w-auto"
        >
          <Mic />
          {disabled ? 'Đang kết nối…' : 'Bắt đầu phiên'}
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
    <div className="mt-6 space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="btn btn--sm"
      >
        <ArrowLeft />
        Quay lại lịch sử
      </button>

      <section className="panel">
        <div className="panel__body">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="badge badge--accent">{SESSION_MODE_LABELS[session.mode]}</span>
            <span className="badge">{PART_LABELS[session.part]}</span>
          </div>
          <h2 className="mt-3 font-display text-[22px] font-semibold tracking-[-0.02em] text-[var(--voc-ink)]">
            {session.topic}
          </h2>
          <p className="mt-1 font-mono text-[10.5px] text-[var(--voc-ink-3)]">{formatSessionDate(session.updatedAtUtc)}</p>
        </div>
      </section>

      <ConversationTranscript entries={entries} />

      {session.rubricResult && <RubricResultPanel rubric={session.rubricResult} sessionId={session.sessionId} />}

      {session.turns.length > 0 && (
        <section className="space-y-3">
          <div className="section-head">
            <h2 className="section-head__title">Nhận xét theo từng lượt</h2>
          </div>
          {session.turns.map((turn, index) => (
            <div key={turn.turnId}>
              <p className="mono-label mb-2 mt-3">Lượt {index + 1}</p>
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
  const [micNotice, setMicNotice] = useState<string | null>(null)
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
    setMicNotice(null)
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
          setMicNotice(
            payload.reason === 'empty_transcript'
              ? 'Không nhận được giọng nói. Thử nói to hơn hoặc kiểm tra micro rồi ghi lại.'
              : 'Lượt nói chưa được xử lý. Thử ghi lại giúp mình nhé.',
          )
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
    setMicNotice(null)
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

    return (
    <MainLayout
      eyebrow="Nói"
      title="Luyện nói"
      description="Trò chuyện với AI qua micro. Bắt đầu một phiên ngắn, nói tự nhiên, rồi xem nhận xét sau mỗi lượt."
      actionSlot={
        <>
          <button type="button" onClick={() => void openHistory()} className="btn">
            <History />
            Lịch sử
          </button>
          {sessionConfig && (
            <>
              <button type="button" onClick={reset} className="btn">
                <RefreshCcw />
                Đặt lại
              </button>
              <button type="button" onClick={close} className="btn">
                <RotateCcw />
                Đóng
              </button>
            </>
          )}
        </>
      }
    >
      {historyDetail ? (
        <SessionHistoryDetail session={historyDetail} onBack={() => setHistoryDetail(null)} />
      ) : (
        <>
          {error && !sessionConfig && (
            <div className="mt-5 border border-[var(--voc-bad)] bg-[var(--voc-bad-soft)] px-4 py-3 text-[13px] text-[var(--voc-bad)]">
              {error}
            </div>
          )}

          {!sessionConfig ? (
            <section className="mt-6 grid gap-4 lg:grid-cols-[1.3fr_0.7fr]">
              <SessionConfigPanel onStart={handleStartSession} disabled={role === 'connecting'} />

              <aside className="space-y-4">
                <div className="panel">
                  <div className="panel__head">
                    <span className="panel__title">Kết nối</span>
                    <RoleBadge role={role} />
                  </div>
                  <div className="panel__body">
                    <p className="text-[12.5px] leading-6 text-[var(--voc-ink-2)]">
                      {role === 'connecting'
                        ? 'Đang mở kết nối tới dịch vụ nói. Việc này thường mất vài giây.'
                        : role === 'idle'
                          ? 'Sẵn sàng. Chọn cấu hình bên trái rồi bấm bắt đầu.'
                          : 'Đang xử lý tín hiệu từ dịch vụ nói.'}
                    </p>
                    {role === 'connecting' && (
                      <div className="mt-3 flex items-center gap-2 text-[12px] text-[var(--voc-ink-3)]">
                        <Loader2 size={14} className="animate-spin" />
                        Đang kết nối…
                      </div>
                    )}
                    <button type="button" onClick={() => connect()} className="btn btn--sm mt-3">
                      <RefreshCcw />
                      Kết nối lại
                    </button>
                  </div>
                </div>

                <div className="panel">
                  <div className="panel__head">
                    <span className="panel__title">Cách hoạt động</span>
                  </div>
                  <ol className="panel__body space-y-3">
                    {[
                      'Chọn chế độ và phần bạn muốn luyện.',
                      'Bấm micro, nói trong vài chục giây, rồi bấm lần nữa để gửi.',
                      'AI trả lời và hiện nhận xét ngay dưới hội thoại.',
                    ].map((step, index) => (
                      <li key={index} className="flex gap-3">
                        <span className="font-mono text-[10px] text-[var(--voc-ink-3)]">0{index + 1}</span>
                        <span className="text-[12.5px] leading-5 text-[var(--voc-ink-2)]">{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              </aside>
            </section>
          ) : (
            <section className="mt-6 grid gap-4 xl:grid-cols-[1.45fr_1fr]">
              <div className="space-y-4">
                {sessionConfig.mode === 'full_test' && !sessionCompleted && (
                  <PartIndicator part={currentPart} />
                )}
                <ConversationTranscript entries={conversationEntries} />
                {sessionCompleted ? (
                  <RubricResultPanel rubric={rubricResult} sessionId={sessionId} />
                ) : (
                  lastAnalysis && <AnalysisPanel analysis={lastAnalysis} />
                )}
              </div>

              <aside className="space-y-4">
                <div className="panel self-start">
                  <div className="panel__head">
                    <span className="panel__title">Micro</span>
                    <RoleBadge role={role} />
                  </div>
                  <div className="panel__body">
                    <button
                      type="button"
                      onClick={toggleMic}
                      disabled={!sessionId || role === 'connecting' || sessionCompleted}
                      className="flex w-full flex-col items-center justify-center gap-3 border px-4 py-8 transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                      style={{
                        borderColor: isRecording ? 'var(--voc-accent)' : 'var(--voc-line-strong)',
                        background: isRecording ? 'var(--voc-accent-soft)' : 'transparent',
                      }}
                      aria-label={role === 'listening' ? 'Dừng ghi âm và gửi' : 'Bắt đầu ghi âm'}
                    >
                      <span
                        className="inline-flex h-16 w-16 items-center justify-center rounded-full"
                        style={{
                          background: isRecording ? 'var(--voc-accent)' : 'var(--voc-paper-2)',
                          color: isRecording ? 'var(--voc-on-accent)' : 'var(--voc-ink)',
                          transform: isRecording ? `scale(${1 + micLevel * 0.12})` : undefined,
                          transition: 'transform 90ms linear',
                        }}
                      >
                        {isRecording || role === 'listening' ? <Mic size={26} /> : <MicOff size={26} />}
                      </span>
                      <span className="text-[13px] font-medium text-[var(--voc-ink)]">
                        {isRecording || role === 'listening' ? 'Dừng & gửi' : 'Bắt đầu nói'}
                      </span>
                    </button>

                    {isRecording && (
                      <div className="mt-3">
                        <div className="progress">
                          <div
                            className="progress__bar"
                            style={{ width: `${Math.round(micLevel * 100)}%`, transition: 'width 90ms linear' }}
                          />
                        </div>
                        <p className="mt-1.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--voc-ink-3)]">
                          Mức âm thanh
                        </p>
                      </div>
                    )}

                    {micNotice && (
                      <p className="mt-3 border-l-2 border-[var(--voc-accent)] pl-2.5 text-[11.5px] leading-5 text-[var(--voc-ink-2)]">
                        {micNotice}
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={toggleAutoSpeak}
                      className="btn btn--sm mt-3 w-full"
                      title={autoSpeak ? 'Tắt giọng đọc AI' : 'Bật giọng đọc AI'}
                    >
                      {autoSpeak ? <Volume2 /> : <VolumeX />}
                      {autoSpeak ? 'Giọng AI đang bật' : 'Giọng AI đang tắt'}
                    </button>

                    {sessionCompleted && (
                      <p className="mt-3 text-[11.5px] text-[var(--voc-ink-3)]">
                        Phiên đã hoàn thành. Xem kết quả trong khung hội thoại.
                      </p>
                    )}

                    {error && (
                      <p className="mt-3 border-l-2 border-[var(--voc-bad)] pl-2.5 text-[11.5px] leading-5 text-[var(--voc-bad)]">
                        {error}
                      </p>
                    )}
                  </div>
                </div>

                {cueCard && <CueCardPanel cueCard={cueCard} prepSecondsLeft={prepSecondsLeft} />}

                <div className="panel">
                  <div className="panel__head">
                    <span className="panel__title">Phiên hiện tại</span>
                  </div>
                  <div className="panel__body space-y-2">
                    {[
                      ['Chế độ', SESSION_MODE_LABELS[sessionConfig.mode]],
                      ['Phần', PART_LABELS[currentPart]],
                      ['Chủ đề', sessionConfig.topic || 'Tự do'],
                      ['Đã nói', `${completedTurns.length} lượt`],
                    ].map(([label, value]) => (
                      <div key={label} className="flex items-baseline justify-between gap-3">
                        <span className="text-[11.5px] text-[var(--voc-ink-3)]">{label}</span>
                        <span className="text-right text-[12px] font-medium text-[var(--voc-ink)]">{value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </aside>
            </section>
          )}
        </>
      )}

      {showHistory && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 px-4 pt-10">
          <div className="w-full max-w-2xl rounded border border-[var(--voc-line-strong)] bg-[var(--voc-panel)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--voc-line)] px-5 py-3.5">
              <div>
                <p className="mono-label">Lịch sử</p>
                <p className="mt-0.5 text-[13px] font-medium text-[var(--voc-ink)]">Phiên luyện nói</p>
              </div>
              <div className="flex items-center gap-1.5">
                {selectableHistoryIds.length > 0 && !loadingHistory && (
                  <>
                    <button
                      type="button"
                      onClick={() => setSelectedHistoryIds(
                        selectedHistoryIds.size === selectableHistoryIds.length ? new Set() : new Set(selectableHistoryIds)
                      )}
                      className="btn btn--ghost btn--sm"
                    >
                      {selectedHistoryIds.size === selectableHistoryIds.length ? 'Bỏ chọn' : 'Chọn hết'}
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
                <p className="px-2 py-10 text-center text-[13px] text-[var(--voc-ink-3)]">Chưa có phiên luyện nói nào.</p>
              ) : (
                <div className="divide-y divide-[var(--voc-line)]">
                  {history.map((item) => (
                    <div key={item.sessionId} className="flex items-center gap-3 px-2 py-2.5">
                      <input
                        type="checkbox"
                        checked={selectedHistoryIds.has(item.sessionId)}
                        onChange={() => toggleHistorySelection(item.sessionId)}
                        disabled={item.sessionId === sessionId}
                        aria-label={item.sessionId === sessionId ? 'Phiên đang mở không thể xoá' : `Chọn phiên ${item.topic}`}
                        className="h-3.5 w-3.5 shrink-0 accent-[var(--voc-accent)] disabled:cursor-not-allowed disabled:opacity-40"
                      />
                      <button
                        type="button"
                        onClick={() => void openHistoryDetail(item.sessionId)}
                        className="flex min-w-0 flex-1 items-center justify-between gap-4 text-left"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-medium text-[var(--voc-ink)]">{item.topic}</span>
                          <span className="mt-0.5 block text-[11px] text-[var(--voc-ink-3)]">
                            {SESSION_MODE_LABELS[item.mode]} · {PART_LABELS[item.part]} · {item.turnCount} lượt ·{' '}
                            {formatSessionDate(item.updatedAtUtc)}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          {item.overall != null ? (
                            <span className="badge badge--accent">{item.overall.toFixed(1)}</span>
                          ) : (
                            <span className="text-[11px] text-[var(--voc-ink-3)]">
                              {item.sessionId === sessionId ? 'Đang mở' : item.status === 'active' ? 'Đang diễn ra' : 'Chưa có điểm'}
                            </span>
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
