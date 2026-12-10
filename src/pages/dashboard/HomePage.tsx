import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { FileText, UserRound } from 'lucide-react'
import AnalyticsDashboard from '../analytics/AnalyticsDashboard'
import MainLayout from '../../layouts/MainLayout'
import { useAuth } from '../../hooks/useAuth'

function LoadingState() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <div
          className="h-16 w-16 animate-spin rounded-full border-4"
          style={{ borderColor: 'rgba(197,30,58,0.18)', borderTopColor: '#C51E3A' }}
        />
        <p className="text-sm text-[var(--voc-text-soft)]">Đang tải...</p>
      </div>
    </div>
  )
}

export default function HomePage() {
  const navigate = useNavigate()
  const { user, fetchProfile, isAuthenticated, isLoading } = useAuth()

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/auth', { replace: true })
      return
    }

    if (!user) {
      void fetchProfile()
    }
  }, [fetchProfile, isAuthenticated, navigate, user])

  if (isLoading && !user) {
    return <LoadingState />
  }

  return (
    <MainLayout
      eyebrow="Trang chủ"
      title="Tổng quan học tập"
      description="Theo dõi tiến độ ôn tập và ngữ pháp của bạn."
      actionSlot={
        <div className="inline-flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/grammar')}
            className="inline-flex items-center gap-2 rounded-2xl border border-[var(--voc-border)] bg-[var(--voc-panel)] px-4 py-3 text-sm font-semibold text-[var(--voc-text)] shadow-[0_10px_24px_var(--voc-shadow-soft)] transition-all hover:-translate-y-0.5"
          >
            <FileText size={16} />
            Ngữ pháp
          </button>
          <button
            type="button"
            onClick={() => navigate('/profile')}
            className="inline-flex items-center gap-2 rounded-2xl bg-[linear-gradient(135deg,var(--voc-accent)_0%,var(--voc-accent-strong)_100%)] px-4 py-3 text-sm font-bold text-white shadow-[0_14px_28px_var(--voc-shadow-soft)]"
          >
            <UserRound size={16} />
            Hồ sơ
          </button>
        </div>
      }
    >
      <AnalyticsDashboard />
    </MainLayout>
  )
}
