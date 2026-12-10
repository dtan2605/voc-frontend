import { useRef, useState, type PropsWithChildren, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  FileText,
  Flame,
  GraduationCap,
  House,
  Layers3,
  LayoutDashboard,
  LogOut,
  Menu,
  Mic,
  MoonStar,
  PenLine,
  Sparkles,
  StickyNote,
  SunMedium,
  UserRound,
  X,
} from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { useTheme } from '../hooks/useTheme'

interface MainLayoutProps extends PropsWithChildren {
  eyebrow: string
  title: string
  description: string
  hero?: ReactNode
  actionSlot?: ReactNode
}

interface NavLeaf {
  to: string
  label: string
  description: string
  icon: typeof LayoutDashboard
  soon?: boolean
  adminOnly?: boolean
}

interface NavGroup {
  label: string
  description: string
  icon: typeof LayoutDashboard
  children: { to: string; label: string; icon: typeof LayoutDashboard }[]
  adminOnly?: boolean
}

type NavEntry = NavLeaf | NavGroup

function isNavGroup(entry: NavEntry): entry is NavGroup {
  return 'children' in entry
}

const navItems: NavEntry[] = [
  {
    to: '/home',
    label: 'Trang chủ',
    description: 'Tổng quan học tập',
    icon: House,
  },
  {
    to: '/vocabulary',
    label: 'Từ vựng',
    description: 'Sổ từ của bạn',
    icon: BookOpen,
  },
  {
    label: 'Band & Chủ đề',
    description: 'Xếp theo band, gom theo chủ đề',
    icon: GraduationCap,
    // Band/topic management is admin-only now that vocabulary is shared
    // reference data - a regular user has nothing to do on these two pages
    // (create/edit/delete are all gated server-side to Admin), so the entry
    // point is hidden rather than left to 403 after navigating in.
    adminOnly: true,
    children: [
      { to: '/bands', label: 'Band', icon: GraduationCap },
      { to: '/topics', label: 'Chủ đề', icon: Layers3 },
    ],
  },
  {
    to: '/learning',
    label: 'Ôn tập từ vựng',
    description: 'Ôn và làm bài kiểm tra',
    icon: LayoutDashboard,
  },
  {
    to: '/grammar',
    label: 'Ngữ pháp',
    description: 'Lý thuyết & luyện tập',
    icon: FileText,
  },
  {
    to: '/speaking',
    label: 'Nói',
    description: 'Luyện IELTS Speaking',
    icon: Mic,
  },
  {
    to: '/writing',
    label: 'Viết',
    description: 'Luyện IELTS Writing',
    icon: PenLine,
  },
  {
    to: '/notes',
    label: 'Ghi chú',
    description: 'Ghi chú cá nhân',
    icon: StickyNote,
  },
]

function ThemeSwitcher() {
  const { theme, toggleTheme } = useTheme()
  const themeLabel =
    theme === 'classic' ? 'Cổ điển' : theme === 'editorial' ? 'Biên tập' : 'Tối'

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="inline-flex items-center gap-2 rounded-2xl border border-[var(--voc-border)] bg-[var(--voc-panel)] px-3 py-2.5 text-sm font-semibold text-[var(--voc-text)] shadow-[0_10px_24px_var(--voc-shadow-soft)] transition-all hover:-translate-y-0.5"
    >
      {theme === 'dark' ? <MoonStar size={16} /> : <SunMedium size={16} />}
      <span>{themeLabel}</span>
    </button>
  )
}

function ProfileLink() {
  const location = useLocation()
  const isActive = location.pathname === '/profile' || location.pathname.startsWith('/profile/')

  return (
    <NavLink
      to="/profile"
      title="Hồ sơ"
      aria-label="Hồ sơ"
      className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border shadow-[0_10px_24px_var(--voc-shadow-soft)] transition-all hover:-translate-y-0.5"
      style={{
        borderColor: isActive ? 'var(--voc-accent)' : 'var(--voc-border)',
        background: isActive ? 'var(--voc-accent-soft)' : 'var(--voc-panel)',
        color: isActive ? 'var(--voc-accent)' : 'var(--voc-text)',
      }}
    >
      <UserRound size={18} />
    </NavLink>
  )
}

function NavGroupRow({
  item,
  index,
  onNavigate,
}: {
  item: NavGroup
  index: number
  onNavigate?: () => void
}) {
  const location = useLocation()
  const isChildActive = item.children.some(
    (child) => location.pathname === child.to || location.pathname.startsWith(`${child.to}/`)
  )
  // `null` means "no manual override yet" - the dropdown then just follows
  // `isChildActive`, so it reveals itself automatically on whichever render
  // navigation lands on one of its children, with no effect required to
  // keep it in sync.
  const [manualOpen, setManualOpen] = useState<boolean | null>(null)
  const open = manualOpen ?? isChildActive
  const closeTimerRef = useRef<number | null>(null)
  const Icon = item.icon

  const clearCloseTimer = () => {
    if (closeTimerRef.current != null) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }

  return (
    <div
      className="voc-soft-slide"
      style={{ animationDelay: `${index * 55}ms` }}
      onMouseEnter={() => {
        clearCloseTimer()
        setManualOpen(true)
      }}
      onMouseLeave={() => {
        clearCloseTimer()
        closeTimerRef.current = window.setTimeout(() => setManualOpen(null), 150)
      }}
    >
      <button
        type="button"
        onClick={() => setManualOpen(!open)}
        aria-expanded={open}
        className="voc-hover-rise group flex w-full items-center gap-3 rounded-[22px] border px-4 py-4 text-left transition-all duration-300"
        style={{
          borderColor: isChildActive ? 'rgba(255,255,255,0.12)' : 'var(--voc-border)',
          background: isChildActive ? 'linear-gradient(135deg, var(--voc-accent) 0%, var(--voc-accent-strong) 100%)' : 'var(--voc-panel-muted)',
          color: isChildActive ? '#ffffff' : 'var(--voc-text)',
          boxShadow: isChildActive ? '0 20px 36px rgba(159, 15, 39, 0.22)' : 'none',
        }}
      >
        <div
          className="rounded-2xl p-3 transition-all"
          style={{
            background: isChildActive ? 'rgba(255,255,255,0.14)' : 'var(--voc-surface-strong)',
            color: isChildActive ? '#ffffff' : 'var(--voc-accent)',
          }}
        >
          <Icon size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{item.label}</p>
          <p className={`mt-1 text-xs leading-5 ${isChildActive ? 'text-white/72' : 'text-[var(--voc-text-soft)]'}`}>
            {item.description}
          </p>
        </div>
        <ChevronDown
          size={16}
          className={`shrink-0 transition-transform duration-300 ${open ? 'rotate-180' : ''} ${isChildActive ? 'text-white/80' : 'text-[var(--voc-text-soft)]'}`}
        />
      </button>

      {open && (
        <div className="mt-1.5 space-y-1 pl-4">
          {item.children.map((child) => {
            const childActive = location.pathname === child.to || location.pathname.startsWith(`${child.to}/`)
            const ChildIcon = child.icon
            return (
              <NavLink
                key={child.to}
                to={child.to}
                onClick={onNavigate}
                className="flex items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-sm font-medium transition-all"
                style={{
                  borderColor: childActive ? 'var(--voc-accent)' : 'var(--voc-border)',
                  background: childActive ? 'var(--voc-accent-soft)' : 'var(--voc-panel)',
                  color: childActive ? 'var(--voc-accent)' : 'var(--voc-text-soft)',
                }}
              >
                <ChildIcon size={15} />
                {child.label}
              </NavLink>
            )
          })}
        </div>
      )}
    </div>
  )
}

function NavigationContent({ onNavigate }: { onNavigate?: () => void }) {
  const location = useLocation()
  const { isAdmin } = useAuth()
  const visibleNavItems = navItems.filter((item) => !item.adminOnly || isAdmin)

  return (
    <div className="space-y-2">
      {visibleNavItems.map((item, index) => {
        if (isNavGroup(item)) {
          return <NavGroupRow key={item.label} item={item} index={index} onNavigate={onNavigate} />
        }

        const isActive =
          !item.soon &&
          (location.pathname === item.to || location.pathname.startsWith(`${item.to}/`))
        const Icon = item.icon

        if (item.soon) {
          return (
            <div
              key={item.label}
              className="voc-soft-slide voc-hover-rise flex items-center gap-3 rounded-[22px] border border-[var(--voc-border)] bg-[var(--voc-panel-muted)] px-4 py-4 text-[var(--voc-text-soft)] opacity-85"
              style={{ animationDelay: `${index * 55}ms` }}
            >
              <div className="rounded-2xl bg-[var(--voc-surface-strong)] p-3 text-[var(--voc-accent)]">
                <Icon size={18} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-[var(--voc-text)]">{item.label}</p>
                  <span className="rounded-full bg-[var(--voc-accent-soft)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--voc-accent)]">
                    Sắp có
                  </span>
                </div>
                <p className="mt-1 text-xs leading-5">{item.description}</p>
              </div>
            </div>
          )
        }

        return (
          <NavLink
            key={item.label}
            to={item.to}
            onClick={onNavigate}
            className="voc-soft-slide voc-hover-rise group flex items-center gap-3 rounded-[22px] border px-4 py-4 transition-all duration-300"
            style={{
              animationDelay: `${index * 55}ms`,
              borderColor: isActive ? 'rgba(255,255,255,0.12)' : 'var(--voc-border)',
              background: isActive ? 'linear-gradient(135deg, var(--voc-accent) 0%, var(--voc-accent-strong) 100%)' : 'var(--voc-panel-muted)',
              color: isActive ? '#ffffff' : 'var(--voc-text)',
              boxShadow: isActive ? '0 20px 36px rgba(159, 15, 39, 0.22)' : 'none',
            }}
          >
            <div
              className="rounded-2xl p-3 transition-all"
              style={{
                background: isActive ? 'rgba(255,255,255,0.14)' : 'var(--voc-surface-strong)',
                color: isActive ? '#ffffff' : 'var(--voc-accent)',
              }}
            >
              <Icon size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{item.label}</p>
              <p className={`mt-1 text-xs leading-5 ${isActive ? 'text-white/72' : 'text-[var(--voc-text-soft)]'}`}>
                {item.description}
              </p>
            </div>
            <ChevronRight
              size={16}
              className={`transition-transform duration-300 group-hover:translate-x-1 ${isActive ? 'text-white/80' : 'text-[var(--voc-text-soft)]'}`}
            />
          </NavLink>
        )
      })}
    </div>
  )
}

export default function MainLayout({
  eyebrow,
  title,
  description,
  hero,
  actionSlot,
  children,
}: MainLayoutProps) {
  const navigate = useNavigate()
  const { logout } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)

  const handleLogout = async () => {
    await logout()
    navigate('/auth', { replace: true })
  }

  return (
    <div className="min-h-screen bg-[var(--voc-app-bg)] text-[var(--voc-text)] transition-colors duration-300">
      <div className="mx-auto flex min-h-screen max-w-[1600px]">
        <aside className="voc-page-enter hidden w-[320px] shrink-0 border-r border-[var(--voc-border)] bg-[var(--voc-sidebar-bg)] px-6 py-6 xl:flex xl:flex-col">
          <div className="voc-shimmer rounded-[30px] border border-white/10 bg-[linear-gradient(145deg,var(--voc-accent-strong)_0%,var(--voc-accent)_48%,var(--voc-accent-bright)_100%)] p-6 text-white shadow-[0_26px_50px_rgba(109,0,19,0.28)]">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/10 px-3 py-1.5 backdrop-blur-md">
              <Flame size={13} />
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/82">
                Không gian học IELTS
              </span>
            </div>
            <h1
              className="mt-5 text-5xl font-black tracking-[-0.08em]"
              style={{ fontFamily: "'Montserrat', sans-serif" }}
            >
              T&T
            </h1>
          </div>

          <div className="voc-pop-in mt-6 rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-5 shadow-[0_16px_40px_var(--voc-shadow-soft)]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--voc-accent)]">
              Không gian làm việc
            </p>
            <div className="mt-4">
              <NavigationContent />
            </div>
          </div>

          <div className="voc-pop-in mt-auto rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-5 shadow-[0_16px_40px_var(--voc-shadow-soft)]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--voc-accent)]">
              Giao diện
            </p>
            <div className="mt-4">
              <ThemeSwitcher />
            </div>
          </div>
        </aside>

        <div className="flex min-h-screen min-w-0 flex-1 flex-col">
          <header className="voc-pop-in sticky top-0 z-30 border-b border-[var(--voc-border)] bg-[var(--voc-topbar-bg)]/92 backdrop-blur-xl">
            <div className="flex items-center justify-between gap-4 px-5 py-4 sm:px-8">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileOpen(true)}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--voc-border)] bg-[var(--voc-panel)] text-[var(--voc-text)] shadow-[0_10px_24px_var(--voc-shadow-soft)] xl:hidden"
                >
                  <Menu size={18} />
                </button>
                <div className="rounded-2xl bg-[var(--voc-panel)] px-3 py-2 shadow-[0_10px_24px_var(--voc-shadow-soft)]">
                  <span
                    className="text-2xl font-black tracking-[-0.08em] text-[var(--voc-accent)]"
                    style={{ fontFamily: "'Montserrat', sans-serif" }}
                  >
                    T&T
                  </span>
                </div>
                <div className="hidden sm:block">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--voc-accent)]/70">
                    {eyebrow}
                  </p>
                  <p className="mt-1 text-sm text-[var(--voc-text-soft)]">{description}</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="hidden lg:block">{actionSlot}</div>
                <ThemeSwitcher />
                <ProfileLink />
                <button
                  type="button"
                  onClick={() => { void handleLogout() }}
                  className="inline-flex items-center gap-2 rounded-2xl border border-[var(--voc-border)] bg-[var(--voc-panel)] px-4 py-2.5 text-sm font-medium text-[var(--voc-text)] shadow-[0_10px_24px_var(--voc-shadow-soft)] transition-all hover:-translate-y-0.5"
                >
                  <LogOut size={16} />
                  <span className="hidden sm:inline">Đăng xuất</span>
                </button>
              </div>
            </div>
          </header>

          <main className="voc-page-enter flex-1 px-5 py-6 sm:px-8 sm:py-8">
            <div className="voc-pop-in mb-6 rounded-[34px] border border-[var(--voc-border)] bg-[var(--voc-hero-bg)] p-6 shadow-[0_20px_50px_var(--voc-shadow-soft)] sm:p-8">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                <div className="max-w-3xl">
                  <div className="inline-flex items-center gap-2 rounded-full border border-[var(--voc-border)] bg-[var(--voc-panel)] px-3 py-1.5 text-[var(--voc-accent)] shadow-[0_10px_24px_var(--voc-shadow-soft)]">
                    <Sparkles size={13} />
                    <span className="text-[10px] font-semibold uppercase tracking-[0.18em]">
                    Giao diện ứng dụng thống nhất
                    </span>
                  </div>
                  <h1
                    className="mt-5 text-[32px] font-black leading-tight tracking-[-0.05em] text-[var(--voc-text)] sm:text-[40px]"
                    style={{ fontFamily: "'Montserrat', sans-serif" }}
                  >
                    {title}
                  </h1>
                  <p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--voc-text-soft)]">
                    {description}
                  </p>
                </div>
                <div className="lg:hidden">{actionSlot}</div>
              </div>
              {hero && <div className="mt-6 voc-fade-up">{hero}</div>}
            </div>

            <div className="voc-fade-up">
              {children}
            </div>
          </main>
        </div>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 xl:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="voc-page-enter relative h-full max-w-[340px] overflow-y-auto border-r border-[var(--voc-border)] bg-[var(--voc-sidebar-bg)] p-5 shadow-[0_24px_50px_rgba(0,0,0,0.2)]">
            <div className="flex items-center justify-between">
              <div className="rounded-2xl bg-[var(--voc-panel)] px-3 py-2 shadow-[0_10px_24px_var(--voc-shadow-soft)]">
                <span
                  className="text-2xl font-black tracking-[-0.08em] text-[var(--voc-accent)]"
                  style={{ fontFamily: "'Montserrat', sans-serif" }}
                >
                  T&T
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--voc-border)] bg-[var(--voc-panel)] text-[var(--voc-text)]"
              >
                <X size={18} />
              </button>
            </div>

            <div className="voc-pop-in mt-6 rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-5 shadow-[0_16px_40px_var(--voc-shadow-soft)]">
              <div className="flex items-start gap-3">
                <div className="rounded-2xl bg-[var(--voc-surface-strong)] p-3 text-[var(--voc-accent)]">
                  <UserRound size={18} />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[var(--voc-text)]">Không gian T&T</p>
                  <p className="mt-1 text-xs leading-5 text-[var(--voc-text-soft)]">Chọn mục để bắt đầu</p>
                </div>
              </div>
              <div className="mt-5">
                <NavigationContent onNavigate={() => setMobileOpen(false)} />
              </div>
              <div className="mt-5 border-t border-[var(--voc-border)] pt-5">
                <ThemeSwitcher />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
