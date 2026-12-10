export type WritingTaskType = 'task1_academic' | 'task1_general' | 'task2'
export type WritingScoringStatus = 'scored' | 'scoring_unavailable'
export type WritingPromptSource = 'preset' | 'ai' | 'preset_fallback'
export type WritingVisualType = 'table' | 'line_chart' | 'bar_chart' | 'pie_chart' | 'process' | 'map'

export interface WritingChartSeries {
  name: string
  values: number[]
}

/** table / line_chart / bar_chart: one shared set of x-axis categories (or table row labels) with one or more series plotted against them. */
export interface WritingChartVisualData {
  kind: 'chart'
  categories: string[]
  series: WritingChartSeries[]
  unit: string | null
}

export interface WritingPieSlice {
  label: string
  value: number
}

export interface WritingPieGroup {
  label: string
  slices: WritingPieSlice[]
}

/** pie_chart: one or more independent pie breakdowns (e.g. the common "same categories, two points in time" pair of pies). */
export interface WritingPieVisualData {
  kind: 'pie'
  groups: WritingPieGroup[]
  unit: string | null
}

export interface WritingProcessVisualData {
  kind: 'process'
  steps: string[]
}

export interface WritingMapPanel {
  label: string
  features: string[]
}

/** map: a simplified before/after (or location A/B) comparison of labelled features, rendered as two panels rather than an actual drawn map. */
export interface WritingMapVisualData {
  kind: 'map'
  panels: WritingMapPanel[]
}

export type WritingVisualData =
  | WritingChartVisualData
  | WritingPieVisualData
  | WritingProcessVisualData
  | WritingMapVisualData

export interface WritingPrompt {
  id: string
  taskType: WritingTaskType
  topic: string
  source: WritingPromptSource
  title: string
  instructions: string
  dataText: string | null
  visualType: WritingVisualType | null
  visualData: WritingVisualData | null
  minWords: number
  suggestedMinutes: number
}

export interface RubricCriterionResult {
  band: number | null
  confidence: number | null
  evidence: string[]
}

export interface WritingScoreResult {
  rubricVersion: string
  modelVersion: string
  promptVersion: string
  taskResponse: RubricCriterionResult
  coherenceCohesion: RubricCriterionResult
  lexicalResource: RubricCriterionResult
  grammaticalRangeAccuracy: RubricCriterionResult
  overall: number | null
  status: WritingScoringStatus
  strengths: string[]
  improvements: string[]
  suggestedRewrite: string
  generatedAtUtc: string
}

export interface WritingSubmission {
  submissionId: string
  taskType: WritingTaskType
  promptId: string
  promptTitle: string
  promptTopic: string
  promptText: string
  promptDataText: string | null
  promptVisualType: WritingVisualType | null
  promptVisualData: WritingVisualData | null
  promptSource: WritingPromptSource
  essayText: string
  wordCount: number
  minWords: number
  suggestedMinutes: number
  result: WritingScoreResult
  createdAtUtc: string
}

export interface WritingSubmissionSummary {
  submissionId: string
  taskType: WritingTaskType
  promptId: string
  promptTitle: string
  promptTopic: string
  promptSource: WritingPromptSource
  wordCount: number
  overall: number | null
  status: WritingScoringStatus
  createdAtUtc: string
}
