import axiosInstance from './axiosInstance'
import type {
  Band,
  BandRequest,
  PagedResult,
  Topic,
  TopicRequest,
  VocabularyAiSuggestion,
  VocabularyAiSuggestionRequest,
  VocabularyItem,
  VocabularyRequest,
} from '../types/vocabulary'

// docs/report/2026-08-30-vocabulary-basic-advanced-filter-plan.md (7.1):
// `bandId`/`topicId` used to exist here and the basic filter menu sent them,
// but the backend only ever read `bands`/`topics` (CSV) - the basic filter
// silently did nothing server-side. Removed rather than kept "just in case"
// so a mismatch like that can't hide behind an unused field again; both the
// basic and advanced filters now go through `bands`/`topics` (a single id
// is just a one-element CSV).
export interface VocabularyQuery {
  search?: string
  topics?: string
  bands?: string
  pos?: string
  page?: number
  pageSize?: number
}

const buildParams = (query: Record<string, string | number | undefined>) => {
  const params = new URLSearchParams()

  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== '') {
      params.set(key, String(value))
    }
  })

  return params
}

export const vocabApi = {
  getVocabulary: async (query: VocabularyQuery) => {
    const params = buildParams({ ...query })
    const suffix = params.toString()
    const response = await axiosInstance.get<PagedResult<VocabularyItem>>(
      suffix ? `/api/vocabulary?${suffix}` : '/api/vocabulary'
    )
    return response.data
  },

  getVocabularyById: async (id: number) => {
    const response = await axiosInstance.get<VocabularyItem>(`/api/vocabulary/${id}`)
    return response.data
  },

  createVocabulary: async (data: VocabularyRequest) => {
    const response = await axiosInstance.post<VocabularyItem>('/api/vocabulary', data)
    return response.data
  },

  updateVocabulary: async (id: number, data: VocabularyRequest) => {
    const response = await axiosInstance.put<VocabularyItem>(`/api/vocabulary/${id}`, data)
    return response.data
  },

  deleteVocabulary: async (id: number) => {
    await axiosInstance.delete(`/api/vocabulary/${id}`)
  },

  suggestVocabulary: async (data: VocabularyAiSuggestionRequest) => {
    const response = await axiosInstance.post<VocabularyAiSuggestion>('/api/vocabulary/ai/suggest', data)
    return response.data
  },

  getBands: async (search = '', page = 1, pageSize = 30) => {
    const params = buildParams({ search, page, pageSize })
    const suffix = params.toString()
    const response = await axiosInstance.get<PagedResult<Band>>(suffix ? `/api/bands?${suffix}` : '/api/bands')
    return response.data
  },

  // docs/report/2026-08-30-vocabulary-basic-advanced-filter-plan.md (3.2.E):
  // the server clamps pageSize to 100, so a single getBands(..., 200) call
  // silently drops anything past the first 100 - loop pages instead of
  // asking for a size the server will never honor.
  getAllBands: async (search = ''): Promise<Band[]> => {
    const all: Band[] = []
    let page = 1
    for (;;) {
      const response = await vocabApi.getBands(search, page, 100)
      all.push(...response.items)
      if (all.length >= response.totalItems || response.items.length === 0) break
      page += 1
    }
    return all
  },

  createBand: async (data: BandRequest) => {
    const response = await axiosInstance.post<Band>('/api/bands', data)
    return response.data
  },

  updateBand: async (id: number, data: BandRequest) => {
    const response = await axiosInstance.put<Band>(`/api/bands/${id}`, data)
    return response.data
  },

  deleteBand: async (id: number) => {
    await axiosInstance.delete(`/api/bands/${id}`)
  },

  getTopics: async (search = '', page = 1, pageSize = 30) => {
    const params = buildParams({ search, page, pageSize })
    const suffix = params.toString()
    const response = await axiosInstance.get<PagedResult<Topic>>(suffix ? `/api/topics?${suffix}` : '/api/topics')
    return response.data
  },

  getAllTopics: async (search = ''): Promise<Topic[]> => {
    const all: Topic[] = []
    let page = 1
    for (;;) {
      const response = await vocabApi.getTopics(search, page, 100)
      all.push(...response.items)
      if (all.length >= response.totalItems || response.items.length === 0) break
      page += 1
    }
    return all
  },

  createTopic: async (data: TopicRequest) => {
    const response = await axiosInstance.post<Topic>('/api/topics', data)
    return response.data
  },

  updateTopic: async (id: number, data: TopicRequest) => {
    const response = await axiosInstance.put<Topic>(`/api/topics/${id}`, data)
    return response.data
  },

  deleteTopic: async (id: number) => {
    await axiosInstance.delete(`/api/topics/${id}`)
  },
}
