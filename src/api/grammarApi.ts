import axiosInstance from './axiosInstance'
import type {
  GrammarBatchResponse,
  GrammarCheckRequest,
  GrammarCheckResponse,
  GrammarPracticeSessionDetail,
  GrammarPracticeSummaryResponse,
  GrammarPracticeSessionSummary,
  GrammarTensesResponse,
  SaveGrammarPracticeSessionRequest,
  StartGrammarPracticeSessionRequest,
  StartGrammarPracticeSessionResponse,
} from '../types/grammar'

// docs/report/2026-08-30-grammar-empty-diagnosis-and-fix-plan.md (6.3):
// every Grammar request goes through this module instead of calling
// axiosInstance directly from components, so the request shape only needs
// to be kept in sync with the backend in one place.
export const grammarApi = {
  getTenses: async () => {
    const response = await axiosInstance.get<GrammarTensesResponse>('/api/grammar/tenses')
    return response.data
  },

  generateBatch: async (tense: string, count: number) => {
    const response = await axiosInstance.post<GrammarBatchResponse>(
      '/api/grammar/generate-batch',
      { tense, count },
      { timeout: 600000 }
    )
    return response.data
  },

  checkAnswer: async (data: GrammarCheckRequest) => {
    const response = await axiosInstance.post<GrammarCheckResponse>('/api/grammar/check', data)
    return response.data
  },

  startPracticeSession: async (data: StartGrammarPracticeSessionRequest) => {
    const response = await axiosInstance.post<StartGrammarPracticeSessionResponse>(
      '/api/grammar/practice-sessions/start',
      data
    )
    return response.data
  },

  savePracticeSession: async (data: SaveGrammarPracticeSessionRequest) => {
    const response = await axiosInstance.post<GrammarPracticeSessionSummary>('/api/grammar/practice-sessions', data)
    return response.data
  },

  getPracticeSummary: async () => {
    const response = await axiosInstance.get<GrammarPracticeSummaryResponse>('/api/grammar/practice-sessions/summary')
    return response.data
  },

  getPracticeSessions: async (limit = 30) => {
    const response = await axiosInstance.get<GrammarPracticeSessionSummary[]>('/api/grammar/practice-sessions', {
      params: { limit },
    })
    return response.data
  },

  getPracticeSessionDetail: async (id: string) => {
    const response = await axiosInstance.get<GrammarPracticeSessionDetail>(`/api/grammar/practice-sessions/${id}`)
    return response.data
  },

  deletePracticeSessions: async (sessionIds: string[]) => {
    const response = await axiosInstance.delete<{ deletedCount: number }>('/api/grammar/practice-sessions', {
      data: { sessionIds },
    })
    return response.data
  },
}
