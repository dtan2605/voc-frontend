import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { BookOpen, CheckCircle2, Flame, GraduationCap, Loader2, ShieldCheck, Sparkles } from 'lucide-react'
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
import { grammarApi } from '../../api/grammarApi'
import { learningApi } from '../../api/learningApi'
import type { LearningProgressResponse } from '../../types/learning'
import type { GrammarPracticeSummaryResponse } from '../../types/grammar'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, ArcElement, Tooltip, Legend)

// Matches the palette/axis convention already established in
// WritingVisualPanel.tsx - a fixed mid-gray reads fine on both the light and
// dark theme's panel backgrounds without needing to react to the theme.
const PALETTE = ['#c51e3a', '#2f6fed', '#1f9d55', '#e08e0b']
const AXIS_COLOR = '#8a8a8a'
const GRID_COLOR = 'rgba(120, 120, 120, 0.15)'

function StatCard({
  label,
  value,
  hint,
}: {
  label: string
  value: string
  hint: string
}) {
  return (
    <div className="rounded-[22px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-5 shadow-[0_12px_28px_var(--voc-shadow-soft)]">
      <p className="text-[11px] uppercase tracking-[0.22em] text-[var(--voc-text-soft)]">{label}</p>
      <p className="mt-3 text-3xl font-black text-[var(--voc-text)]" style={{ fontFamily: "'Montserrat', sans-serif" }}>
        {value}
      </p>
      <p className="mt-2 text-sm leading-6 text-[var(--voc-text-soft)]">{hint}</p>
    </div>
  )
}

function SectionPanel({
  icon,
  title,
  subtitle,
  children,
}: {
  icon: ReactNode
  title: string
  subtitle: string
  children: ReactNode
}) {
  return (
    <section className="rounded-[30px] border border-[var(--voc-border)] bg-[var(--voc-panel)] p-6 shadow-[0_18px_50px_var(--voc-shadow-soft)]">
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-[var(--voc-accent-soft)] px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--voc-accent)]">
            {icon}
            {title}
          </div>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--voc-text-soft)]">{subtitle}</p>
        </div>
      </div>
      {children}
    </section>
  )
}

function ChartCard({ title, height, children }: { title: string; height: number; children: ReactNode }) {
  return (
    <div className="rounded-[24px] border border-[var(--voc-border)] bg-[var(--voc-panel-muted)] p-5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--voc-text-soft)]">{title}</p>
      <div className="mt-4" style={{ height }}>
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
    return 'Chưa có phiên nào - bắt đầu để hệ thống ghi nhận dữ liệu.'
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
    return 'Chưa có phiên nào - hoàn thành một bài để xem thống kê.'
  }

  if (accuracy >= 80) {
    return `Chính xác trung bình ${accuracy}%, chuỗi ${streak} ngày. Duy trì nhịp này.`
  }

  if (accuracy >= 50) {
    return `${sessions} phiên đã làm. Tập trung vào các thì còn yếu.`
  }

  return `Độ chính xác còn thấp. Luyện ngắn nhưng thường xuyên để cải thiện.`
}

export default function AnalyticsDashboard() {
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
          borderWidth: 3,
          fill: true,
          tension: 0.35,
          pointRadius: 3,
          pointBackgroundColor: PALETTE[0],
        },
        {
          label: 'Câu ngữ pháp đã làm',
          data: (grammar?.dailyActivity ?? []).map((day) => day.questionCount),
          borderColor: PALETTE[1],
          backgroundColor: `${PALETTE[1]}22`,
          borderWidth: 3,
          fill: true,
          tension: 0.35,
          pointRadius: 3,
          pointBackgroundColor: PALETTE[1],
        },
      ],
    }
  }, [learning, grammar])

  const activityChartOptions: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { labels: { color: AXIS_COLOR, boxWidth: 12 } },
      tooltip: { mode: 'index', intersect: false },
    },
    interaction: { mode: 'index', intersect: false },
    scales: {
      x: { ticks: { color: AXIS_COLOR }, grid: { display: false } },
      y: { beginAtZero: true, ticks: { color: AXIS_COLOR, precision: 0 }, grid: { color: GRID_COLOR } },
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
          borderRadius: 6,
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
          borderRadius: 6,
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
      x: { ticks: { color: AXIS_COLOR }, grid: { display: false } },
      y: { beginAtZero: true, max: 100, ticks: { color: AXIS_COLOR }, grid: { color: GRID_COLOR } },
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
        backgroundColor: [PALETTE[2], PALETTE[3], 'rgba(140,140,140,0.35)'],
        borderWidth: 0,
      },
    ],
  }

  const masteryDoughnutOptions: ChartOptions<'doughnut'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'bottom', labels: { color: AXIS_COLOR, boxWidth: 10, font: { size: 11 } } },
    },
  }

  return (
    <div className="space-y-6">
      {isLoading && (
        <div className="flex items-center gap-3 rounded-[24px] border border-[var(--voc-border)] bg-[var(--voc-panel)] px-5 py-4 text-sm text-[var(--voc-text-soft)]">
          <Loader2 className="animate-spin" size={16} />
          Đang tải...
        </div>
      )}

      {hasActivityData && (
        <SectionPanel
          icon={<Sparkles size={14} />}
          title="Tiến độ 14 ngày gần đây"
          subtitle="Số lượng từ vựng ôn tập và câu hỏi ngữ pháp đã làm mỗi ngày - theo dõi để biết bạn có đang học đều hay không."
        >
          <div style={{ height: 260 }}>
            <Line data={activityChartData} options={activityChartOptions} />
          </div>
        </SectionPanel>
      )}

      <div className="grid gap-6">
        <SectionPanel
          icon={<BookOpen size={14} />}
          title="Learning / Session"
          subtitle="Phiên ôn tập, mức thành thạo và nhịp học gần đây."
        >
          <div className="grid gap-4 md:grid-cols-2">
            <StatCard
              label="Phiên học"
              value={String(learning?.overview.totalSessions ?? 0)}
              hint="Tổng số session từ vựng đã bắt đầu."
            />
            <StatCard
              label="Từ đã ôn"
              value={String(learning?.overview.totalReviews ?? 0)}
              hint="Tổng số lượt trả lời trong learning."
            />
            <StatCard
              label="Thành thạo"
              value={`${learning?.overview.averageMasteryScore ?? 0}%`}
              hint="Điểm thành thạo trung bình trên toàn bộ kho từ."
            />
            <StatCard
              label="Chuỗi tốt nhất"
              value={String(learning?.overview.bestAnswerStreak ?? 0)}
              hint="Số câu đúng liên tiếp cao nhất."
            />
          </div>

          {bandChartData.labels.length > 0 && (
            <div className="mt-5 grid gap-4 sm:grid-cols-[1.3fr_1fr]">
              <ChartCard title="Mức thành thạo theo band" height={220}>
                <Bar data={bandChartData} options={percentBarOptions(PALETTE[0])} />
              </ChartCard>
              {masteryBreakdown.total > 0 && (
                <ChartCard title="Phân bố kho từ" height={220}>
                  <Doughnut data={masteryDoughnutData} options={masteryDoughnutOptions} />
                </ChartCard>
              )}
            </div>
          )}

          <div className="mt-5 rounded-[24px] bg-[var(--voc-panel-muted)] p-5">
            <div className="flex items-center gap-2 text-[var(--voc-accent)]">
              <ShieldCheck size={16} />
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em]">Nhận xét</p>
            </div>
            <p className="mt-3 text-sm leading-7 text-[var(--voc-text-soft)]">
              {buildLearningRemark(learning)}
            </p>
          </div>

          <div className="mt-5 rounded-[24px] border border-[var(--voc-border)] bg-[var(--voc-panel-muted)] p-5">
            <div className="flex items-center gap-2 text-[var(--voc-accent)]">
              <Sparkles size={16} />
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em]">Điểm cần chú ý</p>
            </div>
            <p className="mt-3 text-sm leading-7 text-[var(--voc-text-soft)]">
              {topLearningFocus
                ? `Từ nên ưu tiên tiếp theo: ${topLearningFocus.word} - ${topLearningFocus.meaning}.`
                : 'Làm thêm phiên để nhận gợi ý từ còn yếu.'}
            </p>
          </div>
        </SectionPanel>

        <SectionPanel
          icon={<GraduationCap size={14} />}
          title="Grammar / Practice"
          subtitle="Phiên luyện ngữ pháp và độ chính xác gần đây."
        >
          <div className="grid gap-4 md:grid-cols-2">
            <StatCard
              label="Phiên grammar"
              value={String(grammar?.overview.totalSessions ?? 0)}
              hint="Tổng số bài grammar đã hoàn thành."
            />
            <StatCard
              label="Tổng câu"
              value={String(grammar?.overview.totalQuestions ?? 0)}
              hint="Tất cả câu hỏi grammar đã làm."
            />
            <StatCard
              label="Độ chính xác"
              value={`${grammar?.overview.averageAccuracy ?? 0}%`}
              hint="Tỉ lệ đúng trung bình trên toàn bộ grammar."
            />
            <StatCard
              label="Chuỗi hiện tại"
              value={String(grammar?.overview.currentStudyStreakDays ?? 0)}
              hint="Số ngày liên tiếp có phiên grammar."
            />
          </div>

          {tenseChartData.labels.length > 0 && (
            <div className="mt-5">
              <ChartCard title="Độ chính xác theo thì" height={240}>
                <Bar data={tenseChartData} options={percentBarOptions(PALETTE[1])} />
              </ChartCard>
            </div>
          )}

          <div className="mt-5 rounded-[24px] bg-[var(--voc-panel-muted)] p-5">
            <div className="flex items-center gap-2 text-[var(--voc-accent)]">
              <CheckCircle2 size={16} />
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em]">Nhận xét</p>
            </div>
            <p className="mt-3 text-sm leading-7 text-[var(--voc-text-soft)]">
              {buildGrammarRemark(grammar)}
            </p>
          </div>

          <div className="mt-5 rounded-[24px] border border-[var(--voc-border)] bg-[var(--voc-panel-muted)] p-5">
            <div className="flex items-center gap-2 text-[var(--voc-accent)]">
              <Flame size={16} />
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em]">Thì mạnh nhất</p>
            </div>
            <p className="mt-3 text-sm leading-7 text-[var(--voc-text-soft)]">
              {topGrammarTense
                ? `${topGrammarTense.tenseName} đang có độ chính xác trung bình ${topGrammarTense.averageAccuracy}%.`
                : 'Chưa đủ dữ liệu để xếp hạng.'}
            </p>
          </div>
        </SectionPanel>
      </div>
    </div>
  )
}
