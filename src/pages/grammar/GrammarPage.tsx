import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  BookOpen,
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
    <div className="panel mt-6">
      <div className="grid lg:grid-cols-[280px_1fr]">
        <div className="space-y-2 border-b border-[var(--voc-line)] p-4 lg:border-b-0 lg:border-r">
          {[0, 1, 2, 3, 4, 5].map((row) => (
            <div key={row} className="h-9 animate-pulse bg-[var(--voc-paper-2)]" />
          ))}
        </div>
        <div className="space-y-3 p-5">
          <div className="h-3 w-32 animate-pulse bg-[var(--voc-paper-2)]" />
          <div className="h-24 animate-pulse bg-[var(--voc-paper-2)]" />
          <div className="h-3 w-48 animate-pulse bg-[var(--voc-paper-2)]" />
        </div>
      </div>
    </div>
  )
}

function CatalogErrorState({ kind, onRetry, onLogin }: { kind: CatalogErrorKind; onRetry: () => void; onLogin: () => void }) {
  const copy = CATALOG_ERROR_COPY[kind]
  const Icon = kind === 'network' ? WifiOff : AlertTriangle
  return (
    <div className="panel mt-6">
      <div className="empty">
        <Icon size={22} className="text-[var(--voc-warn)]" />
        <p className="empty__title">{copy.title}</p>
        <p className="empty__text">{copy.description}</p>
        {kind === 'auth' ? (
          <button type="button" onClick={onLogin} className="btn btn--primary mt-2">
            Đăng nhập lại
          </button>
        ) : (
          <button type="button" onClick={onRetry} className="btn mt-2">
            <RefreshCw />
            Thử lại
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

  const theoryTenseList = useMemo(() => {
    const groupMap = new Map(groups.map((g) => [g.id, g]))
    return ['basic', 'past', 'future'].map((gid) => ({
      group: groupMap.get(gid),
      items: (groupMap.get(gid)?.tenseIds ?? []).map((id) => tenses.find((t) => t.id === id)).filter(Boolean) as GrammarTense[],
    }))
  }, [groups, tenses])

  // A tense is always open: the first one until the learner picks another, so
  // the page never opens on an empty "choose a tense" placeholder.
  const activeTenseId = selectedTense ?? tenses[0]?.id ?? null
  const activeTenseInfo = useMemo(() => tenses.find((t) => t.id === activeTenseId), [tenses, activeTenseId])
  const theory = activeTenseId ? TENSE_THEORY[activeTenseId] : null

  return (
    <MainLayout
      eyebrow="Ngữ pháp"
      title={activeTab === 'theory' ? 'Lý thuyết thì' : 'Ôn tập ngữ pháp'}
      description={
        activeTab === 'theory'
          ? 'Công thức, cách dùng và lưu ý cho từng thì — chọn một thì ở cột trái để xem chi tiết.'
          : practiceMode === 'practice'
            ? 'Câu hỏi do AI tạo riêng theo các thì bạn đã học.'
            : 'Bài kiểm tra tổng hợp từ tất cả các thì.'
      }
      actionSlot={
        <button
          type="button"
          onClick={() => setActiveTab(activeTab === 'theory' ? 'practice' : 'theory')}
          className={activeTab === 'theory' ? 'btn btn--primary' : 'btn'}
        >
          {activeTab === 'theory' ? <Edit3 /> : <BookOpen />}
          {activeTab === 'theory' ? 'Luyện tập' : 'Xem lý thuyết'}
        </button>
      }
    >
      <div className="tabs mt-6">
        <button type="button" onClick={() => setActiveTab('theory')} className={`tab${activeTab === 'theory' ? ' is-active' : ''}`}>
          Lý thuyết
        </button>
        <button type="button" onClick={() => setActiveTab('practice')} className={`tab${activeTab === 'practice' ? ' is-active' : ''}`}>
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
        <div className="panel mt-6">
          <div className="empty">
            <FileText size={22} />
            <p className="empty__title">Chưa có dữ liệu thì nào</p>
            <p className="empty__text">Vui lòng thử lại sau.</p>
            <button type="button" onClick={() => void loadCatalog()} className="btn mt-2">
              <RefreshCw />
              Tải lại
            </button>
          </div>
        </div>
      )}

      {catalogState === 'ready' && (
        <>
          {activeTab === 'theory' && (
            <div className="mt-4 grid gap-4 lg:grid-cols-[264px_minmax(0,1fr)]">
              <nav className="panel self-start lg:sticky lg:top-[78px]">
                {theoryTenseList.map(({ group, items }) =>
                  group ? (
                    <div key={group.id} className="border-b border-[var(--voc-line)] last:border-b-0">
                      <p className="mono-label px-4 pb-2 pt-3.5">{group.label}</p>
                      <div className="pb-2">
                        {items.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setSelectedTense(t.id)}
                            className={`flex w-full items-baseline justify-between gap-3 px-4 py-2 text-left text-[13px] transition-colors ${
                              t.id === activeTenseId
                                ? 'bg-[var(--voc-ink)] font-medium text-[var(--voc-paper)]'
                                : 'text-[var(--voc-ink-2)] hover:bg-[var(--voc-paper-2)] hover:text-[var(--voc-ink)]'
                            }`}
                          >
                            <span className="min-w-0 truncate">{t.name}</span>
                            {t.id === activeTenseId && <span className="h-1 w-1 shrink-0 rounded-full bg-[var(--voc-accent)]" />}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null,
                )}
              </nav>

              <div className="min-w-0 space-y-4">
                {activeTenseInfo && (
                  <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--voc-line-strong)] pb-3">
                    <div>
                      <p className="mono-label">{theoryTenseList.find((g) => g.items.some((t) => t.id === activeTenseId))?.group?.label ?? 'Thì'}</p>
                      <h2 className="mt-1 font-display text-[24px] font-semibold tracking-[-0.035em] text-[var(--voc-ink)]">
                        {activeTenseInfo.name}
                      </h2>
                      <p className="mt-1 text-[13px] leading-6 text-[var(--voc-ink-2)]">{activeTenseInfo.desc}</p>
                    </div>
                  </div>
                )}

                {theory ? (
                  <>
                    <div className="panel">
                      <div className="panel__head">
                        <span className="panel__title">Công thức</span>
                        <span className="mono-label">S + V</span>
                      </div>
                      <pre className="overflow-x-auto px-4 py-4 font-mono text-[13px] leading-7 text-[var(--voc-ink)]">
                        {theory.formula}
                      </pre>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="panel">
                        <div className="panel__head">
                          <span className="panel__title">Cách dùng</span>
                        </div>
                        <p className="px-4 py-4 text-[13.5px] leading-7 text-[var(--voc-ink-2)]">{theory.usage}</p>
                      </div>

                      <div className="panel">
                        <div className="panel__head">
                          <span className="panel__title">Dấu hiệu nhận biết</span>
                          <Clock size={14} className="text-[var(--voc-ink-3)]" />
                        </div>
                        <p className="px-4 py-4 font-mono text-[12.5px] leading-7 text-[var(--voc-ink-2)]">
                          {theory.signals}
                        </p>
                      </div>

                      <div className="border-l-2 border-[var(--voc-good)] bg-[var(--voc-good-soft)] px-4 py-3.5">
                        <p className="mono-label text-[var(--voc-good)]">Lưu ý cho người mới học</p>
                        <p className="mt-1.5 text-[13px] leading-6 text-[var(--voc-ink-2)]">{theory.beginnerNote}</p>
                      </div>

                      <div className="border-l-2 border-[var(--voc-accent)] bg-[var(--voc-accent-soft)] px-4 py-3.5">
                        <p className="mono-label text-[var(--voc-accent)]">Lưu ý cho IELTS</p>
                        <p className="mt-1.5 text-[13px] leading-6 text-[var(--voc-ink-2)]">{theory.ieltsNote}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveTab('practice')}
                      className="btn btn--primary"
                    >
                      <Edit3 />
                      Luyện thì này
                    </button>
                  </>
                ) : (
                  <div className="panel">
                    <div className="empty">
                      <p className="empty__title">Chưa có ghi chú lý thuyết</p>
                      <p className="empty__text">Thì này chưa có nội dung tóm tắt. Bạn vẫn có thể luyện tập.</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'practice' && (
            <section className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPracticeMode('practice')}
                  className={`chip${practiceMode === 'practice' ? ' is-active' : ''}`}
                >
                  Ôn tập
                </button>
                <button
                  type="button"
                  onClick={() => setPracticeMode('test')}
                  className={`chip${practiceMode === 'test' ? ' is-active' : ''}`}
                >
                  Làm bài kiểm tra
                </button>
                <span className="ml-auto mono-label">
                  {practiceMode === 'practice' ? 'Câu hỏi theo từng thì' : 'Tổng hợp nhiều thì'}
                </span>
              </div>
              <GrammarReviewPractice tenses={tenses} groups={groups} mode={practiceMode} />
            </section>
          )}
        </>
      )}
    </MainLayout>
  )
}
