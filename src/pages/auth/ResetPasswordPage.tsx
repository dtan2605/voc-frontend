import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CheckCircle2, Eye, EyeOff, Loader2, Lock, XCircle } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const token = searchParams.get('token')
  const { resetPassword, isAuthenticated, isLoading, error, clearError } = useAuth()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [done, setDone] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Same reasoning as AuthPage/VerifyEmailPage: reached from an emailed
  // link, so it keeps the fixed light brand look regardless of the in-app
  // dark theme choice.
  useEffect(() => {
    const root = document.documentElement
    const previousTheme = root.dataset.vocTheme
    delete root.dataset.vocTheme
    return () => {
      if (previousTheme) {
        root.dataset.vocTheme = previousTheme
      }
    }
  }, [])

  useEffect(() => {
    if (done && isAuthenticated) {
      const timer = window.setTimeout(() => navigate('/home', { replace: true }), 1500)
      return () => window.clearTimeout(timer)
    }
  }, [done, isAuthenticated, navigate])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    clearError()
    setFormError(null)

    if (password.length < 6) {
      setFormError('Mật khẩu phải có ít nhất 6 ký tự.')
      return
    }
    if (password !== confirmPassword) {
      setFormError('Mật khẩu xác nhận không khớp.')
      return
    }
    if (!token) {
      setFormError('Liên kết không hợp lệ.')
      return
    }

    void (async () => {
      const result = await resetPassword(token, password)
      if (result.meta.requestStatus === 'fulfilled') {
        setDone(true)
      }
    })()
  }

  const errorMessage = formError || (typeof error === 'string' ? error : null)

  return (
    <div
      className="flex min-h-screen items-center justify-center bg-[linear-gradient(180deg,#fff_0%,#fff9fa_100%)] px-5 text-voc-dark"
      style={{ fontFamily: "'Inter', sans-serif" }}
    >
      <div className="w-full max-w-[440px] rounded-[32px] border border-[#f2d7dc] bg-white/95 p-8 shadow-[0_20px_70px_rgba(197,30,58,0.12)]">
        {!token ? (
          <div className="text-center">
            <XCircle size={40} className="mx-auto text-voc-red" />
            <h1 className="mt-5 text-xl font-black text-voc-dark" style={{ fontFamily: "'Montserrat', sans-serif" }}>
              Liên kết không hợp lệ
            </h1>
            <p className="mt-2 text-sm leading-6 text-voc-gray">Liên kết đặt lại mật khẩu bị thiếu hoặc không đúng định dạng.</p>
            <button
              type="button"
              onClick={() => navigate('/auth', { replace: true })}
              className="mt-6 inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-bold tracking-[0.1em] text-white"
              style={{ background: 'linear-gradient(135deg, #C51E3A 0%, #8B0000 100%)' }}
            >
              Quay lại đăng nhập
            </button>
          </div>
        ) : done ? (
          <div className="text-center">
            <CheckCircle2 size={40} className="mx-auto text-voc-red" />
            <h1 className="mt-5 text-xl font-black text-voc-dark" style={{ fontFamily: "'Montserrat', sans-serif" }}>
              Đặt lại mật khẩu thành công!
            </h1>
            <p className="mt-2 text-sm leading-6 text-voc-gray">Đang chuyển đến trang chủ...</p>
          </div>
        ) : (
          <>
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-voc-red/70">Đặt lại mật khẩu</p>
            <h1 className="mt-2 text-[26px] font-black leading-tight text-voc-dark" style={{ fontFamily: "'Montserrat', sans-serif" }}>
              Tạo mật khẩu mới
            </h1>

            <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
              <div className="group flex items-center rounded-2xl border border-[#E7E5E4] bg-white transition-all duration-300 focus-within:border-voc-red">
                <div className="pl-4 text-voc-gray transition-colors duration-300 group-focus-within:text-voc-red">
                  <Lock size={16} />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Mật khẩu mới"
                  autoComplete="new-password"
                  className="min-w-0 flex-1 bg-transparent px-3 py-4 text-sm text-voc-dark placeholder:text-voc-gray/45 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="px-4 text-voc-gray transition-colors hover:text-voc-red"
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>

              <div className="group flex items-center rounded-2xl border border-[#E7E5E4] bg-white transition-all duration-300 focus-within:border-voc-red">
                <div className="pl-4 text-voc-gray transition-colors duration-300 group-focus-within:text-voc-red">
                  <Lock size={16} />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Xác nhận mật khẩu mới"
                  autoComplete="new-password"
                  className="min-w-0 flex-1 bg-transparent px-3 py-4 text-sm text-voc-dark placeholder:text-voc-gray/45 outline-none"
                />
              </div>

              {errorMessage && <p className="text-sm text-voc-red">{errorMessage}</p>}

              <button
                type="submit"
                disabled={isLoading}
                className="flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-4 text-sm font-bold tracking-[0.18em] text-white transition-all duration-300 disabled:cursor-not-allowed"
                style={{
                  fontFamily: "'Montserrat', sans-serif",
                  background: isLoading ? '#9CA3AF' : 'linear-gradient(135deg, #C51E3A 0%, #8B0000 100%)',
                }}
              >
                {isLoading ? <Loader2 size={18} className="animate-spin" /> : <span>ĐẶT LẠI MẬT KHẨU</span>}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  )
}
