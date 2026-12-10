import { ArrowRight } from 'lucide-react'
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
import { Line, Bar, Pie } from 'react-chartjs-2'
import type {
  WritingChartVisualData,
  WritingMapVisualData,
  WritingPieVisualData,
  WritingProcessVisualData,
  WritingVisualData,
  WritingVisualType,
} from '../../../types/writing'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, ArcElement, Tooltip, Legend)

// This app has no cartography/chart-image generation tool, so Task 1 data
// (invented by AI or hand-written presets) is structured JSON, not a real
// image. Line/bar/pie render as real charts via chart.js; process renders as
// a step flow; map renders as a simplified before/after feature comparison
// rather than an actual drawn map - the honest substitute given the data is
// just labelled text, not geometry.
const PALETTE = ['#c51e3a', '#2f6fed', '#1f9d55', '#e08e0b', '#7c3aed', '#0891b2']
const AXIS_COLOR = '#8a8a8a'
const GRID_COLOR = 'rgba(120, 120, 120, 0.15)'

function TableVisual({ data }: { data: WritingChartVisualData }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[420px] border-collapse text-sm">
        <thead>
          <tr>
            <th className="border-b border-[var(--voc-border)] px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-[var(--voc-text-soft)]">
              &nbsp;
            </th>
            {data.series.map((series) => (
              <th
                key={series.name}
                className="border-b border-[var(--voc-border)] px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-[var(--voc-text-soft)]"
              >
                {series.name}
                {data.unit ? ` (${data.unit})` : ''}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.categories.map((category, rowIndex) => (
            <tr key={category} className="odd:bg-[var(--voc-panel-muted)]">
              <td className="px-3 py-2 font-semibold text-[var(--voc-text)]">{category}</td>
              {data.series.map((series) => (
                <td key={series.name} className="px-3 py-2 text-[var(--voc-text-soft)]">
                  {series.values[rowIndex]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function LineBarVisual({
  data,
  visualType,
}: {
  data: WritingChartVisualData
  visualType: 'line_chart' | 'bar_chart'
}) {
  const unit = data.unit ? ` ${data.unit}` : ''
  const isLine = visualType === 'line_chart'

  const chartData = {
    labels: data.categories,
    datasets: data.series.map((series, index) => {
      const color = PALETTE[index % PALETTE.length]
      return {
        label: series.name,
        data: series.values,
        borderColor: color,
        backgroundColor: isLine ? `${color}22` : color,
        borderWidth: isLine ? 3 : 0,
        fill: isLine,
        tension: 0.35,
        borderRadius: isLine ? undefined : 6,
        pointRadius: isLine ? 4 : undefined,
        pointBackgroundColor: isLine ? color : undefined,
      }
    }),
  }

  const options: ChartOptions<'line' | 'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: data.series.length > 1, labels: { color: AXIS_COLOR, boxWidth: 12 } },
      tooltip: {
        callbacks: {
          label: (ctx) => `${ctx.dataset.label}: ${ctx.formattedValue}${unit}`,
        },
      },
    },
    scales: {
      x: { ticks: { color: AXIS_COLOR }, grid: { display: false } },
      y: { beginAtZero: true, ticks: { color: AXIS_COLOR }, grid: { color: GRID_COLOR } },
    },
  }

  return (
    <div style={{ height: 260 }}>
      {isLine ? (
        <Line data={chartData} options={options as ChartOptions<'line'>} />
      ) : (
        <Bar data={chartData} options={options as ChartOptions<'bar'>} />
      )}
    </div>
  )
}

function PieVisual({ data }: { data: WritingPieVisualData }) {
  const unit = data.unit ?? ''
  return (
    <div className={`grid gap-5 ${data.groups.length > 1 ? 'sm:grid-cols-2' : ''}`}>
      {data.groups.map((group) => {
        const chartData = {
          labels: group.slices.map((slice) => slice.label),
          datasets: [
            {
              data: group.slices.map((slice) => slice.value),
              backgroundColor: group.slices.map((_, index) => PALETTE[index % PALETTE.length]),
              borderWidth: 0,
            },
          ],
        }
        const options: ChartOptions<'pie'> = {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'bottom', labels: { color: AXIS_COLOR, boxWidth: 10, font: { size: 11 } } },
            tooltip: { callbacks: { label: (ctx) => `${ctx.label}: ${ctx.formattedValue}${unit}` } },
          },
        }
        return (
          <div key={group.label}>
            <p className="mb-2 text-center text-xs font-semibold uppercase tracking-wide text-[var(--voc-text-soft)]">
              {group.label}
            </p>
            <div style={{ height: 220 }}>
              <Pie data={chartData} options={options} />
            </div>
          </div>
        )
      })}
    </div>
  )
}

function ProcessVisual({ data }: { data: WritingProcessVisualData }) {
  return (
    <div className="flex flex-wrap items-stretch gap-2">
      {data.steps.map((step, index) => (
        <div key={index} className="flex items-center gap-2">
          <div className="flex w-[150px] flex-col items-center gap-1.5 rounded-2xl border border-[var(--voc-border)] bg-[var(--voc-panel-muted)] px-3 py-3 text-center">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--voc-accent)] text-xs font-bold text-white">
              {index + 1}
            </span>
            <span className="text-xs leading-5 text-[var(--voc-text)]">{step}</span>
          </div>
          {index < data.steps.length - 1 && (
            <ArrowRight size={16} className="shrink-0 text-[var(--voc-text-soft)]" aria-hidden="true" />
          )}
        </div>
      ))}
    </div>
  )
}

function MapVisual({ data }: { data: WritingMapVisualData }) {
  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2">
        {data.panels.map((panel) => (
          <div key={panel.label} className="rounded-2xl border border-[var(--voc-border)] bg-[var(--voc-panel-muted)] p-4">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[var(--voc-accent)]">{panel.label}</p>
            <ul className="list-disc space-y-1 pl-5 text-xs leading-5 text-[var(--voc-text)]">
              {panel.features.map((feature, index) => (
                <li key={index}>{feature}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[10px] text-[var(--voc-text-soft)]">Sơ đồ minh hoạ đơn giản, không phải bản đồ chi tiết.</p>
    </div>
  )
}

export default function WritingVisualPanel({
  visualType,
  visualData,
  fallbackText,
}: {
  visualType: WritingVisualType | null
  visualData: WritingVisualData | null
  fallbackText: string | null
}) {
  if (!visualType || !visualData) {
    if (!fallbackText) return null
    return (
      <pre className="overflow-x-auto rounded-2xl bg-[var(--voc-panel-muted)] p-4 text-xs leading-6 text-[var(--voc-text)]">
        {fallbackText}
      </pre>
    )
  }

  return (
    <div className="rounded-2xl border border-[var(--voc-border)] bg-[var(--voc-panel)] p-4">
      {visualType === 'table' && <TableVisual data={visualData as WritingChartVisualData} />}
      {(visualType === 'line_chart' || visualType === 'bar_chart') && (
        <LineBarVisual data={visualData as WritingChartVisualData} visualType={visualType} />
      )}
      {visualType === 'pie_chart' && <PieVisual data={visualData as WritingPieVisualData} />}
      {visualType === 'process' && <ProcessVisual data={visualData as WritingProcessVisualData} />}
      {visualType === 'map' && <MapVisual data={visualData as WritingMapVisualData} />}
    </div>
  )
}
