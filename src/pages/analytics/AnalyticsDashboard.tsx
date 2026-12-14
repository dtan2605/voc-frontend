import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Loader2 } from 'lucide-react'
import type { ChartOptions } from 'chart.js'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Tooltip,
  Legend,
} from 'chart.js'
import { Line, Bar, Doughnut } from 'react-chartjs-2'
import MainLayout from '../../layouts/MainLayout'
import { grammarApi } from '../../api/grammarApi'
import { learningApi } from '../../api/learningApi'
import type { LearningProgressResponse } from '../../types/learning'
import type { GrammarPracticeSummaryResponse } from '../../types/grammar'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, ArcElement, Tooltip, Legend)

// Editorial palette: the accent is the one "loud" colour; everything else is
// ink or a muted functional tone so charts read as data, not decoration.
const PALETTE = ['#e23d16', '#2f6b4f', '#8a5a12', '#55504a']
const AXIS_COLOR = '#857e73'
const GRID_COLOR = 'rgba(120, 120, 120, 0.16)'

function StatCard({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="stat">
      <p className="stat__label">{label}</p>
      <p className="stat__value">{value}</p>
      <p className="stat__hint">{hint}</p>
    </div>
  )
}

function SectionPanel({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle: string
  children: ReactNode
}) {
  return (
    <section className="panel page-section">
      <div className="panel__head">
        <div>
          <span className="panel__title">{title}</span>
          <p className="mt-1 max-w-[62ch] text-[12px] leading-5 text-[var(--voc-ink-3)]">{subtitle}</p>
        </div>
      </div>
      <div className="panel__body">{children}</div>
    </section>
  )
}

function ChartCard({ title, height, children }: { title: string; height: number; children: ReactNode }) {
  return (
    <div className="border border-[var(--voc-line)] p-4">
      <p className="mono-label">{title}</p>
      <div className="mt-3" style={{ height }}>
        {children}
      </div>
    </div>
  )
}

function formatShortDate(isoDate: string) {
  const parsed = new Date(isoDate)
  return Number.isNaN(parsed.getTime()) ? isoDate : parsed.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
}

function buildLearningRemark(progress: LearningProgressResponse | null) {
  const sessions = progress?.overview.totalSessions ?? 0
  const accuracy = progress?.overview.averageMasteryScore ?? 0
  const streak = progress?.overview.currentStudyStreakDays ?? 0

  if (sessions === 0) {
    return 'Chưa có phiên nào — bắt đầu để hệ thống ghi nhận dữ liệu.'
  }

  if (accuracy >= 80) {
    return `Thành thạo trung bình ${accuracy}%, chuỗi ${streak} ngày. Giữ nhịp này.`
  }

  if (accuracy >= 50) {
    return `${sessions} phiên đã học, nền tảng ổn. Luyện đều để tăng thành thạo.`
  }

  return `${sessions} phiên đã học. Ưu tiên các từ còn yếu để tăng nhanh hơn.`
}

function buildGrammarRemark(progress: GrammarPracticeSummaryResponse | null) {
  const sessions = progress?.overview.totalSessions ?? 0
  const accuracy = progress?.overview.averageAccuracy ?? 0
  const streak = progress?.overview.currentStudyStreakDays ?? 0

  if (sessions === 0) {
    return 'Chưa có phiên nào — hoàn thành một bài để xem thống kê.'
  }

  if (accuracy >= 80) {
    return `Chính xác trung bình ${accuracy}%, chuỗi ${streak} ngày. Duy trì nhịp này.`
  }

  if (accuracy >= 50) {
    return `${sessions} phiên đã làm. Tập trung vào các thì còn yếu.`
  }

  return 'Độ chính xác còn thấp. Luyện ngắn nhưng thường xuyên để cải thiện.'
}

export default function AnalyticsDashboard() {
  const navigate = useNavigate()
  const [learning, setLearning] = useState<LearningProgressResponse | null>(null)
  const [grammar, setGrammar] = useState<GrammarPracticeSummaryResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const load = async () => {
      setIsLoading(true)
      try {
        const [learningProgress, grammarProgress] = await Promise.allSettled([
          learningApi.getProgress(),
          grammarApi.getPracticeSummary(),
        ])

        if (learningProgress.status === 'fulfilled') {
          setLearning(learningProgress.value)
        }

        if (grammarProgress.status === 'fulfilled') {
          setGrammar(grammarProgress.value)
        }
      } catch {
        // Keep the dashboard usable even if one downstream service is slow.
      } finally {
        setIsLoading(false)
      }
    }

    void load()
  }, [])

  const topGrammarTense = useMemo(() => {
    return grammar?.tenseProgress?.[0] ?? null
  }, [grammar])

  const topLearningFocus = useMemo(() => {
    return learning?.focusWords?.[0] ?? null
  }, [learning])

  // The backend always returns a continuous 14-day window (zero-filled for
  // inactive days) so the chart never has gaps - but that also means a
  // brand-new user with zero history would still get a flat, all-zero chart
  // if this only checked array length. Only show the panel once there's at
  // least one real data point to plot.
  const hasActivityData =
    (learning?.dailyActivity ?? []).some((day) => day.reviewCount > 0) ||
    (grammar?.dailyActivity ?? []).some((day) => day.questionCount > 0)
  const activityChartData = useMemo(() => {
    const labels = (learning?.dailyActivity ?? grammar?.dailyActivity ?? []).map((day) => formatShortDate(day.date))
    return {
      labels,
      datasets: [
        {
          label: 'Từ vựng đã ôn',
          data: (learning?.dailyActivity ?? []).map((day) => day.reviewCount),
          borderColor: PALETTE[0],
          backgroundColor: `${PALETTE[0]}22`,
          borderWidth: 2,
          fill: true,
          tension: 0.32,
          pointRadius: 2,
          pointBackgroundColor: PALETTE[0],
        },
        {
          label: 'Câu ngữ pháp đã làm',
          data: (grammar?.dailyActivity ?? []).map((day) => day.questionCount),
          borderColor: PALETTE[1],
          backgroundColor: `${PALETTE[1]}22`,
          borderWidth: 2,
          fill: true,
          tension: 0.32,
          pointRadius: 2,
          pointBackgroundColor: PALETTE[1],
        },
      ],
    }
  }, [learning, grammar])

  const activityChartOptions: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { labels: { color: AXIS_COLOR, boxWidth: 10, font: { size: 10 } } },
      tooltip: { mode: 'index', intersect: false },
    },
    interaction: { mode: 'index', intersect: false },
    scales: {
      x: { ticks: { color: AXIS_COLOR, font: { size: 10 } }, grid: { display: false } },
      y: { beginAtZero: true, ticks: { color: AXIS_COLOR, precision: 0, font: { size: 10 } }, grid: { color: GRID_COLOR } },
    },
  }

  const bandChartData = useMemo(() => {
    const bands = learning?.bandProgress ?? []
    return {
      labels: bands.map((band) => band.bandName),
      datasets: [
        {
          label: 'Mức thành thạo (%)',
          data: bands.map((band) => band.averageMasteryScore),
          backgroundColor: PALETTE[0],
          borderRadius: 2,
        },
      ],
    }
  }, [learning])

  const tenseChartData = useMemo(() => {
    const tenses = (grammar?.tenseProgress ?? []).slice(0, 8)
    return {
      labels: tenses.map((tense) => tense.tenseName),
      datasets: [
        {
          label: 'Độ chính xác (%)',
          data: tenses.map((tense) => tense.averageAccuracy),
          backgroundColor: PALETTE[1],
          borderRadius: 2,
        },
      ],
    }
  }, [grammar])

  const percentBarOptions = (color: string): ChartOptions<'bar'> => ({
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: { callbacks: { label: (ctx) => `${ctx.formattedValue}%` } },
    },
    scales: {
      x: { ticks: { color: AXIS_COLOR, font: { size: 10 } }, grid: { display: false } },
      y: { beginAtZero: true, max: 100, ticks: { color: AXIS_COLOR, font: { size: 10 } }, grid: { color: GRID_COLOR } },
    },
    elements: { bar: { backgroundColor: color } },
  })

  const masteryBreakdown = useMemo(() => {
    const mastered = learning?.overview.masteredWords ?? 0
    const inProgress = learning?.overview.wordsInProgress ?? 0
    const totalKnown = (learning?.bandProgress ?? []).reduce((sum, band) => sum + band.totalWords, 0)
    const untouched = Math.max(totalKnown - mastered - inProgress, 0)
    return { mastered, inProgress, untouched, total: totalKnown }
  }, [learning])

  const masteryDoughnutData = {
    labels: ['Đã thành thạo', 'Đang học', 'Chưa ôn'],
    datasets: [
      {
        data: [masteryBreakdown.mastered, masteryBreakdown.inProgress, masteryBreakdown.untouched],
        backgroundColor: [PALETTE[1], PALETTE[2], 'rgba(133,126,115,0.35)'],
        borderWidth: 0,
      },
    ],
  }

  const masteryDoughnutOptions: ChartOptions<'doughnut'> = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '62%',
    plugins: {
      legend: { position: 'bottom', labels: { color: AXIS_COLOR, boxWidth: 9, font: { size: 10 } } },
    },
  }

  const overview = learning?.overview
  const grammarOverview = grammar?.overview
  const hasVocabulary = (overview?.totalSessions ?? 0) > 0
  const hasGrammar = (grammarOverview?.totalSessions ?? 0) > 0
  const hasAnyData = hasVocabulary || hasGrammar

  return (
    <MainLayout
      eyebrow="Tiến độ"
      title="Tiến độ học"
      description="Toàn bộ con số về việc bạn đã ôn từ và luyện ngữ pháp, cộng với những gì nên làm tiếp."
    >
      {isLoading && (
        <div className="mt-6 flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.1em] text-[var(--voc-ink-3)]">
          <Loader2 size={14} className="animate-spin" />
          Đang tải số liệu…
        </div>
      )}

      {!isLoading && !hasAnyData && (
        <section className="panel page-section">
          <div className="empty py-14">
            <p className="empty__title">Chưa có số liệu để hiển thị</p>
            <p className="empty__text">
              Trang này tổng hợp số phiên, độ chính xác và những band còn yếu. Làm một phiên ôn từ hoặc một bài ngữ
              pháp là số liệu sẽ xuất hiện ở đây.
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => navigate('/learning')} className="btn btn--primary">
                Ôn từ vựng
                <ArrowRight />
              </button>
              <button type="button" onClick={() => navigate('/grammar')} className="btn">
                Luyện ngữ pháp
              </button>
            </div>
          </div>
        </section>
      )}

      {hasVocabulary && (
        <>
      <div className="stat-strip mt-6">
        <StatCard
          label="Phiên từ vựng"
          value={String(overview?.totalSessions ?? 0)}
          hint="Số session ôn tập đã bắt đầu."
        />
        <StatCard
          label="Lượt trả lời"
          value={String(overview?.totalReviews ?? 0)}
          hint="Tổng số lần bạn trả lời một từ."
        />
        <StatCard
          label="Thành thạo"
          value={`${overview?.averageMasteryScore ?? 0}%`}
          hint="Trung bình trên toàn bộ kho từ."
        />
        <StatCard
          label="Chuỗi hiện tại"
          value={`${overview?.currentStudyStreakDays ?? 0} ngày`}
          hint="Số ngày liên tiếp có học."
        />
      </div>
        </>
      )}

      {hasActivityData && (
        <SectionPanel
          title="Hoạt động 14 ngày"
          subtitle="Số từ đã ôn và số câu ngữ pháp đã làm mỗi ngày — nhìn nhanh để biết bạn có đang đều hay không."
        >
          <div style={{ height: 240 }}>
            <Line data={activityChartData} options={activityChartOptions} />
          </div>
        </SectionPanel>
      )}

      {hasVocabulary && (
      <SectionPanel
        title="Từ vựng"
        subtitle="Mức thành thạo theo band và tỉ lệ kho từ bạn đã chạm tới."
      >
        <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
          {bandChartData.labels.length > 0 ? (
            <ChartCard title="Thành thạo theo band (%)" height={210}>
              <Bar data={bandChartData} options={percentBarOptions(PALETTE[0])} />
            </ChartCard>
          ) : (
            <div className="empty border border-[var(--voc-line)]">
              <p className="empty__title">Chưa có dữ liệu band</p>
              <p className="empty__text">Ôn một phiên từ vựng để thấy phân bố theo band.</p>
            </div>
          )}

          {masteryBreakdown.total > 0 ? (
            <ChartCard title="Phân bố kho từ" height={210}>
              <Doughnut data={masteryDoughnutData} options={masteryDoughnutOptions} />
            </ChartCard>
          ) : (
            <div className="empty border border-[var(--voc-line)]">
              <p className="empty__title">Kho từ chưa có số liệu</p>
            </div>
          )}
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="border-l-2 border-[var(--voc-ink)] pl-3">
            <p className="mono-label">Nhận xét</p>
            <p className="mt-1.5 text-[12.5px] leading-6 text-[var(--voc-ink-2)]">{buildLearningRemark(learning)}</p>
          </div>
          <div className="border-l-2 border-[var(--voc-accent)] pl-3">
            <p className="mono-label">Nên làm tiếp</p>
            <p className="mt-1.5 text-[12.5px] leading-6 text-[var(--voc-ink-2)]">
              {topLearningFocus
                ? `Từ ưu tiên: ${topLearningFocus.word} — ${topLearningFocus.meaning}.`
                : 'Làm thêm phiên để nhận gợi ý từ còn yếu.'}
            </p>
          </div>
        </div>
      </SectionPanel>
      )}

      {hasGrammar && (
      <SectionPanel
        title="Ngữ pháp"
        subtitle="Số bài đã làm, độ chính xác và những thì cần luyện thêm."
      >
        <div className="stat-strip">
          <StatCard
            label="Bài đã làm"
            value={String(grammarOverview?.totalSessions ?? 0)}
            hint="Số phiên ngữ pháp hoàn thành."
          />
          <StatCard
            label="Tổng câu"
            value={String(grammarOverview?.totalQuestions ?? 0)}
            hint="Tất cả câu hỏi đã trả lời."
          />
          <StatCard
            label="Chính xác"
            value={`${grammarOverview?.averageAccuracy ?? 0}%`}
            hint="Tỉ lệ đúng trung bình."
          />
          <StatCard
            label="Chuỗi tốt nhất"
            value={`${grammarOverview?.bestStudyStreakDays ?? 0} ngày`}
            hint="Số ngày học liên tiếp dài nhất."
          />
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[1.35fr_1fr]">
          {tenseChartData.labels.length > 0 ? (
            <ChartCard title="Độ chính xác theo thì (%)" height={220}>
              <Bar data={tenseChartData} options={percentBarOptions(PALETTE[1])} />
            </ChartCard>
          ) : (
            <div className="empty border border-[var(--voc-line)]">
              <p className="empty__title">Chưa có dữ liệu theo thì</p>
              <p className="empty__text">Làm một bài ngữ pháp để xem thì nào còn yếu.</p>
            </div>
          )}

          <div className="space-y-4">
            <div className="border-l-2 border-[var(--voc-ink)] pl-3">
              <p className="mono-label">Nhận xét</p>
              <p className="mt-1.5 text-[12.5px] leading-6 text-[var(--voc-ink-2)]">{buildGrammarRemark(grammar)}</p>
            </div>
            <div className="border-l-2 border-[var(--voc-accent)] pl-3">
              <p className="mono-label">Thì mạnh nhất</p>
              <p className="mt-1.5 text-[12.5px] leading-6 text-[var(--voc-ink-2)]">
                {topGrammarTense
                  ? `${topGrammarTense.tenseName} — chính xác trung bình ${topGrammarTense.averageAccuracy}%.`
                  : 'Chưa đủ dữ liệu để xếp hạng.'}
              </p>
            </div>
          </div>
        </div>
      </SectionPanel>
      )}

      {hasAnyData && <p className="page-section mono-label">Số liệu cập nhật sau mỗi phiên học.</p>}
    </MainLayout>
  )
}
