import axiosInstance from './axiosInstance'

type Params = Record<string, string | number | undefined>

export const analyticsApi = {
  getStudyStats: async (params?: Params) => {
    const res = await axiosInstance.get('/api/analytics/stats', { params })
    return res.data
  },
  getStreaks: async (params?: Params) => {
    const res = await axiosInstance.get('/api/analytics/streaks', { params })
    return res.data
  },
  getMastery: async (params?: Params) => {
    const res = await axiosInstance.get('/api/analytics/mastery', { params })
    return res.data
  },
}
