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
//
// Series colours stay mid-tone so they read on both the light panel and the
// dark panel; the accent leads, everything else is supporting.
const PALETTE = ['#e23d16', '#3f6f9f', '#2f8f63', '#c08a2e', '#7d6aa8', '#3f8f97']
const AXIS_COLOR = '#857e73'
const GRID_COLOR = 'rgba(120, 120, 120, 0.16)'

function TableVisual({ data }: { data: WritingChartVisualData }) {
  return (
    <div className="table-wrap">
      <table className="table min-w-[420px]">
        <thead>
          <tr>
            <th>&nbsp;</th>
            {data.series.map((series) => (
              <th key={series.name}>
                {series.name}
                {data.unit ? ` (${data.unit})` : ''}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.categories.map((category, rowIndex) => (
            <tr key={category}>
              <td className="font-medium text-[var(--voc-ink)]">{category}</td>
              {data.series.map((series) => (
                <td key={series.name} className="text-[var(--voc-ink-2)]">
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
        borderWidth: isLine ? 2 : 0,
        fill: isLine,
        tension: 0.32,
        borderRadius: isLine ? undefined : 2,
        pointRadius: isLine ? 2 : undefined,
        pointBackgroundColor: isLine ? color : undefined,
      }
    }),
  }

  const options: ChartOptions<'line' | 'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: data.series.length > 1, labels: { color: AXIS_COLOR, boxWidth: 10, font: { size: 10 } } },
      tooltip: {
        callbacks: {
          label: (ctx) => `${ctx.dataset.label}: ${ctx.formattedValue}${unit}`,
        },
      },
    },
    scales: {
      x: { ticks: { color: AXIS_COLOR, font: { size: 10 } }, grid: { display: false } },
      y: { beginAtZero: true, ticks: { color: AXIS_COLOR, font: { size: 10 } }, grid: { color: GRID_COLOR } },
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
            legend: { position: 'bottom', labels: { color: AXIS_COLOR, boxWidth: 9, font: { size: 10 } } },
            tooltip: { callbacks: { label: (ctx) => `${ctx.label}: ${ctx.formattedValue}${unit}` } },
          },
        }
        return (
          <div key={group.label}>
            <p className="mono-label mb-2 text-center">{group.label}</p>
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
          <div className="flex w-[150px] flex-col items-center gap-1.5 border border-[var(--voc-line)] bg-[var(--voc-paper-2)] px-3 py-3 text-center">
            <span className="font-mono text-[10px] text-[var(--voc-accent)]">
              {String(index + 1).padStart(2, '0')}
            </span>
            <span className="text-[12px] leading-5 text-[var(--voc-ink)]">{step}</span>
          </div>
          {index < data.steps.length - 1 && (
            <ArrowRight size={14} className="shrink-0 text-[var(--voc-ink-3)]" aria-hidden="true" />
          )}
        </div>
      ))}
    </div>
  )
}

function MapVisual({ data }: { data: WritingMapVisualData }) {
  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2">
        {data.panels.map((panel) => (
          <div key={panel.label} className="border border-[var(--voc-line)] bg-[var(--voc-paper-2)] p-3.5">
            <p className="mono-label text-[var(--voc-accent)]">{panel.label}</p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[12px] leading-5 text-[var(--voc-ink-2)]">
              {panel.features.map((feature, index) => (
                <li key={index}>{feature}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[10.5px] text-[var(--voc-ink-3)]">Sơ đồ minh hoạ đơn giản, không phải bản đồ chi tiết.</p>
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
      <pre className="overflow-x-auto border border-[var(--voc-line)] bg-[var(--voc-paper-2)] p-3.5 font-mono text-[12px] leading-6 text-[var(--voc-ink)]">
        {fallbackText}
      </pre>
    )
  }

  return (
    <div className="border border-[var(--voc-line)] bg-[var(--voc-panel)] p-3.5">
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
