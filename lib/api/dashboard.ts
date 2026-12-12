import axios, { AxiosError } from 'axios'

export type InterviewRecord = {
  id: string
  type: string
  targetRole: string | null
  status: string
  overallScore: number | null
  totalQuestions: number
  correctAnswersCount: number
  createdAt: string
  completedAt: string | null
  strongestAnswer?: {
    excerpt: string
    feedback: string
  } | null
}

export type DashboardInsightsResponse = {
  summary: {
    totalInterviews: number
    completedInterviews: number
    resumeCount: number
    latestScore: number | null
    scoreDelta: number | null
    averageScore: number | null
    totalQuestions: number
    correctAnswers: number
  }
  scoreHistory: Array<{
    label: string
    score: number
    role: string
    date: string
  }>
  typeBreakdown: Array<{
    type: string
    avgScore: number
    count: number
  }>
  latestInsights: {
    id: string
    targetRole: string
    type: string
    status: string
    overallScore: number | null
    strengths: string[]
    areasOfImprovement: string[]
    createdAt: string
  } | null
  transcripts: Array<{
    id: string
    title: string
    date: string
    turns: Array<{
      id: string
      speaker: 'Ace (Sarah)' | 'You'
      text: string
      feedback?: string
      isCorrect?: boolean | null
    }>
  }>
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof AxiosError) {
    const data = error.response?.data as { error?: string } | undefined
    return data?.error ?? error.message ?? fallback
  }
  return error instanceof Error ? error.message : fallback
}

export async function fetchDashboardInsights(): Promise<DashboardInsightsResponse> {
  try {
    const { data } = await axios.get<DashboardInsightsResponse>('/api/dashboard/insights', {
      headers: { 'Cache-Control': 'no-store' },
    })
    return data
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to fetch dashboard insights'))
  }
}

export async function fetchUserInterviews(): Promise<InterviewRecord[]> {
  try {
    const { data } = await axios.get<{ interviews: InterviewRecord[] }>('/api/interviews', {
      headers: { 'Cache-Control': 'no-store' },
    })
    return data.interviews
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to fetch interviews'))
  }
}
