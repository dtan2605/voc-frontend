import axiosInstance from './axiosInstance'
import type { LoginRequest, RegisterRequest, AuthResponse, RegisterResponse } from '../types/auth'
import { API_ROUTES } from '../config/api'

export const authApi = {
  login: (data: LoginRequest) =>
    axiosInstance.post<AuthResponse>(`${API_ROUTES.auth}/login`, data),

  register: (data: RegisterRequest) =>
    axiosInstance.post<RegisterResponse>(`${API_ROUTES.auth}/register`, data),

  verifyEmail: (token: string) =>
    axiosInstance.post<AuthResponse>(`${API_ROUTES.auth}/verify-email`, { token }),

  resendVerification: (email: string) =>
    axiosInstance.post<{ message: string }>(`${API_ROUTES.auth}/resend-verification`, { email }),

  forgotPassword: (email: string) =>
    axiosInstance.post<{ message: string }>(`${API_ROUTES.auth}/forgot-password`, { email }),

  resetPassword: (token: string, newPassword: string) =>
    axiosInstance.post<AuthResponse>(`${API_ROUTES.auth}/reset-password`, { token, newPassword }),

  refresh: (refreshToken: string) =>
    axiosInstance.post<AuthResponse>(`${API_ROUTES.auth}/refresh`, { refreshToken }),

  revoke: (refreshToken: string) =>
    axiosInstance.post(`${API_ROUTES.auth}/revoke`, { refreshToken }),
}
