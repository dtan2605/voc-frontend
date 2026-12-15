import { useState, type PropsWithChildren, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  BookOpen,
  FileText,
  GraduationCap,
  House,
  Layers3,
  LogOut,
  Menu,
  Mic,
  MoonStar,
  PenLine,
  StickyNote,
  SunMedium,
  TrendingUp,
  UserRound,
  X,
} from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useTheme } from '../hooks/useTheme'

interface MainLayoutProps extends PropsWithChildren {
  eyebrow: string
  title: string
  description: string
  documentTitle?: string
  actionSlot?: ReactNode
}

interface NavItem {
  to: string
  label: string
  icon: typeof House
  adminOnly?: boolean
}

const studyNav: NavItem[] = [
  { to: '/home', label: 'Hôm nay', icon: House },
  { to: '/learning', label: 'Ôn tập từ vựng', icon: Layers3 },
  { to: '/vocabulary', label: 'Sổ từ', icon: BookOpen },
  { to: '/grammar', label: 'Ngữ pháp', icon: FileText },
  { to: '/speaking', label: 'Nói', icon: Mic },
  { to: '/writing', label: 'Viết', icon: PenLine },
  { to: '/analytics', label: 'Tiến độ', icon: TrendingUp },
]

const personalNav: NavItem[] = [
  { to: '/notes', label: 'Ghi chú', icon: StickyNote },
  { to: '/profile', label: 'Hồ sơ', icon: UserRound },
]

const adminNav: NavItem[] = [
  { to: '/bands', label: 'Band', icon: GraduationCap, adminOnly: true },
  { to: '/topics', label: 'Chủ đề', icon: Layers3, adminOnly: true },
]

function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, toggleTheme } = useTheme()
  const isDark = theme === 'dark'

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={compact ? 'btn btn--ghost btn--icon btn--sm' : 'btn btn--ghost btn--sm'}
      title={isDark ? 'Chuyển sang nền sáng' : 'Chuyển sang nền tối'}
      aria-label={isDark ? 'Chuyển sang nền sáng' : 'Chuyển sang nền tối'}
    >
      {isDark ? <SunMedium /> : <MoonStar />}
      {!compact && <span>{isDark ? 'Nền sáng' : 'Nền tối'}</span>}
    </button>
  )
}

function NavSection({
  label,
  items,
  onNavigate,
}: {
  label: string
  items: NavItem[]
  onNavigate?: () => void
}) {
  const location = useLocation()

  return (
    <nav className="side-nav" aria-label={label}>
      <p className="side-nav__label">{label}</p>
      {items.map((item) => {
        const active =
          location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)
        const Icon = item.icon

        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={`side-link${active ? ' is-active' : ''}`}
          >
            <Icon />
            <span>{item.label}</span>
          </NavLink>
        )
      })}
    </nav>
  )
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { isAdmin, user } = useAuth()
  const initials = user?.fullName
    ? user.fullName
        .split(' ')
        .filter(Boolean)
        .map((part) => part[0])
        .slice(-2)
        .join('')
        .toUpperCase()
    : user?.email?.[0]?.toUpperCase() ?? '?'

  return (
    <>
      <NavLink to="/home" className="brand" onClick={onNavigate}>
        <span className="brand__mark">T&T</span>
        <span>
          <span className="brand__name">VOC</span>
          <span className="brand__sub">IELTS study desk</span>
        </span>
      </NavLink>

      <NavSection label="Học" items={studyNav} onNavigate={onNavigate} />
      <NavSection label="Của bạn" items={personalNav} onNavigate={onNavigate} />
      {isAdmin && <NavSection label="Quản trị" items={adminNav} onNavigate={onNavigate} />}

      <div className="side-foot">
        <div className="side-foot__row">
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold"
            style={{ borderColor: 'var(--voc-line-strong)', color: 'var(--voc-ink-2)' }}
          >
            {initials}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[12px] font-medium text-[var(--voc-ink)]">
              {user?.fullName || 'Tài khoản'}
            </span>
            <span className="block truncate font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--voc-ink-3)]">
              {user?.email || ''}
            </span>
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <ThemeToggle />
          <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-[var(--voc-ink-3)]">
            T&amp;T · 2026
          </span>
        </div>
      </div>
    </>
  )
}

export default function MainLayout({
  eyebrow,
  title,
  description,
  documentTitle,
  actionSlot,
  children,
}: MainLayoutProps) {
  const navigate = useNavigate()
  const { logout } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)

  useDocumentTitle(documentTitle ?? title)

  const handleLogout = async () => {
    await logout()
    navigate('/auth', { replace: true })
  }

  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <SidebarContent />
      </aside>

      <div className="app-main">
        <header className="app-topbar">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="btn btn--ghost btn--icon btn--sm min-[1120px]:hidden"
            aria-label="Mở menu"
          >
            <Menu />
          </button>

          <div className="app-topbar__context">
            <span className="app-topbar__eyebrow">{eyebrow}</span>
            <span className="app-topbar__title">{title}</span>
          </div>

          <div className="app-topbar__actions">
            <div className="min-[1120px]:hidden">
              <ThemeToggle compact />
            </div>
            <button
              type="button"
              onClick={() => {
                void handleLogout()
              }}
              className="btn btn--ghost btn--icon btn--sm"
              title="Đăng xuất"
              aria-label="Đăng xuất"
            >
              <LogOut />
            </button>
          </div>
        </header>

        <main className="app-content">
          <div className="app-content__inner voc-rise">
            <header className="page-head">
              <div className="page-head__main">
                <p className="page-head__kicker">{eyebrow}</p>
                <h1 className="page-head__title">{title}</h1>
                {description && <p className="page-head__desc">{description}</p>}
              </div>
              {actionSlot && <div className="page-head__actions">{actionSlot}</div>}
            </header>

            {children}
          </div>
        </main>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 min-[1120px]:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/40"
            aria-label="Đóng menu"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative flex h-full w-[288px] flex-col overflow-y-auto border-r border-[var(--voc-line)] bg-[var(--voc-paper)] p-4">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="btn btn--ghost btn--icon btn--sm mb-2 self-end"
              aria-label="Đóng menu"
            >
              <X />
            </button>
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
          </div>
        </div>
      )}
    </div>
  )
}
