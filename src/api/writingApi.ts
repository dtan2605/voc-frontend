import axiosInstance from './axiosInstance'
import type { WritingPrompt, WritingSubmission, WritingSubmissionSummary, WritingTaskType } from '../types/writing'

const WRITING_URL = '/api/writing'

export const writingApi = {
  getPrompts: async (taskType?: WritingTaskType, signal?: AbortSignal): Promise<WritingPrompt[]> => {
    const response = await axiosInstance.get<WritingPrompt[]>(`${WRITING_URL}/prompts`, {
      params: taskType ? { taskType } : undefined,
      signal,
    })
    return response.data
  },

  generatePrompt: async (taskType: WritingTaskType, signal?: AbortSignal): Promise<WritingPrompt> => {
    const response = await axiosInstance.post<WritingPrompt>(
      `${WRITING_URL}/prompts/generate`,
      { taskType },
      { signal, timeout: 60000 }
    )
    return response.data
  },

  submitEssay: async (promptId: string, essayText: string): Promise<WritingSubmission | null> => {
    try {
      // Grading server-side now retries internally (up to 3 attempts x 55s)
      // before giving up, so a transient failure resolves into a real score
      // instead of surfacing "try again" to the user - this timeout must
      // cover that full worst case plus network overhead.
      const response = await axiosInstance.post<WritingSubmission>(
        `${WRITING_URL}/submissions`,
        { promptId, essayText },
        { timeout: 200000 }
      )
      return response.data
    } catch {
      return null
    }
  },

  getSubmissions: async (): Promise<WritingSubmissionSummary[]> => {
    try {
      const response = await axiosInstance.get<WritingSubmissionSummary[]>(`${WRITING_URL}/submissions`)
      return response.data
    } catch {
      return []
    }
  },

  getSubmission: async (submissionId: string): Promise<WritingSubmission | null> => {
    try {
      const response = await axiosInstance.get<WritingSubmission>(`${WRITING_URL}/submissions/${submissionId}`)
      return response.data
    } catch {
      return null
    }
  },

  deleteSubmissions: async (submissionIds: string[]): Promise<number | null> => {
    try {
      const response = await axiosInstance.delete<{ deletedCount: number }>(`${WRITING_URL}/submissions`, {
        data: { submissionIds },
      })
      return response.data.deletedCount
    } catch {
      return null
    }
  },
}
