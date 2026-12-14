import { useNavigate } from 'react-router-dom'
import { ArrowRight, LogOut, ShieldCheck } from 'lucide-react'
import MainLayout from '../../layouts/MainLayout'
import { useAuth } from '../../hooks/useAuth'

export default function ProfilePage() {
  const navigate = useNavigate()
  const { user, isLoading, isAdmin, logout } = useAuth()

  const initials = user?.fullName
    ? user.fullName
        .split(' ')
        .filter(Boolean)
        .map((part) => part[0])
        .slice(-2)
        .join('')
        .toUpperCase()
    : user?.email?.[0]?.toUpperCase() ?? '?'

  const roleLabel = isAdmin ? 'Quản trị viên' : 'Người học'
  const joined = (() => {
    const value = user as unknown as { createdAt?: string; createdAtUtc?: string } | null
    const raw = value?.createdAtUtc ?? value?.createdAt
    if (!raw) return null
    const date = new Date(raw)
    return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString('vi-VN', { year: 'numeric', month: 'long', day: 'numeric' })
  })()

  return (
    <MainLayout
      eyebrow="Hồ sơ"
      title="Tài khoản"
      description="Thông tin đăng nhập và vai trò của bạn trong hệ thống."
    >
      <div className="mt-6 grid gap-4 lg:grid-cols-[320px_1fr]">
        <section className="panel self-start">
          <div className="panel__body flex flex-col items-center py-8 text-center">
            {isLoading || !user ? (
              <div className="h-20 w-20 animate-pulse rounded-full bg-[var(--voc-paper-2)]" />
            ) : (
              <>
                <span className="flex h-20 w-20 items-center justify-center rounded-full border border-[var(--voc-line-strong)] bg-[var(--voc-paper-2)] font-display text-[26px] font-semibold tracking-[-0.03em] text-[var(--voc-ink)]">
                  {initials}
                </span>
                <p className="mt-4 text-[15px] font-medium text-[var(--voc-ink)]">{user.fullName}</p>
                <p className="mt-0.5 break-all text-[12px] text-[var(--voc-ink-3)]">{user.email}</p>
                <span className="badge mt-3">{roleLabel}</span>
              </>
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel__head">
            <span className="panel__title">Thông tin</span>
          </div>
          {isLoading || !user ? (
            <div className="empty">
              <p className="empty__title">Đang tải hồ sơ…</p>
            </div>
          ) : (
            <dl className="divide-y divide-[var(--voc-line)]">
              {[
                ['Họ và tên', user.fullName],
                ['Email', user.email],
                ['Vai trò', roleLabel],
                ['Ngày tham gia', joined ?? '—'],
              ].map(([label, value]) => (
                <div key={label} className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-3.5">
                  <dt className="text-[12px] text-[var(--voc-ink-3)]">{label}</dt>
                  <dd className="text-[13px] font-medium text-[var(--voc-ink)]">{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      </div>

      <section className="page-section grid gap-4 lg:grid-cols-2">
        <div className="panel">
          <div className="panel__head">
            <span className="panel__title">Bảo mật</span>
            <ShieldCheck size={15} className="text-[var(--voc-ink-3)]" />
          </div>
          <div className="panel__body">
            <p className="text-[12.5px] leading-6 text-[var(--voc-ink-2)]">
              Mật khẩu được mã hoá và không hiển thị ở đây. Nếu quên, đăng xuất rồi dùng liên kết “Quên mật khẩu”
              ở trang đăng nhập để đặt lại qua email.
            </p>
            <button type="button" onClick={() => void logout()} className="btn btn--sm mt-4">
              <LogOut />
              Đăng xuất
            </button>
          </div>
        </div>

        {isAdmin && (
          <div className="panel">
            <div className="panel__head">
              <span className="panel__title">Quản trị nội dung</span>
            </div>
            <div className="panel__body space-y-2">
              <button
                type="button"
                onClick={() => navigate('/bands')}
                className="flex w-full items-center justify-between gap-3 border-b border-[var(--voc-line)] py-2.5 text-left text-[13px] text-[var(--voc-ink)] hover:text-[var(--voc-accent)]"
              >
                Quản lý band
                <ArrowRight size={14} />
              </button>
              <button
                type="button"
                onClick={() => navigate('/topics')}
                className="flex w-full items-center justify-between gap-3 py-2.5 text-left text-[13px] text-[var(--voc-ink)] hover:text-[var(--voc-accent)]"
              >
                Quản lý chủ đề
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        )}
      </section>
    </MainLayout>
  )
}
