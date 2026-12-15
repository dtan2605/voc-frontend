import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Loader2, XCircle } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { verifyEmail, isAuthenticated, error } = useAuth()
  const [status, setStatus] = useState<'verifying' | 'done' | 'failed'>(() =>
    searchParams.get('token') ? 'verifying' : 'failed'
  )
  const attempted = useRef(false)

  useDocumentTitle('Xác minh email')

  // Same reasoning as AuthPage: this page is reached from an emailed link
  // before/around login, so it keeps the fixed light brand look regardless
  // of the in-app dark theme choice, restored once the user leaves it.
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
    const token = searchParams.get('token')
    if (!token || attempted.current) {
      return
    }

    attempted.current = true
    void (async () => {
      const result = await verifyEmail(token)
      setStatus(result.meta.requestStatus === 'fulfilled' ? 'done' : 'failed')
    })()
  }, [searchParams, verifyEmail])

  useEffect(() => {
    if (status === 'done' && isAuthenticated) {
      const timer = window.setTimeout(() => navigate('/home', { replace: true }), 1500)
      return () => window.clearTimeout(timer)
    }
  }, [status, isAuthenticated, navigate])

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
          <p className="mono-label">Xác minh email</p>
          <h2 className="mt-3 max-w-[16ch] text-[clamp(2.1rem,3.6vw,3.1rem)] leading-[1.02] tracking-[-0.05em]">
            Xác nhận một lần, dùng mãi về sau.
          </h2>
          <p className="mt-5 max-w-[42ch] text-[13.5px] leading-7 text-[var(--voc-ink-2)]">
            Xác minh email giúp khôi phục mật khẩu và nhận nhắc ôn tập đúng địa chỉ của bạn.
          </p>
        </div>

        <p className="mono-label">VOC · Học đều mỗi ngày</p>
      </aside>

      <main className="auth-main">
        <div className="auth-card">
          {status === 'verifying' && (
            <>
              <Loader2 size={26} className="animate-spin text-[var(--voc-accent)]" />
              <h1 className="auth-title mt-4">Đang xác minh email…</h1>
              <p className="mt-3 text-[13.5px] leading-6 text-[var(--voc-ink-2)]">
                Chỉ mất vài giây. Đừng đóng tab này.
              </p>
            </>
          )}

          {status === 'done' && (
            <>
              <CheckCircle2 size={26} className="text-[var(--voc-good)]" />
              <h1 className="auth-title mt-4">Email đã xác minh</h1>
              <p className="mt-3 text-[13.5px] leading-6 text-[var(--voc-ink-2)]">
                Cảm ơn bạn. Đang chuyển về trang chủ…
              </p>
              <button type="button" onClick={() => navigate('/home', { replace: true })} className="btn mt-6">
                Vào trang chủ ngay
                <ArrowRight />
              </button>
            </>
          )}

          {status === 'failed' && (
            <>
              <XCircle size={26} className="text-[var(--voc-bad)]" />
              <h1 className="auth-title mt-4">Không thể xác minh</h1>
              <p className="mt-3 text-[13.5px] leading-6 text-[var(--voc-ink-2)]">
                {error || 'Liên kết không hợp lệ hoặc đã hết hạn. Đăng nhập để gửi lại email xác minh.'}
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                <button type="button" onClick={() => navigate('/auth', { replace: true })} className="btn btn--primary">
                  Về trang đăng nhập
                  <ArrowRight />
                </button>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
