import { useEffect, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AlertCircle, ArrowRight, CheckCircle2, Eye, EyeOff, Loader2, Lock, Mail, User } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'

const loginSchema = z.object({
  email: z.string().email('Email không hợp lệ'),
  password: z.string().min(6, 'Mật khẩu phải có ít nhất 6 ký tự'),
})

const registerSchema = z
  .object({
    fullName: z.string().min(2, 'Tên phải có ít nhất 2 ký tự'),
    email: z.string().email('Email không hợp lệ'),
    password: z.string().min(6, 'Mật khẩu phải có ít nhất 6 ký tự'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Mật khẩu không khớp',
    path: ['confirmPassword'],
  })

type LoginFormData = z.infer<typeof loginSchema>
type RegisterFormData = z.infer<typeof registerSchema>

interface InputFieldProps {
  id: string
  type: string
  placeholder: string
  hasError: boolean
  inputProps: InputHTMLAttributes<HTMLInputElement>
  leftIcon: ReactNode
  rightSlot?: ReactNode
}

function InputField({ id, type, placeholder, hasError, inputProps, leftIcon, rightSlot }: InputFieldProps) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--voc-ink-3)]">
        {leftIcon}
      </span>
      <input
        {...inputProps}
        id={id}
        type={type}
        placeholder={placeholder}
        className="input pl-9 pr-10"
        style={hasError ? { borderColor: 'var(--voc-bad)' } : undefined}
      />
      {rightSlot && <span className="absolute right-1 top-1/2 -translate-y-1/2">{rightSlot}</span>}
    </div>
  )
}

function BrandAside() {
  return (
    <aside className="auth-aside">
      <div>
        <div className="flex items-center gap-3">
          <span className="brand__mark">T&amp;T</span>
          <div>
            <p className="font-display text-[16px] font-semibold tracking-[-0.02em]">VOC</p>
            <p className="mono-label mt-0.5">IELTS study desk</p>
          </div>
        </div>

        <h2 className="mt-16 max-w-[15ch] text-[clamp(2.4rem,4.6vw,4rem)] leading-[0.98] tracking-[-0.055em]">
          Học đều.
          <br />
          Nhớ lâu.
        </h2>

        <p className="mt-6 max-w-[44ch] text-[14px] leading-7 text-[var(--voc-ink-2)]">
          Một chỗ cho từ vựng, ngữ pháp, nói và viết. Không có bảng điểm giả, không có số liệu
          trang trí — chỉ có việc bạn đã làm và việc nên làm tiếp.
        </p>
      </div>

      <div>
        <div className="space-y-3 border-t border-[var(--voc-line-strong)] pt-6">
          {[
            ['01', 'Ôn tập từ vựng theo mức thành thạo'],
            ['02', 'Ngữ pháp có giải thích sau mỗi câu'],
            ['03', 'Nói và viết với phản hồi từ AI'],
            ['04', 'Ghi chú và tiến độ lưu theo tài khoản'],
          ].map(([index, label]) => (
            <div key={index} className="flex items-baseline gap-4">
              <span className="font-mono text-[10px] text-[var(--voc-ink-3)]">{index}</span>
              <span className="text-[13px] text-[var(--voc-ink-2)]">{label}</span>
            </div>
          ))}
        </div>
        <p className="mt-8 font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--voc-ink-3)]">
          T&amp;T Academy · 2026
        </p>
      </div>
    </aside>
  )
}

export default function AuthPage() {
  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  useDocumentTitle(activeTab === 'login' ? 'Đăng nhập' : 'Tạo tài khoản')
  const {
    login,
    register,
    isLoading,
    error,
    isAuthenticated,
    clearError,
    pendingVerificationEmail,
    registrationMessage,
    resendVerification,
    clearPendingVerification,
    forgotPassword,
    forgotPasswordMessage,
    clearForgotPasswordMessage,
  } = useAuth()
  const [resendSent, setResendSent] = useState(false)
  const [showForgotPassword, setShowForgotPassword] = useState(false)
  const [forgotPasswordEmail, setForgotPasswordEmail] = useState('')

  const {
    register: loginRegister,
    handleSubmit: handleLoginSubmit,
    formState: { errors: loginErrors },
  } = useForm<LoginFormData>({ resolver: zodResolver(loginSchema) })

  const {
    register: registerFormRegister,
    handleSubmit: handleRegisterSubmit,
    formState: { errors: registerErrors },
  } = useForm<RegisterFormData>({ resolver: zodResolver(registerSchema) })

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/home', { replace: true })
    }
  }, [isAuthenticated, navigate])

  const handleTabChange = (tab: 'login' | 'register') => {
    clearError()
    setActiveTab(tab)
    setShowPassword(false)
    setShowConfirmPassword(false)
  }

  const submitLogin = (data: LoginFormData) => {
    void login(data)
  }

  const submitRegister = (data: RegisterFormData) => {
    void register({
      email: data.email,
      fullName: data.fullName,
      password: data.password,
    })
  }

  const handleResend = () => {
    if (!pendingVerificationEmail) return
    setResendSent(false)
    void resendVerification(pendingVerificationEmail)
    setResendSent(true)
  }

  const handleBackToLogin = () => {
    clearPendingVerification()
    clearError()
    setResendSent(false)
    setActiveTab('login')
  }

  const handleShowForgotPassword = () => {
    clearError()
    setForgotPasswordEmail('')
    setShowForgotPassword(true)
  }

  const handleForgotPasswordSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!forgotPasswordEmail.trim()) return
    void forgotPassword(forgotPasswordEmail.trim())
  }

  const handleBackFromForgotPassword = () => {
    clearForgotPasswordMessage()
    clearError()
    setShowForgotPassword(false)
  }

  const errorMessage = typeof error === 'string' ? error : null

  const submitButton = (label: string) => (
    <button type="submit" disabled={isLoading} className="btn btn--primary btn--block w-full">
      {isLoading ? <Loader2 className="animate-spin" /> : <>{label}<ArrowRight /></>}
    </button>
  )

  return (
    <div className="auth-shell">
      <BrandAside />

      <main className="auth-main">
        <div className="auth-card voc-rise">
          <div className="mb-10 flex items-center gap-3 lg:hidden">
            <span className="brand__mark">T&amp;T</span>
            <div>
              <p className="font-display text-[15px] font-semibold">VOC</p>
              <p className="mono-label mt-0.5">IELTS study desk</p>
            </div>
          </div>

          {pendingVerificationEmail ? (
            <div>
              <p className="mono-label">Xác minh email</p>
              <h1 className="auth-title mt-3">Kiểm tra hộp thư của bạn</h1>
              <p className="mt-4 text-[13.5px] leading-6 text-[var(--voc-ink-2)]">
                {registrationMessage || 'Chúng tôi đã gửi một liên kết xác minh đến:'}
              </p>
              <p className="mt-3 border border-[var(--voc-line-strong)] bg-[var(--voc-paper-2)] px-3 py-2 font-mono text-[12px] text-[var(--voc-ink)]">
                {pendingVerificationEmail}
              </p>
              <p className="mt-4 text-[13px] leading-6 text-[var(--voc-ink-2)]">
                Bấm vào liên kết trong email để xác minh tài khoản. Không thấy email? Kiểm tra thư mục spam hoặc gửi lại bên dưới.
              </p>

              {resendSent && !error && (
                <p className="mt-4 flex items-center gap-2 text-[13px] text-[var(--voc-good)]">
                  <CheckCircle2 size={15} /> Đã gửi lại email xác minh.
                </p>
              )}
              {errorMessage && <p className="mt-4 text-[13px] text-[var(--voc-bad)]">{errorMessage}</p>}

              <div className="mt-6 flex flex-wrap gap-2">
                <button type="button" onClick={handleResend} disabled={isLoading} className="btn btn--primary">
                  {isLoading && <Loader2 className="animate-spin" />}
                  Gửi lại email
                </button>
                <button type="button" onClick={handleBackToLogin} className="btn">
                  Quay lại đăng nhập
                </button>
              </div>
            </div>
          ) : showForgotPassword ? (
            <div>
              <p className="mono-label">Quên mật khẩu</p>
              <h1 className="auth-title mt-3">Đặt lại mật khẩu</h1>

              {forgotPasswordMessage ? (
                <>
                  <p className="mt-4 text-[13.5px] leading-6 text-[var(--voc-ink-2)]">{forgotPasswordMessage}</p>
                  <p className="mt-2 text-[13px] leading-6 text-[var(--voc-ink-2)]">
                    Kiểm tra hộp thư (kể cả spam) và bấm vào liên kết để đặt mật khẩu mới.
                  </p>
                  <button type="button" onClick={handleBackFromForgotPassword} className="btn mt-6">
                    Quay lại đăng nhập
                  </button>
                </>
              ) : (
                <form onSubmit={handleForgotPasswordSubmit} className="mt-6 space-y-4" noValidate>
                  <p className="text-[13.5px] leading-6 text-[var(--voc-ink-2)]">
                    Nhập email tài khoản, chúng tôi sẽ gửi liên kết đặt lại mật khẩu.
                  </p>
                  <div className="field">
                    <label htmlFor="forgot-email" className="field__label">Email</label>
                    <div className="relative">
                      <Mail size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--voc-ink-3)]" />
                      <input
                        id="forgot-email"
                        type="email"
                        value={forgotPasswordEmail}
                        onChange={(event) => setForgotPasswordEmail(event.target.value)}
                        placeholder="email@example.com"
                        autoComplete="email"
                        required
                        className="input pl-9"
                      />
                    </div>
                  </div>

                  {errorMessage && <p className="text-[13px] text-[var(--voc-bad)]">{errorMessage}</p>}

                  <div className="flex flex-wrap gap-2">
                    <button type="submit" disabled={isLoading || !forgotPasswordEmail.trim()} className="btn btn--primary">
                      {isLoading ? <Loader2 className="animate-spin" /> : 'Gửi liên kết'}
                    </button>
                    <button type="button" onClick={handleBackFromForgotPassword} className="btn">
                      Quay lại
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            <>
              <p className="mono-label">{activeTab === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</p>
              <h1 className="auth-title mt-3">
                {activeTab === 'login' ? 'Tiếp tục phiên học.' : 'Bắt đầu từ hôm nay.'}
              </h1>
              <p className="mt-3 text-[13.5px] leading-6 text-[var(--voc-ink-2)]">
                {activeTab === 'login'
                  ? 'Đăng nhập để mở lại sổ từ, tiến độ và các phiên đang dở.'
                  : 'Tạo tài khoản để lưu tiến độ và đồng bộ trên mọi thiết bị.'}
              </p>

              <div className="auth-switch mt-7">
                {(['login', 'register'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => handleTabChange(tab)}
                    className={activeTab === tab ? 'is-active' : ''}
                  >
                    {tab === 'login' ? 'Đăng nhập' : 'Đăng ký'}
                  </button>
                ))}
              </div>

              {errorMessage && (
                <div className="mb-5 flex items-start gap-2.5 border border-[var(--voc-bad)] bg-[var(--voc-bad-soft)] px-3.5 py-3">
                  <AlertCircle size={16} className="mt-0.5 shrink-0 text-[var(--voc-bad)]" />
                  <p className="text-[13px] leading-5 text-[var(--voc-bad)]">{errorMessage}</p>
                </div>
              )}

              {activeTab === 'login' ? (
                <form onSubmit={handleLoginSubmit(submitLogin)} className="space-y-4" noValidate>
                  <div className="field">
                    <label htmlFor="login-email" className="field__label">Email</label>
                    <InputField
                      id="login-email"
                      type="email"
                      placeholder="email@example.com"
                      hasError={!!loginErrors.email}
                      leftIcon={<Mail size={15} />}
                      inputProps={{ ...loginRegister('email'), autoComplete: 'email' }}
                    />
                    {loginErrors.email && <p className="mt-1.5 text-[12px] text-[var(--voc-bad)]">{loginErrors.email.message}</p>}
                  </div>

                  <div className="field">
                    <div className="flex items-baseline justify-between">
                      <label htmlFor="login-password" className="field__label">Mật khẩu</label>
                      <button
                        type="button"
                        onClick={handleShowForgotPassword}
                        className="mb-1.5 text-[12px] text-[var(--voc-ink-2)] underline decoration-[var(--voc-line-strong)] underline-offset-4 hover:text-[var(--voc-ink)]"
                      >
                        Quên mật khẩu?
                      </button>
                    </div>
                    <InputField
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Nhập mật khẩu"
                      hasError={!!loginErrors.password}
                      leftIcon={<Lock size={15} />}
                      inputProps={{ ...loginRegister('password'), autoComplete: 'current-password' }}
                      rightSlot={
                        <button
                          type="button"
                          onClick={() => setShowPassword((value) => !value)}
                          className="btn btn--ghost btn--icon btn--sm"
                          aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        >
                          {showPassword ? <EyeOff /> : <Eye />}
                        </button>
                      }
                    />
                    {loginErrors.password && <p className="mt-1.5 text-[12px] text-[var(--voc-bad)]">{loginErrors.password.message}</p>}
                  </div>

                  {submitButton('Đăng nhập')}
                </form>
              ) : (
                <form onSubmit={handleRegisterSubmit(submitRegister)} className="space-y-4" noValidate>
                  <div className="field">
                    <label htmlFor="register-name" className="field__label">Họ và tên</label>
                    <InputField
                      id="register-name"
                      type="text"
                      placeholder="Nguyễn Văn A"
                      hasError={!!registerErrors.fullName}
                      leftIcon={<User size={15} />}
                      inputProps={{ ...registerFormRegister('fullName'), autoComplete: 'name' }}
                    />
                    {registerErrors.fullName && <p className="mt-1.5 text-[12px] text-[var(--voc-bad)]">{registerErrors.fullName.message}</p>}
                  </div>

                  <div className="field">
                    <label htmlFor="register-email" className="field__label">Email</label>
                    <InputField
                      id="register-email"
                      type="email"
                      placeholder="email@example.com"
                      hasError={!!registerErrors.email}
                      leftIcon={<Mail size={15} />}
                      inputProps={{ ...registerFormRegister('email'), autoComplete: 'email' }}
                    />
                    {registerErrors.email && <p className="mt-1.5 text-[12px] text-[var(--voc-bad)]">{registerErrors.email.message}</p>}
                  </div>

                  <div className="field">
                    <label htmlFor="register-password" className="field__label">Mật khẩu</label>
                    <InputField
                      id="register-password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Ít nhất 6 ký tự"
                      hasError={!!registerErrors.password}
                      leftIcon={<Lock size={15} />}
                      inputProps={{ ...registerFormRegister('password'), autoComplete: 'new-password' }}
                      rightSlot={
                        <button
                          type="button"
                          onClick={() => setShowPassword((value) => !value)}
                          className="btn btn--ghost btn--icon btn--sm"
                          aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        >
                          {showPassword ? <EyeOff /> : <Eye />}
                        </button>
                      }
                    />
                    {registerErrors.password && <p className="mt-1.5 text-[12px] text-[var(--voc-bad)]">{registerErrors.password.message}</p>}
                  </div>

                  <div className="field">
                    <label htmlFor="register-confirm-password" className="field__label">Xác nhận mật khẩu</label>
                    <InputField
                      id="register-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      placeholder="Nhập lại mật khẩu"
                      hasError={!!registerErrors.confirmPassword}
                      leftIcon={<Lock size={15} />}
                      inputProps={{ ...registerFormRegister('confirmPassword'), autoComplete: 'new-password' }}
                      rightSlot={
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((value) => !value)}
                          className="btn btn--ghost btn--icon btn--sm"
                          aria-label={showConfirmPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        >
                          {showConfirmPassword ? <EyeOff /> : <Eye />}
                        </button>
                      }
                    />
                    {registerErrors.confirmPassword && (
                      <p className="mt-1.5 text-[12px] text-[var(--voc-bad)]">{registerErrors.confirmPassword.message}</p>
                    )}
                  </div>

                  {submitButton('Tạo tài khoản')}
                </form>
              )}

              <p className="mt-6 border-t border-[var(--voc-line)] pt-5 text-[12.5px] text-[var(--voc-ink-2)]">
                {activeTab === 'login' ? 'Chưa có tài khoản? ' : 'Đã có tài khoản? '}
                <button
                  type="button"
                  onClick={() => handleTabChange(activeTab === 'login' ? 'register' : 'login')}
                  className="font-medium text-[var(--voc-accent)] underline decoration-[var(--voc-accent)]/40 underline-offset-4"
                >
                  {activeTab === 'login' ? 'Tạo tài khoản' : 'Đăng nhập'}
                </button>
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
