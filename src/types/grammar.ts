export interface GrammarTense {
  id: string
  name: string
  desc: string
  group: string
}

export interface GrammarTenseGroup {
  id: string
  label: string
  tenseIds: string[]
}

export interface GrammarTensesResponse {
  tenses: GrammarTense[]
  groups: GrammarTenseGroup[]
}

// docs/report/2026-08-30-grammar-empty-diagnosis-and-fix-plan.md (6.5):
// deliberately no `answer`/`answerIndex`/`explanation`/`sourceSentence` here -
// generate-batch used to hand the correct answer (and, via sourceSentence,
// the fully-formed correct sentence) to the client before they submitted
// anything. The server now reveals those only in GrammarCheckResponse, after
// the user has actually answered.
export interface GrammarQuestion {
  id: string
  question: string
  hint: string
  choices: string[]
  tense: string
  focusType: string
  baseVerb: string
  questionType: 'fill_in_blank' | 'multiple_choice' | string
  isSynthetic: boolean
  qualityScore: number
}

export interface GrammarBatchResponse {
  questions: GrammarQuestion[]
  tense: string
  count: number
}

export interface GrammarCheckRequest {
  questionId: string
  userAnswer: string
  sessionToken?: string | null
}

export interface GrammarCheckResponse {
  isCorrect: boolean
  matchedAnswer: string | null
  expectedAnswer: string
  normalizedUserAnswer: string
  feedback: string
  explanation: string
  confidence: number
  source: string
}

export interface GrammarPracticeSessionSummary {
  id: string
  tenseId: string
  tenseName: string
  totalQuestions: number
  correctAnswers: number
  accuracy: number
  durationSeconds: number
  createdAtUtc: string
  questionTypeSummary: Record<string, number>
}

export interface GrammarPracticeOverview {
  totalSessions: number
  totalQuestions: number
  correctAnswers: number
  averageAccuracy: number
  currentStudyStreakDays: number
  bestStudyStreakDays: number
  lastPracticedAtUtc?: string | null
}

export interface GrammarTenseProgress {
  tenseId: string
  tenseName: string
  totalSessions: number
  totalQuestions: number
  correctAnswers: number
  averageAccuracy: number
}

export interface GrammarDailyActivity {
  date: string
  questionCount: number
  correctCount: number
}

export interface GrammarPracticeSummaryResponse {
  overview: GrammarPracticeOverview
  recentSessions: GrammarPracticeSessionSummary[]
  tenseProgress: GrammarTenseProgress[]
  dailyActivity: GrammarDailyActivity[]
}

export interface GrammarPracticeAttempt {
  questionId: string
  questionText: string
  tenseId: string
  questionType: string
  userAnswer: string
  correctAnswer: string
  isCorrect: boolean
  explanation: string
}

export interface GrammarPracticeSessionDetail {
  session: GrammarPracticeSessionSummary
  attempts: GrammarPracticeAttempt[]
}

// Giai đoạn E: totalQuestions/correctAnswers/tenseId/tenseName/questionTypeCounts
// are no longer sent by the client - the server tallies them itself against
// each /api/grammar/check call for this sessionToken (see
// GrammarPracticeController.StartPracticeSession/SavePracticeSession).
export interface SaveGrammarPracticeSessionRequest {
  sessionToken: string
  durationSeconds: number
}

export interface StartGrammarPracticeSessionRequest {
  tenseId: string
  tenseName: string
}

export interface StartGrammarPracticeSessionResponse {
  sessionToken: string
}
