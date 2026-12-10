export type SpeakingPart = 'part_1' | 'part_2' | 'part_3'
export type SpeakSource = 'audio' | 'text'
export type SessionStatus = 'active' | 'completed'
// "pending" means the Coach's reply has already arrived but the background
// Analyzer hasn't finished yet - a later `analysis` message carries the real
// scores/errors once it does. See docs/report for the realtime speaking plan.
export type ScoringStatus = 'scored' | 'scoring_unavailable' | 'pending'
export type SessionMode = 'practice' | 'full_test'
export type QualityGateStatus = 'not_evaluated' | 'passed' | 'failed'
export type FeedbackCategory = 'score_too_high' | 'score_too_low' | 'wrong_feedback' | 'technical_error' | 'other'

export interface SpeakingScoreBreakdown {
  fluencyAndCoherence: number | null
  lexicalResource: number | null
  grammaticalRangeAccuracy: number | null
  pronunciation: number | null
  overall: number | null
}

export interface SpeakingErrorItem {
  issue: string
  correction: string
  example: string
}

export interface RubricCriterionResult {
  band: number | null
  confidence: number | null
  evidence: string[]
}

// Session-level result from the Examiner pass - the "official-like" score for
// a completed full_test session. Distinct from the lightweight per-turn
// `scores` below, which are only an indicative practice signal.
export interface SpeakingRubricResult {
  rubricVersion: string
  modelVersion: string
  promptVersion: string
  fluencyAndCoherence: RubricCriterionResult
  lexicalResource: RubricCriterionResult
  grammaticalRangeAccuracy: RubricCriterionResult
  pronunciation: RubricCriterionResult
  overall: number | null
  status: ScoringStatus
  qualityGateStatus: QualityGateStatus
  generatedAtUtc: string
}

export interface CueCard {
  topic: string
  bulletPoints: string[]
  prepSeconds: number
}

export interface SpeakingTurnResponse {
  turnId: string
  part: SpeakingPart
  question: string
  userTranscript: string
  assistantReply: string
  followUpQuestion: string
  speakingSummary: string
  pronunciationSummary: string
  memorySummary: string
  source: SpeakSource
  scoringStatus: ScoringStatus
  scores: SpeakingScoreBreakdown
  errors: SpeakingErrorItem[]
  rephrasing: string
  wordCount: number
  ttsAudioBase64?: string | null
  ttsMimeType?: string | null
  createdAtUtc: string
}

export interface SpeakingSessionResponse {
  sessionId: string
  part: SpeakingPart
  mode: SessionMode
  topic: string
  autoSpeak: boolean
  status: SessionStatus
  currentQuestion: string
  memorySummary: string
  cueCard?: CueCard | null
  rubricResult?: SpeakingRubricResult | null
  turns: SpeakingTurnResponse[]
  createdAtUtc: string
  updatedAtUtc: string
}

export interface SpeakingTurnResult {
  session: SpeakingSessionResponse
  turn: SpeakingTurnResponse
}

/** Lightweight row for a session history list - no turns/transcripts, see
 * SpeakingSessionResponse for the full single-session detail. */
export interface SpeakingSessionSummary {
  sessionId: string
  part: SpeakingPart
  mode: SessionMode
  topic: string
  status: SessionStatus
  overall: number | null
  turnCount: number
  createdAtUtc: string
  updatedAtUtc: string
}

export interface HealthResponse {
  status: string
  stt: string
  llm: string
  tts: string
  memoryStore?: string | null
  whisperModel?: string | null
  ollamaModel?: string | null
  voice?: string | null
}

export interface StartSpeakingRequest {
  part?: SpeakingPart
  topic?: string
  autoSpeak?: boolean
  userGoal?: string
  mode?: SessionMode
}

export interface AudioChunkMessage {
  type: 'audio_start'
  mimeType?: string | null
}

export interface AudioEndMessage {
  type: 'audio_end'
}

export interface StartMessage {
  type: 'start'
  part?: SpeakingPart
  topic?: string
  autoSpeak?: boolean
  userGoal?: string
  mode?: SessionMode
}

export interface TextMessage {
  type: 'text'
  text: string
}

export interface ResetMessage {
  type: 'reset'
}

export type WebSocketInbound =
  | { type: 'session_started'; session: SpeakingSessionResponse }
  | { type: 'segment_started' }
  | { type: 'segment_empty' }
  | { type: 'transcript'; text: string }
  | { type: 'analysis'; turnId?: string; speakingSummary: string; pronunciationSummary: string; memorySummary: string; scoringStatus: ScoringStatus; scores: SpeakingScoreBreakdown; errors: SpeakingErrorItem[]; rephrasing: string; expectedAnswer: string }
  | { type: 'assistant_sentence'; text: string; index: number; audioBase64?: string | null; mimeType?: string | null; final: boolean }
  | { type: 'turn_complete'; session: SpeakingSessionResponse; turn: SpeakingTurnResponse }
  | ({ type: 'cue_card' } & CueCard)
  | { type: 'part_transition'; part: SpeakingPart }
  // `rubric` is null the instant the test completes - Examiner scoring runs in
  // the background and arrives later via `scoring_ready` (see docs/report).
  | { type: 'session_complete'; session: SpeakingSessionResponse; rubric: SpeakingRubricResult | null }
  | { type: 'scoring_ready'; sessionId: string; rubric: SpeakingRubricResult }
  | { type: 'turn_skipped'; reason: string }
  | { type: 'reset_ack' }
  | { type: 'error'; message: string }

export type WebSocketOutbound =
  | StartMessage
  | AudioChunkMessage
  | AudioEndMessage
  | TextMessage
  | ResetMessage

export type SubmitSpeakingResponse = SpeakingSessionResponse

export interface SubmitSpeakingForm {
  text?: string
  audio?: File | null
}
