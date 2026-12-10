import axiosInstance from './axiosInstance'
import type { Note, UpsertNoteRequest } from '../types/notes'

const NOTES_URL = '/api/user/notes'

export const notesApi = {
  list: async (): Promise<Note[]> => {
    try {
      const response = await axiosInstance.get<Note[]>(NOTES_URL)
      return response.data
    } catch {
      return []
    }
  },

  create: async (payload: UpsertNoteRequest): Promise<Note | null> => {
    try {
      const response = await axiosInstance.post<Note>(NOTES_URL, payload)
      return response.data
    } catch {
      return null
    }
  },

  update: async (id: number, payload: UpsertNoteRequest): Promise<Note | null> => {
    try {
      const response = await axiosInstance.put<Note>(`${NOTES_URL}/${id}`, payload)
      return response.data
    } catch {
      return null
    }
  },

  remove: async (id: number): Promise<boolean> => {
    try {
      await axiosInstance.delete(`${NOTES_URL}/${id}`)
      return true
    } catch {
      return false
    }
  },
}
