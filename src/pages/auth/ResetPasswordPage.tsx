import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Eye, EyeOff, Loader2, Lock, XCircle } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'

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

  useDocumentTitle('Đặt lại mật khẩu')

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
    <div className="auth-shell">
      <aside className="auth-aside">
        <div className="flex items-center gap-3">
          <span className="brand__mark">T&amp;T</span>
          <div>
            <p className="font-display text-[16px] font-semibold tracking-[-0.02em]">VOC</p>
            <p className="mono-label mt-0.5">IELTS study desk</p>
          </div>
        </div>

        <div>
          <p className="mono-label">Đặt lại mật khẩu</p>
          <h2 className="mt-3 max-w-[16ch] text-[clamp(2.1rem,3.6vw,3.1rem)] leading-[1.02] tracking-[-0.05em]">
            Một mật khẩu mới, không mất dữ liệu học.
          </h2>
          <p className="mt-5 max-w-[42ch] text-[13.5px] leading-7 text-[var(--voc-ink-2)]">
            Từ vựng, ghi chú và lịch sử luyện tập vẫn giữ nguyên. Chỉ thông tin đăng nhập thay đổi.
          </p>
        </div>

        <p className="mono-label">VOC · Học đều mỗi ngày</p>
      </aside>

      <main className="auth-main">
        <div className="auth-card">
          <button
            type="button"
            onClick={() => navigate('/auth', { replace: true })}
            className="mb-8 inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--voc-ink-3)] hover:text-[var(--voc-ink)]"
          >
            ← Về trang đăng nhập
          </button>

          {!token ? (
            <>
              <XCircle size={26} className="text-[var(--voc-bad)]" />
              <h1 className="auth-title mt-4">Liên kết không hợp lệ</h1>
              <p className="mt-3 text-[13.5px] leading-6 text-[var(--voc-ink-2)]">
                Liên kết đặt lại mật khẩu bị thiếu hoặc sai định dạng. Hãy yêu cầu một email mới từ trang đăng nhập.
              </p>
              <button type="button" onClick={() => navigate('/auth', { replace: true })} className="btn btn--primary mt-6">
                Về trang đăng nhập
                <ArrowRight />
              </button>
            </>
          ) : done ? (
            <>
              <CheckCircle2 size={26} className="text-[var(--voc-good)]" />
              <h1 className="auth-title mt-4">Đã đổi mật khẩu</h1>
              <p className="mt-3 text-[13.5px] leading-6 text-[var(--voc-ink-2)]">
                Mật khẩu mới đã có hiệu lực. Đang chuyển bạn về trang chủ…
              </p>
              <button type="button" onClick={() => navigate('/home', { replace: true })} className="btn mt-6">
                Vào trang chủ ngay
              </button>
            </>
          ) : (
            <>
              <p className="mono-label">Đặt lại mật khẩu</p>
              <h1 className="auth-title mt-2">Tạo mật khẩu mới</h1>
              <p className="mt-3 text-[13.5px] leading-6 text-[var(--voc-ink-2)]">
                Ít nhất 6 ký tự. Dùng mật khẩu bạn chưa từng dùng ở nơi khác.
              </p>

              <form onSubmit={submit} className="mt-7 space-y-4" noValidate>
                <label className="field">
                  <span className="field__label">Mật khẩu mới</span>
                  <span className="relative block">
                    <Lock size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--voc-ink-3)]" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="••••••••"
                      autoComplete="new-password"
                      className="input pl-9 pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                      className="absolute right-1 top-1/2 -translate-y-1/2 p-2 text-[var(--voc-ink-3)] hover:text-[var(--voc-ink)]"
                      aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    >
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </span>
                </label>

                <label className="field">
                  <span className="field__label">Xác nhận mật khẩu</span>
                  <span className="relative block">
                    <Lock size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--voc-ink-3)]" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      placeholder="••••••••"
                      autoComplete="new-password"
                      className="input pl-9"
                    />
                  </span>
                </label>

                {errorMessage && (
                  <p className="border-l-2 border-[var(--voc-bad)] pl-2.5 text-[12.5px] leading-5 text-[var(--voc-bad)]">
                    {errorMessage}
                  </p>
                )}

                <button type="submit" disabled={isLoading} className="btn btn--primary w-full">
                  {isLoading ? <Loader2 className="animate-spin" /> : <Lock />}
                  {isLoading ? 'Đang cập nhật…' : 'Đặt lại mật khẩu'}
                </button>
              </form>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
