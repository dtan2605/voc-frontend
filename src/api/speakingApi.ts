import axiosInstance from './axiosInstance'
import type {
  FeedbackCategory,
  HealthResponse,
  SpeakingScoreBreakdown,
  SpeakingSessionResponse,
  SpeakingSessionSummary,
  SpeakingTurnResult,
} from '../types/speaking'

export interface SpeakingFeedbackResponse {
  reportId: string
  createdAtUtc: string
}

const SPEECH_URL = '/api/speaking'

export const speakingApi = {
  /** Mints a one-time, short-lived WebSocket ticket over a normal authenticated
   * (header-based) REST call - browsers cannot set an Authorization header on
   * a WebSocket handshake, so this replaces putting the real access token in
   * the socket URL's query string, where it could be captured by access logs. */
  getWsTicket: async (): Promise<string | null> => {
    try {
      const response = await axiosInstance.post<{ ticket: string; expiresInSeconds: number }>(
        `${SPEECH_URL}/ws-ticket`
      )
      return response.data.ticket
    } catch {
      return null
    }
  },

  health: async (): Promise<HealthResponse | null> => {
    try {
      const response = await axiosInstance.get<HealthResponse>(`${SPEECH_URL}/health`, {
        validateStatus: () => true,
      })
      if (response.status >= 400) return null
      return response.data
    } catch {
      return null
    }
  },

  listSessions: async (): Promise<SpeakingSessionSummary[]> => {
    try {
      const response = await axiosInstance.get<SpeakingSessionSummary[]>(`${SPEECH_URL}/sessions`)
      return response.data
    } catch {
      return []
    }
  },

  getSession: async (sessionId: string): Promise<SpeakingSessionResponse | null> => {
    try {
      const response = await axiosInstance.get<SpeakingSessionResponse>(
        `${SPEECH_URL}/sessions/${sessionId}`
      )
      return response.data
    } catch {
      return null
    }
  },

  deleteSessions: async (sessionIds: string[]): Promise<number | null> => {
    try {
      const response = await axiosInstance.delete<{ deletedCount: number }>(`${SPEECH_URL}/sessions`, {
        data: { sessionIds },
      })
      return response.data.deletedCount
    } catch {
      return null
    }
  },

  createSession: async (payload: {
    part?: string
    topic?: string
    autoSpeak?: boolean
    userGoal?: string
  }): Promise<SpeakingSessionResponse | null> => {
    try {
      const response = await axiosInstance.post<SpeakingSessionResponse>(
        `${SPEECH_URL}/sessions`,
        payload
      )
      return response.data
    } catch {
      return null
    }
  },

  submitTextTurn: async (
    sessionId: string,
    text: string
  ): Promise<SpeakingTurnResult | null> => {
    try {
      const data = new FormData()
      data.append('text', text)
      const response = await axiosInstance.post<SpeakingTurnResult>(
        `${SPEECH_URL}/sessions/${sessionId}/turns`,
        data,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      )
      return response.data
    } catch {
      return null
    }
  },

  submitAudioTurn: async (
    sessionId: string,
    audio: File
  ): Promise<SpeakingTurnResult | null> => {
    try {
      const data = new FormData()
      data.append('audio', audio)
      const response = await axiosInstance.post<SpeakingTurnResult>(
        `${SPEECH_URL}/sessions/${sessionId}/turns`,
        data,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      )
      return response.data
    } catch {
      return null
    }
  },

  reportFeedback: async (
    sessionId: string,
    payload: { turnId?: string; category: FeedbackCategory; comment?: string }
  ): Promise<SpeakingFeedbackResponse | null> => {
    try {
      const response = await axiosInstance.post<SpeakingFeedbackResponse>(
        `${SPEECH_URL}/sessions/${sessionId}/feedback`,
        payload
      )
      return response.data
    } catch {
      return null
    }
  },
}

const formatScore = (value: number | null) => (value == null ? 'N/A' : value.toFixed(1))

export const formatScores = (scores: SpeakingScoreBreakdown) => {
  return {
    fluencyAndCoherence: formatScore(scores.fluencyAndCoherence),
    lexicalResource: formatScore(scores.lexicalResource),
    grammaticalRangeAccuracy: formatScore(scores.grammaticalRangeAccuracy),
    pronunciation: formatScore(scores.pronunciation),
    overall: formatScore(scores.overall),
  }
}
