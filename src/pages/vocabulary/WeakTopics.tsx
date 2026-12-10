import { useEffect, useState } from 'react'
import { analyticsApi } from '../../api/analyticsApi'

interface WeakBandEntry {
  band: string
  mastery: number
}

// NOTE: /api/analytics/mastery currently returns { averageMastery, timeseries },
// not a per-band breakdown - AnalyticsController has no such endpoint yet. This
// component was written expecting an optional `bands` array; until the backend
// adds real per-band mastery, `weak` below will always be empty.
interface MasteryResponse {
  bands?: WeakBandEntry[]
}

export default function WeakTopics() {
  const [mastery, setMastery] = useState<MasteryResponse | null>(null)

  useEffect(() => {
    void (async () => {
      try {
        const m = await analyticsApi.getMastery()
        setMastery(m)
      } catch {
        // bỏ qua
      }
    })()
  }, [])

  if (!mastery) return <div style={{ padding: 20 }}>Đang tải...</div>

  // Tạm coi các band có mức mastery thấp là chủ đề yếu
  const weak = (mastery.bands ?? []).filter((b) => b.mastery < 0.5)

  return (
    <div style={{ padding: 20 }}>
      <h2>Chủ đề yếu (suy ra từ mastery)</h2>
      {weak.length === 0 ? (
        <div>Chưa phát hiện band yếu nào.</div>
      ) : (
        <ul>
          {weak.map((b) => (
            <li key={b.band}>{b.band} - mastery: {(b.mastery * 100).toFixed(0)}%</li>
          ))}
        </ul>
      )}
    </div>
  )
}
