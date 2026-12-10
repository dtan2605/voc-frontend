import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CheckCircle2, Loader2, XCircle } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { verifyEmail, isAuthenticated, error } = useAuth()
  const [status, setStatus] = useState<'verifying' | 'done' | 'failed'>(() =>
    searchParams.get('token') ? 'verifying' : 'failed'
  )
  const attempted = useRef(false)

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
    <div
      className="flex min-h-screen items-center justify-center bg-[linear-gradient(180deg,#fff_0%,#fff9fa_100%)] px-5 text-voc-dark"
      style={{ fontFamily: "'Inter', sans-serif" }}
    >
      <div className="w-full max-w-[440px] rounded-[32px] border border-[#f2d7dc] bg-white/95 p-8 text-center shadow-[0_20px_70px_rgba(197,30,58,0.12)]">
        {status === 'verifying' && (
          <>
            <Loader2 size={40} className="mx-auto animate-spin text-voc-red" />
            <h1 className="mt-5 text-xl font-black text-voc-dark" style={{ fontFamily: "'Montserrat', sans-serif" }}>
              Đang xác minh email...
            </h1>
          </>
        )}

        {status === 'done' && (
          <>
            <CheckCircle2 size={40} className="mx-auto text-voc-red" />
            <h1 className="mt-5 text-xl font-black text-voc-dark" style={{ fontFamily: "'Montserrat', sans-serif" }}>
              Xác minh thành công!
            </h1>
            <p className="mt-2 text-sm leading-6 text-voc-gray">Đang chuyển đến trang chủ...</p>
          </>
        )}

        {status === 'failed' && (
          <>
            <XCircle size={40} className="mx-auto text-voc-red" />
            <h1 className="mt-5 text-xl font-black text-voc-dark" style={{ fontFamily: "'Montserrat', sans-serif" }}>
              Không thể xác minh
            </h1>
            <p className="mt-2 text-sm leading-6 text-voc-gray">
              {error || 'Liên kết không hợp lệ hoặc đã hết hạn. Vui lòng thử đăng nhập để gửi lại email xác minh.'}
            </p>
            <button
              type="button"
              onClick={() => navigate('/auth', { replace: true })}
              className="mt-6 inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-bold tracking-[0.1em] text-white"
              style={{ background: 'linear-gradient(135deg, #C51E3A 0%, #8B0000 100%)' }}
            >
              Quay lại đăng nhập
            </button>
          </>
        )}
      </div>
    </div>
  )
}
