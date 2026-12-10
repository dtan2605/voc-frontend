import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  BookOpen,
  ChevronLeft,
  Clock,
  Edit3,
  FileText,
  RefreshCw,
  WifiOff,
} from 'lucide-react'
import { grammarApi } from '../../api/grammarApi'
import MainLayout from '../../layouts/MainLayout'
import { useAuth } from '../../hooks/useAuth'
import GrammarReviewPractice from './components/GrammarReviewPractice'
import type { GrammarTense, GrammarTenseGroup } from '../../types/grammar'

type TabType = 'theory' | 'practice'
type CatalogState = 'loading' | 'ready' | 'empty' | 'error'
type CatalogErrorKind = 'auth' | 'service' | 'network' | 'unknown'

const TENSE_THEORY: Record<string, {
  formula: string
  usage: string
  signals: string
  beginnerNote: string
  ieltsNote: string
}> = {
  'present-simple': {
    formula: 'S + V(s/es)\nS + don\'t/doesn\'t + V\nDo/Does + S + V?',
    usage: 'Thói quen, sự thật hiển nhiên, lịch trình cố định.',
    signals: 'always, usually, every day, often, sometimes, never',
    beginnerNote: 'Nhớ thêm -s/-es với chủ ngữ ngôi thứ 3 số ít (he/she/it).',
    ieltsNote: 'Dùng trong Writing Task 1 để mô tả biểu đồ, process. Trong Speaking Part 1 cho thói quen hằng ngày.',
  },
  'present-continuous': {
    formula: 'S + am/is/are + V-ing\nS + am/is/are + not + V-ing\nAm/Is/Are + S + V-ing?',
    usage: 'Đang xảy ra tại thời điểm nói, kế hoạch tương lai gần, phàn nàn với "always".',
    signals: 'now, right now, at the moment, today, this week, Look!, Listen!',
    beginnerNote: 'Không dùng với stative verbs (know, believe, love, hate, want).',
    ieltsNote: 'Writing Task 1 mô tả xu hướng thay đổi (is increasing). Speaking Part 2 tả hành động đang diễn ra.',
  },
  'present-perfect': {
    formula: 'S + have/has + V3/ed\nS + have/has + not + V3/ed\nHave/Has + S + V3/ed?',
    usage: 'Kinh nghiệm, hành động vừa xảy ra, kết quả ở hiện tại, từ quá khứ đến nay.',
    signals: 'ever, never, already, yet, just, since, for, recently, so far',
    beginnerNote: 'Phân biệt với Past Simple: không có thời gian cụ thể → Present Perfect.',
    ieltsNote: 'Speaking Part 1 nói về kinh nghiệm (Have you ever...?). Writing Task 2 mở bài giới thiệu vấn đề.',
  },
  'present-perfect-continuous': {
    formula: 'S + have/has + been + V-ing\nS + have/has + not + been + V-ing\nHave/Has + S + been + V-ing?',
    usage: 'Hành động bắt đầu trong quá khứ, kéo dài đến hiện tại và vẫn tiếp diễn hoặc vừa kết thúc để lại dấu hiệu.',
    signals: 'for, since, all day, lately, recently, how long',
    beginnerNote: 'Nhấn mạnh quá trình/độ dài của hành động, không phải kết quả.',
    ieltsNote: 'Writing Task 2 giải thích nguyên nhân kéo dài. Speaking Part 2 tả hoạt động đang diễn ra gần đây.',
  },
  'past-simple': {
    formula: 'S + V2/ed\nS + didn\'t + V\nDid + S + V?',
    usage: 'Hành động đã kết thúc trong quá khứ, thói quen trong quá khứ.',
    signals: 'yesterday, ago, last week, in 2020, when I was...',
    beginnerNote: 'Học thuộc động từ bất quy tắc (V2).',
    ieltsNote: 'Speaking Part 2 kể chuyện quá khứ. Writing Task 1 mô tả số liệu quá khứ.',
  },
  'past-continuous': {
    formula: 'S + was/were + V-ing\nS + was/were + not + V-ing\nWas/Were + S + V-ing?',
    usage: 'Hành động đang xảy ra tại thời điểm trong quá khứ, hành động nền bị ngắt quãng.',
    signals: 'at 8pm yesterday, while, when, at that time',
    beginnerNote: 'Thường kết hợp với Past Simple: "When I called, she was sleeping."',
    ieltsNote: 'Writing Task 1 tả bối cảnh trong biểu đồ. Speaking Part 2 kể câu chuyện chi tiết.',
  },
  'past-perfect': {
    formula: 'S + had + V3/ed\nS + had + not + V3/ed\nHad + S + V3/ed?',
    usage: 'Hành động xảy ra trước một hành động khác trong quá khứ.',
    signals: 'after, before, by the time, already, until then, never...before',
    beginnerNote: 'Dùng để chỉ thứ tự: hành động nào xảy ra trước trong quá khứ.',
    ieltsNote: 'Writing Task 2 câu điều kiện loại 3 (If I had known). Speaking Part 2 kể chuyện phức tạp.',
  },
  'past-perfect-continuous': {
    formula: 'S + had + been + V-ing\nS + had + not + been + V-ing\nHad + S + been + V-ing?',
    usage: 'Hành động kéo dài trước một thời điểm/hành động khác trong quá khứ.',
    signals: 'for, since, before, by the time, how long',
    beginnerNote: 'Nhấn mạnh độ dài của hành động xảy ra trước.',
    ieltsNote: 'Reading: thường gặp trong câu phức. Writing Task 2 mô tả nguyên nhân dài hạn.',
  },
  'future-simple': {
    formula: 'S + will + V\nS + won\'t + V\nWill + S + V?',
    usage: 'Quyết định tại thời điểm nói, dự đoán không có căn cứ, lời hứa.',
    signals: 'tomorrow, next week, soon, in the future, I think, probably',
    beginnerNote: "'Will' không thay đổi theo chủ ngữ.",
    ieltsNote: 'Speaking Part 3 dự đoán tương lai. Writing Task 2 đề xuất giải pháp.',
  },
  'going-to': {
    formula: 'S + am/is/are + going to + V\nS + am/is/are + not + going to + V\nAm/Is/Are + S + going to + V?',
    usage: 'Kế hoạch từ trước, dự đoán có bằng chứng.',
    signals: 'tonight, tomorrow, next year, I\'ve decided, look at the clouds',
    beginnerNote: 'Phân biệt: "will" = quyết định ngay, "going to" = đã lên kế hoạch.',
    ieltsNote: 'Speaking Part 1: kế hoạch tương lai gần. Writing Task 2 đề xuất hành động.',
  },
  'future-continuous': {
    formula: 'S + will + be + V-ing\nS + won\'t + be + V-ing\nWill + S + be + V-ing?',
    usage: 'Hành động sẽ đang xảy ra tại thời điểm trong tương lai.',
    signals: 'at 10am tomorrow, this time next week, in 2030',
    beginnerNote: 'Thường dùng để hỏi lịch trình tương lai một cách lịch sự.',
    ieltsNote: 'Speaking Part 3 mô tả dự đoán sống động. Writing Task 2 xu hướng tương lai.',
  },
  'future-perfect': {
    formula: 'S + will + have + V3/ed\nS + won\'t + have + V3/ed\nWill + S + have + V3/ed?',
    usage: 'Hành động sẽ hoàn thành trước thời điểm trong tương lai.',
    signals: 'by 2030, by the time, by then, in 5 years',
    beginnerNote: 'Nhấn mạnh sự hoàn thành, không phải quá trình.',
    ieltsNote: 'Writing Task 2 dự báo trạng thái tương lai. Reading: phổ biến trong đoạn văn học thuật.',
  },
  'future-perfect-continuous': {
    formula: 'S + will + have + been + V-ing\nS + won\'t + have + been + V-ing\nWill + S + have + been + V-ing?',
    usage: 'Hành động kéo dài đến một thời điểm trong tương lai.',
    signals: 'by... for..., by then, for 5 years by 2030',
    beginnerNote: 'Nhấn mạnh độ dài của hành động kéo dài đến tương lai.',
    ieltsNote: 'Writing Task 2 dự đoán xu hướng dài hạn. Thường gặp trong bài báo học thuật.',
  },
}

function formatFormula(f: string) {
  return f.split('\n').map((line, i) => <p key={i} className="text-sm leading-7">{line}</p>)
}

function classifyCatalogError(error: unknown): CatalogErrorKind {
  const axiosError = error as { response?: { status: number }; request?: unknown }
  if (!axiosError.response) {
    return axiosError.request ? 'network' : 'unknown'
  }
  if (axiosError.response.status === 401 || axiosError.response.status === 403) {
    return 'auth'
  }
  if (axiosError.response.status >= 500) {
    return 'service'
  }
  return 'unknown'
}

const CATALOG_ERROR_COPY: Record<CatalogErrorKind, { title: string; description: string }> = {
  auth: {
    title: 'Phiên đăng nhập không hợp lệ',
    description: 'Bạn cần đăng nhập lại để tiếp tục sử dụng phần Ngữ pháp.',
  },
  service: {
    title: 'Dịch vụ Ngữ pháp chưa sẵn sàng',
    description: 'Máy chủ đang gặp sự cố. Vui lòng thử lại sau ít phút.',
  },
  network: {
    title: 'Không thể kết nối',
    description: 'Kiểm tra kết nối mạng của bạn rồi thử lại.',
  },
  unknown: {
    title: 'Đã có lỗi xảy ra',
    description: 'Không thể tải danh sách thì. Vui lòng thử lại.',
  },
}

function CatalogSkeleton() {
  return (
    <div className="rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_14px_40px_var(--voc-shadow-soft)]">
      <div className="h-3 w-40 animate-pulse rounded-full bg-[var(--voc-panel-muted)]" />
      <div className="mt-6 grid gap-6 md:grid-cols-3">
        {[0, 1, 2].map((col) => (
          <div key={col} className="space-y-3">
            <div className="h-3 w-24 animate-pulse rounded-full bg-[var(--voc-panel-muted)]" />
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="h-16 animate-pulse rounded-[20px] bg-[var(--voc-panel-muted)]" />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

function CatalogErrorState({ kind, onRetry, onLogin }: { kind: CatalogErrorKind; onRetry: () => void; onLogin: () => void }) {
  const copy = CATALOG_ERROR_COPY[kind]
  const Icon = kind === 'network' ? WifiOff : AlertTriangle
  return (
    <div className="flex flex-col items-center gap-4 rounded-[28px] border border-amber-200 bg-amber-50/60 p-10 text-center shadow-[0_14px_40px_var(--voc-shadow-soft)]">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-700">
        <Icon size={26} />
      </span>
      <div>
        <p className="text-base font-bold text-amber-900">{copy.title}</p>
        <p className="mt-1 text-sm text-amber-800">{copy.description}</p>
      </div>
      <div className="flex gap-3">
        {kind === 'auth' ? (
          <button
            type="button"
            onClick={onLogin}
            className="inline-flex items-center gap-2 rounded-2xl bg-[linear-gradient(135deg,var(--voc-accent)_0%,var(--voc-accent-strong)_100%)] px-5 py-2.5 text-sm font-bold text-white shadow-md transition-all hover:-translate-y-0.5"
          >
            Đăng nhập lại
          </button>
        ) : (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-2 rounded-2xl bg-[linear-gradient(135deg,var(--voc-accent)_0%,var(--voc-accent-strong)_100%)] px-5 py-2.5 text-sm font-bold text-white shadow-md transition-all hover:-translate-y-0.5"
          >
            <RefreshCw size={15} /> Thử lại
          </button>
        )}
      </div>
    </div>
  )
}

export default function GrammarPage() {
  const navigate = useNavigate()
  const { isAuthenticated } = useAuth()

  const [activeTab, setActiveTab] = useState<TabType>('theory')
  const [tenses, setTenses] = useState<GrammarTense[]>([])
  const [groups, setGroups] = useState<GrammarTenseGroup[]>([])
  const [selectedTense, setSelectedTense] = useState<string | null>(null)
  const [practiceMode, setPracticeMode] = useState<'practice' | 'test'>('practice')

  const [catalogState, setCatalogState] = useState<CatalogState>('loading')
  const [catalogErrorKind, setCatalogErrorKind] = useState<CatalogErrorKind>('unknown')

  useEffect(() => {
    if (!isAuthenticated) navigate('/auth', { replace: true })
  }, [isAuthenticated, navigate])

  const loadCatalog = useCallback(async () => {
    setCatalogState('loading')
    try {
      const data = await grammarApi.getTenses()
      const nextTenses = data.tenses ?? []
      const nextGroups = data.groups ?? []
      setTenses(nextTenses)
      setGroups(nextGroups)
      setCatalogState(nextTenses.length > 0 ? 'ready' : 'empty')
    } catch (error) {
      setCatalogErrorKind(classifyCatalogError(error))
      setCatalogState('error')
    }
  }, [])

  useEffect(() => {
    void (async () => {
      await loadCatalog()
    })()
  }, [loadCatalog])

  const activeTenseInfo = useMemo(() => tenses.find((t) => t.id === selectedTense), [tenses, selectedTense])
  const theory = selectedTense ? TENSE_THEORY[selectedTense] : null

  const theoryTenseList = useMemo(() => {
    const groupMap = new Map(groups.map((g) => [g.id, g]))
    return ['basic', 'past', 'future'].map((gid) => ({
      group: groupMap.get(gid),
      items: (groupMap.get(gid)?.tenseIds ?? []).map((id) => tenses.find((t) => t.id === id)).filter(Boolean) as GrammarTense[],
    }))
  }, [groups, tenses])

  return (
    <MainLayout
      eyebrow="Ngữ pháp"
      title={activeTab === 'theory' ? 'Lý thuyết thì tiếng Anh' : 'Ôn tập ngữ pháp với AI'}
      description={
        activeTab === 'theory'
          ? 'Tổng hợp công thức, cách dùng và lưu ý cho từng thì'
          : practiceMode === 'practice'
            ? 'Luyện tập với câu hỏi do AI tạo riêng cho bạn'
            : 'Làm bài kiểm tra tổng hợp từ tất cả các thì'
      }
      actionSlot={
        <button
          type="button"
          onClick={() => setActiveTab(activeTab === 'theory' ? 'practice' : 'theory')}
          className="inline-flex items-center gap-2 rounded-2xl border border-[var(--voc-border)] bg-[var(--voc-panel)] px-4 py-3 text-sm font-semibold text-[var(--voc-text)] shadow-[0_10px_24px_var(--voc-shadow-soft)] transition-all hover:-translate-y-0.5"
        >
          {activeTab === 'theory' ? <Edit3 size={15} /> : <BookOpen size={15} />}
          {activeTab === 'theory' ? 'Luyện tập' : 'Lý thuyết'}
        </button>
      }
    >
      {/* Tab navigation */}
      <div className="flex gap-2 rounded-[20px] bg-[var(--voc-panel-muted)] p-1.5">
        <button type="button" onClick={() => setActiveTab('theory')}
          className={`flex-1 rounded-2xl px-5 py-3 text-sm font-bold transition-all ${
            activeTab === 'theory'
              ? 'bg-white text-[var(--voc-accent)] shadow-md'
              : 'text-[var(--voc-text-soft)] hover:text-[var(--voc-text)]'
          }`}
        >
          <BookOpen size={16} className="inline-block align-text-bottom mr-1.5" />
          Lý thuyết
        </button>
        <button type="button" onClick={() => setActiveTab('practice')}
          className={`flex-1 rounded-2xl px-5 py-3 text-sm font-bold transition-all ${
            activeTab === 'practice'
              ? 'bg-white text-[var(--voc-accent)] shadow-md'
              : 'text-[var(--voc-text-soft)] hover:text-[var(--voc-text)]'
          }`}
        >
          <Edit3 size={16} className="inline-block align-text-bottom mr-1.5" />
          Ôn tập
        </button>
      </div>

      {/* Catalog loading / error states shared by both tabs - fixes the
          silent-empty-screen bug where a 401/5xx/network failure used to
          just leave tenses=[] with no feedback at all. */}
      {catalogState === 'loading' && <CatalogSkeleton />}
      {catalogState === 'error' && (
        <CatalogErrorState
          kind={catalogErrorKind}
          onRetry={() => void loadCatalog()}
          onLogin={() => navigate('/auth', { replace: true })}
        />
      )}
      {catalogState === 'empty' && (
        <div className="flex flex-col items-center gap-3 rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-10 text-center shadow-[0_14px_40px_var(--voc-shadow-soft)]">
          <FileText size={28} className="text-[var(--voc-text-soft)]" />
          <p className="text-sm font-semibold text-[var(--voc-text)]">Chưa có dữ liệu thì nào</p>
          <p className="text-sm text-[var(--voc-text-soft)]">Vui lòng thử lại sau.</p>
          <button
            type="button"
            onClick={() => void loadCatalog()}
            className="mt-2 inline-flex items-center gap-2 rounded-2xl border border-[var(--voc-border)] bg-[var(--voc-panel-muted)] px-4 py-2.5 text-sm font-semibold text-[var(--voc-text)]"
          >
            <RefreshCw size={15} /> Tải lại
          </button>
        </div>
      )}

      {catalogState === 'ready' && (
        <>
          {/* Theory tab */}
          {activeTab === 'theory' && (
            <section className="space-y-6">
              {!selectedTense && (
                <div className="rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_14px_40px_var(--voc-shadow-soft)]">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--voc-accent)]/70">
                    Chọn thì để xem lý thuyết
                  </p>
                  <div className="mt-6 grid gap-6 md:grid-cols-3">
                    {theoryTenseList.map(({ group, items }) =>
                      group ? (
                        <div key={group.id}>
                          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--voc-text-soft)]">{group.label}</p>
                          <div className="space-y-2">
                            {items.map((t) => (
                              <button key={t.id} type="button" onClick={() => setSelectedTense(t.id)}
                                className="w-full rounded-[20px] border border-[var(--voc-border)] bg-[var(--voc-panel-muted)] px-4 py-4 text-left transition-all hover:-translate-y-0.5 hover:border-[var(--voc-accent)]/30 hover:shadow-lg"
                              >
                                <p className="text-sm font-bold text-[var(--voc-text)]">{t.name}</p>
                                <p className="mt-1 text-sm text-[var(--voc-text-soft)]">{t.desc}</p>
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : null
                    )}
                  </div>
                </div>
              )}

              {selectedTense && theory && (
                <>
                  <div className="flex items-center gap-3">
                    <button type="button" onClick={() => setSelectedTense(null)}
                      className="inline-flex items-center gap-1 rounded-2xl border border-[var(--voc-border)] bg-[var(--voc-panel)] px-4 py-2 text-sm font-semibold text-[var(--voc-text)] transition-all hover:-translate-y-0.5"
                    >
                      <ChevronLeft size={14} /> Danh sách thì
                    </button>
                    <p className="text-lg font-bold text-[var(--voc-text)]">{activeTenseInfo?.name}</p>
                  </div>

                  <div className="grid gap-6 lg:grid-cols-2">
                    <div className="rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_14px_40px_var(--voc-shadow-soft)]">
                      <div className="flex items-center gap-2 text-[var(--voc-accent)]">
                        <FileText size={16} />
                        <p className="text-[11px] font-semibold uppercase tracking-[0.24em]">Công thức</p>
                      </div>
                      <div className="mt-4 rounded-[20px] bg-[var(--voc-panel-muted)] p-4 font-mono text-sm">
                        {formatFormula(theory.formula)}
                      </div>
                    </div>

                    <div className="rounded-[28px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_14px_40px_var(--voc-shadow-soft)]">
                      <div className="flex items-center gap-2 text-[var(--voc-accent)]">
                        <BookOpen size={16} />
                        <p className="text-[11px] font-semibold uppercase tracking-[0.24em]">Cách dùng</p>
                      </div>
                      <p className="mt-4 text-sm leading-7 text-[var(--voc-text)]">{theory.usage}</p>
                      <div className="mt-4 flex items-center gap-2 text-[var(--voc-accent)]">
                        <Clock size={16} />
                        <p className="text-[11px] font-semibold uppercase tracking-[0.24em]">Dấu hiệu nhận biết</p>
                      </div>
                      <p className="mt-2 text-sm leading-7 text-[var(--voc-text)]">{theory.signals}</p>
                    </div>

                    <div className="rounded-[28px] border border-green-200 bg-green-50/60 p-6 shadow-[0_14px_40px_var(--voc-shadow-soft)]">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-green-700">
                        🌱 Lưu ý cho người mới học
                      </p>
                      <p className="mt-4 text-sm leading-7 text-green-800">{theory.beginnerNote}</p>
                    </div>

                    <div className="rounded-[28px] border border-blue-200 bg-blue-50/60 p-6 shadow-[0_14px_40px_var(--voc-shadow-soft)]">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-blue-700">
                        🎯 Lưu ý cho IELTS
                      </p>
                      <p className="mt-4 text-sm leading-7 text-blue-800">{theory.ieltsNote}</p>
                    </div>
                  </div>
                </>
              )}
            </section>
          )}

          {/* Practice tab */}
          {activeTab === 'practice' && (
            <section className="space-y-4">
              <div className="flex flex-wrap gap-3 rounded-[20px] bg-[var(--voc-panel-muted)] p-2">
                <button
                  type="button"
                  onClick={() => setPracticeMode('practice')}
                  className={`rounded-2xl px-4 py-3 text-sm font-bold transition-all ${
                    practiceMode === 'practice'
                      ? 'bg-white text-[var(--voc-accent)] shadow-md'
                      : 'text-[var(--voc-text-soft)] hover:text-[var(--voc-text)]'
                  }`}
                >
                  Ôn tập
                </button>
                <button
                  type="button"
                  onClick={() => setPracticeMode('test')}
                  className={`rounded-2xl px-4 py-3 text-sm font-bold transition-all ${
                    practiceMode === 'test'
                      ? 'bg-white text-[var(--voc-accent)] shadow-md'
                      : 'text-[var(--voc-text-soft)] hover:text-[var(--voc-text)]'
                  }`}
                >
                  Làm bài kiểm tra
                </button>
              </div>
              <GrammarReviewPractice tenses={tenses} groups={groups} mode={practiceMode} />
            </section>
          )}
        </>
      )}
    </MainLayout>
  )
}
