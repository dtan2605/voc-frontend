import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { authApi } from '../../api/authApi'
import { userApi } from '../../api/userApi'
import type { LoginRequest, RegisterRequest } from '../../types/auth'
import type { UserProfile } from '../../types/user'

interface AuthState {
  user: UserProfile | null
  accessToken: string | null
  refreshToken: string | null
  isLoading: boolean
  error: string | null
  isAuthenticated: boolean
  // Set after a successful register, or a login blocked on an unverified
  // email - lets the UI show "check your inbox" / "resend" without a token
  // having been issued yet.
  pendingVerificationEmail: string | null
  registrationMessage: string | null
  emailNotVerified: boolean
  // Generic confirmation shown after requesting a password reset - never
  // reveals whether the email actually has an account (see
  // AuthController.ForgotPassword).
  forgotPasswordMessage: string | null
}

interface RejectedApiError {
  message: string
  status?: number
  emailNotVerified?: boolean
}

const initialState: AuthState = {
  user: null,
  accessToken: localStorage.getItem('accessToken'),
  refreshToken: localStorage.getItem('refreshToken'),
  isLoading: false,
  error: null,
  isAuthenticated: !!localStorage.getItem('accessToken'),
  pendingVerificationEmail: null,
  registrationMessage: null,
  emailNotVerified: false,
  forgotPasswordMessage: null,
}

function extractErrorMessage(data: unknown, fallback: string): string {
  if (typeof data === 'string' && data.trim()) {
    return data
  }
  if (data && typeof data === 'object' && 'message' in data && typeof (data as { message: unknown }).message === 'string') {
    return (data as { message: string }).message
  }
  return fallback
}

export const login = createAsyncThunk(
  'auth/login',
  async (data: LoginRequest, { rejectWithValue }) => {
    try {
      const res = await authApi.login(data)
      return res.data
    } catch (err: unknown) {
      const e = err as { response?: { data?: unknown; status?: number } }
      const responseData = e.response?.data as { error?: string } | undefined
      return rejectWithValue({
        message: extractErrorMessage(e.response?.data, 'Login failed. Please check your credentials.'),
        status: e.response?.status,
        emailNotVerified: responseData?.error === 'email_not_verified',
      } satisfies RejectedApiError)
    }
  }
)

export const register = createAsyncThunk(
  'auth/register',
  async (data: RegisterRequest, { rejectWithValue }) => {
    try {
      const res = await authApi.register(data)
      return { response: res.data, email: data.email.trim().toLowerCase() }
    } catch (err: unknown) {
      const e = err as { response?: { data?: unknown; status?: number } }
      return rejectWithValue({
        message: extractErrorMessage(e.response?.data, 'Registration failed. Please try again.'),
        status: e.response?.status,
      } satisfies RejectedApiError)
    }
  }
)

export const verifyEmail = createAsyncThunk(
  'auth/verifyEmail',
  async (token: string, { rejectWithValue }) => {
    try {
      const res = await authApi.verifyEmail(token)
      return res.data
    } catch (err: unknown) {
      const e = err as { response?: { data?: unknown; status?: number } }
      return rejectWithValue({
        message: extractErrorMessage(e.response?.data, 'Verification failed. Please try again.'),
        status: e.response?.status,
      } satisfies RejectedApiError)
    }
  }
)

export const resendVerification = createAsyncThunk(
  'auth/resendVerification',
  async (email: string, { rejectWithValue }) => {
    try {
      const res = await authApi.resendVerification(email)
      return res.data
    } catch (err: unknown) {
      const e = err as { response?: { data?: unknown; status?: number } }
      return rejectWithValue({
        message: extractErrorMessage(e.response?.data, 'Failed to resend verification email.'),
        status: e.response?.status,
      } satisfies RejectedApiError)
    }
  }
)

export const forgotPassword = createAsyncThunk(
  'auth/forgotPassword',
  async (email: string, { rejectWithValue }) => {
    try {
      const res = await authApi.forgotPassword(email)
      return res.data
    } catch (err: unknown) {
      const e = err as { response?: { data?: unknown; status?: number } }
      return rejectWithValue({
        message: extractErrorMessage(e.response?.data, 'Failed to send password reset email.'),
        status: e.response?.status,
      } satisfies RejectedApiError)
    }
  }
)

export const resetPassword = createAsyncThunk(
  'auth/resetPassword',
  async ({ token, newPassword }: { token: string; newPassword: string }, { rejectWithValue }) => {
    try {
      const res = await authApi.resetPassword(token, newPassword)
      return res.data
    } catch (err: unknown) {
      const e = err as { response?: { data?: unknown; status?: number } }
      return rejectWithValue({
        message: extractErrorMessage(e.response?.data, 'Failed to reset password.'),
        status: e.response?.status,
      } satisfies RejectedApiError)
    }
  }
)

export const fetchProfile = createAsyncThunk(
  'auth/fetchProfile',
  async (_, { rejectWithValue }) => {
    try {
      const res = await userApi.getProfile()
      return res.data
    } catch (err: unknown) {
      const e = err as { response?: { data?: string; status?: number } }
      return rejectWithValue({
        message: e.response?.data ?? 'Failed to load profile.',
        status: e.response?.status,
      } satisfies RejectedApiError)
    }
  }
)

export const logout = createAsyncThunk<void, void, { state: { auth: AuthState } }>(
  'auth/logout',
  async (_, { getState }) => {
    const { refreshToken } = getState().auth

    if (refreshToken) {
      try {
        await authApi.revoke(refreshToken)
      } catch {
        // Ignore revoke errors and clear the local session anyway.
      }
    }

    localStorage.removeItem('accessToken')
    localStorage.removeItem('refreshToken')
  }
)

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null
    },
    clearPendingVerification: (state) => {
      state.pendingVerificationEmail = null
      state.registrationMessage = null
    },
    clearForgotPasswordMessage: (state) => {
      state.forgotPasswordMessage = null
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(login.pending, (state) => {
        state.isLoading = true
        state.error = null
        state.emailNotVerified = false
      })
      .addCase(login.fulfilled, (state, action) => {
        state.isLoading = false
        state.accessToken = action.payload.accessToken
        state.refreshToken = action.payload.refreshToken
        state.isAuthenticated = true
        state.pendingVerificationEmail = null
        state.emailNotVerified = false
        localStorage.setItem('accessToken', action.payload.accessToken)
        localStorage.setItem('refreshToken', action.payload.refreshToken)
      })
      .addCase(login.rejected, (state, action) => {
        state.isLoading = false
        const payload = action.payload as RejectedApiError | undefined
        state.error = payload?.message ?? 'Login failed.'
        state.emailNotVerified = payload?.emailNotVerified ?? false
        if (payload?.emailNotVerified) {
          state.pendingVerificationEmail = action.meta.arg.email.trim().toLowerCase()
        }
      })
      .addCase(register.pending, (state) => {
        state.isLoading = true
        state.error = null
      })
      .addCase(register.fulfilled, (state, action) => {
        state.isLoading = false
        // Registering no longer logs the account in directly - it must be
        // verified via the emailed link first (see AuthController.Register).
        state.pendingVerificationEmail = action.payload.email
        state.registrationMessage = action.payload.response.message
        state.emailNotVerified = false
      })
      .addCase(register.rejected, (state, action) => {
        state.isLoading = false
        state.error = (action.payload as RejectedApiError | undefined)?.message ?? 'Registration failed.'
      })
      .addCase(verifyEmail.pending, (state) => {
        state.isLoading = true
        state.error = null
      })
      .addCase(verifyEmail.fulfilled, (state, action) => {
        state.isLoading = false
        state.accessToken = action.payload.accessToken
        state.refreshToken = action.payload.refreshToken
        state.isAuthenticated = true
        state.pendingVerificationEmail = null
        state.registrationMessage = null
        state.emailNotVerified = false
        localStorage.setItem('accessToken', action.payload.accessToken)
        localStorage.setItem('refreshToken', action.payload.refreshToken)
      })
      .addCase(verifyEmail.rejected, (state, action) => {
        state.isLoading = false
        state.error = (action.payload as RejectedApiError | undefined)?.message ?? 'Verification failed.'
      })
      .addCase(resendVerification.pending, (state) => {
        state.isLoading = true
        state.error = null
      })
      .addCase(resendVerification.fulfilled, (state, action) => {
        state.isLoading = false
        state.registrationMessage = action.payload.message
      })
      .addCase(resendVerification.rejected, (state, action) => {
        state.isLoading = false
        state.error = (action.payload as RejectedApiError | undefined)?.message ?? 'Failed to resend verification email.'
      })
      .addCase(forgotPassword.pending, (state) => {
        state.isLoading = true
        state.error = null
      })
      .addCase(forgotPassword.fulfilled, (state, action) => {
        state.isLoading = false
        state.forgotPasswordMessage = action.payload.message
      })
      .addCase(forgotPassword.rejected, (state, action) => {
        state.isLoading = false
        state.error = (action.payload as RejectedApiError | undefined)?.message ?? 'Failed to send password reset email.'
      })
      .addCase(resetPassword.pending, (state) => {
        state.isLoading = true
        state.error = null
      })
      .addCase(resetPassword.fulfilled, (state, action) => {
        state.isLoading = false
        state.accessToken = action.payload.accessToken
        state.refreshToken = action.payload.refreshToken
        state.isAuthenticated = true
        state.forgotPasswordMessage = null
        localStorage.setItem('accessToken', action.payload.accessToken)
        localStorage.setItem('refreshToken', action.payload.refreshToken)
      })
      .addCase(resetPassword.rejected, (state, action) => {
        state.isLoading = false
        state.error = (action.payload as RejectedApiError | undefined)?.message ?? 'Failed to reset password.'
      })
      .addCase(fetchProfile.pending, (state) => {
        state.isLoading = true
        state.error = null
      })
      .addCase(fetchProfile.fulfilled, (state, action) => {
        state.isLoading = false
        state.user = action.payload
      })
      .addCase(fetchProfile.rejected, (state, action) => {
        state.isLoading = false
        const payload = action.payload as RejectedApiError | undefined
        state.error = payload?.message ?? 'Failed to load profile.'
        if (payload?.status === 401) {
          state.user = null
          state.accessToken = null
          state.refreshToken = null
          state.isAuthenticated = false
          localStorage.removeItem('accessToken')
          localStorage.removeItem('refreshToken')
        }
      })
      .addCase(logout.fulfilled, (state) => {
        state.user = null
        state.accessToken = null
        state.refreshToken = null
        state.isAuthenticated = false
        state.error = null
        state.isLoading = false
      })
  },
})

export const { clearError, clearPendingVerification, clearForgotPasswordMessage } = authSlice.actions
export default authSlice.reducer
