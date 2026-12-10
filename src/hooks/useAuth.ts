import { useCallback } from 'react'
import { useSelector, useDispatch } from 'react-redux'
import type { RootState, AppDispatch } from '../store'
import {
  login,
  register,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  logout,
  fetchProfile,
  clearError,
  clearPendingVerification,
  clearForgotPasswordMessage,
} from '../store/slices/authSlice'
import type { LoginRequest, RegisterRequest } from '../types/auth'

export const useAuth = () => {
  const dispatch = useDispatch<AppDispatch>()
  const {
    user,
    isLoading,
    error,
    isAuthenticated,
    accessToken,
    pendingVerificationEmail,
    registrationMessage,
    emailNotVerified,
    forgotPasswordMessage,
  } = useSelector((state: RootState) => state.auth)

  const handleLogin = useCallback(
    (data: LoginRequest) => dispatch(login(data)),
    [dispatch]
  )

  const handleRegister = useCallback(
    (data: RegisterRequest) => dispatch(register(data)),
    [dispatch]
  )

  const handleVerifyEmail = useCallback(
    (token: string) => dispatch(verifyEmail(token)),
    [dispatch]
  )

  const handleResendVerification = useCallback(
    (email: string) => dispatch(resendVerification(email)),
    [dispatch]
  )

  const handleForgotPassword = useCallback(
    (email: string) => dispatch(forgotPassword(email)),
    [dispatch]
  )

  const handleResetPassword = useCallback(
    (token: string, newPassword: string) => dispatch(resetPassword({ token, newPassword })),
    [dispatch]
  )

  const handleLogout = useCallback(() => dispatch(logout()), [dispatch])

  const handleFetchProfile = useCallback(() => dispatch(fetchProfile()), [dispatch])

  const handleClearError = useCallback(() => dispatch(clearError()), [dispatch])

  const handleClearPendingVerification = useCallback(() => dispatch(clearPendingVerification()), [dispatch])

  const handleClearForgotPasswordMessage = useCallback(() => dispatch(clearForgotPasswordMessage()), [dispatch])

  const isAdmin = user?.roles.includes('Admin') ?? false

  return {
    user,
    isAdmin,
    isLoading,
    error,
    isAuthenticated,
    accessToken,
    pendingVerificationEmail,
    registrationMessage,
    emailNotVerified,
    forgotPasswordMessage,
    login: handleLogin,
    register: handleRegister,
    verifyEmail: handleVerifyEmail,
    resendVerification: handleResendVerification,
    forgotPassword: handleForgotPassword,
    resetPassword: handleResetPassword,
    logout: handleLogout,
    fetchProfile: handleFetchProfile,
    clearError: handleClearError,
    clearPendingVerification: handleClearPendingVerification,
    clearForgotPasswordMessage: handleClearForgotPasswordMessage,
  }
}
