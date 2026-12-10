export interface Note {
  id: number
  title: string
  content: string
  createdAt: string
  updatedAt: string
}

export interface UpsertNoteRequest {
  title: string
  content: string
}
