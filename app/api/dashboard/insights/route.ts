import { auth } from '@clerk/nextjs/server'
import { InterviewStatus, Speaker } from '@/src/generated/prisma/client'
import { prisma } from '@/lib/db'
import { checkRateLimit, userRateLimiter } from '@/lib/rate-limiter'
import {
  handleUserRouteError,
  jsonError,
  noStoreHeaders,
  syncAuthenticatedUser,
} from '@/lib/user'

export async function GET() {
  try {
    const { isAuthenticated, userId } = await auth()
    if (!isAuthenticated || !userId) return jsonError('Unauthorized', 401)

    const limit = await checkRateLimit(userRateLimiter, userId)
    if (!limit.allowed) return limit.response

    let dbUserId = (
      await prisma.user.findUnique({
        where: { clerkId: userId },
        select: { id: true },
      })
    )?.id

    if (!dbUserId) {
      const synced = await syncAuthenticatedUser()
      if (!synced.ok) return synced.response
      dbUserId = synced.user.id
    }

    const [interviews, resumeCount] = await Promise.all([
      prisma.interview.findMany({
        where: { userId: dbUserId },
        orderBy: { createdAt: 'desc' },
        take: 20,
        include: {
          turns: {
            orderBy: { turnIndex: 'asc' },
            select: {
              id: true,
              speaker: true,
              transcript: true,
              turnFeedback: true,
              isCorrect: true,
            },
          },
        },
      }),
      prisma.resume.count({ where: { userId: dbUserId } }),
    ])

    const completedWithScore = interviews.filter(
      (i) => i.status === InterviewStatus.COMPLETED && typeof i.overallScore === 'number',
    )

    const latestScore = completedWithScore[0]?.overallScore ?? null
    const previousScore = completedWithScore[1]?.overallScore ?? null
    const scoreDelta =
      latestScore !== null && previousScore !== null ? latestScore - previousScore : null

    let scoreSum = 0
    let totalQuestions = 0
    let correctAnswers = 0
    const typeTotals = new Map<string, { sum: number; count: number }>()

    for (const item of interviews) {
      totalQuestions += item.totalQuestions
      correctAnswers += item.correctAnswersCount
      if (typeof item.overallScore === 'number') {
        scoreSum += item.overallScore
        const entry = typeTotals.get(item.type) ?? { sum: 0, count: 0 }
        entry.sum += item.overallScore
        entry.count += 1
        typeTotals.set(item.type, entry)
      }
    }

    const averageScore =
      completedWithScore.length > 0
        ? Math.round(scoreSum / completedWithScore.length)
        : null

    const scoreHistory = [...completedWithScore]
      .reverse()
      .map((item, idx) => ({
        label: `#${idx + 1}`,
        score: item.overallScore ?? 0,
        role: item.targetRole || 'Interview',
        date: item.createdAt.toISOString(),
      }))

    const typeBreakdown = Array.from(typeTotals.entries()).map(([type, stats]) => ({
      type: type.replace(/_/g, ' '),
      avgScore: Math.round(stats.sum / stats.count),
      count: stats.count,
    }))

    const latest = interviews[0] ?? null
    const latestInsights = latest
      ? {
          id: latest.id,
          targetRole: latest.targetRole || 'Software Engineer',
          type: latest.type,
          status: latest.status,
          overallScore: latest.overallScore,
          strengths: latest.strengths,
          areasOfImprovement: latest.areasOfImprovement,
          createdAt: latest.createdAt.toISOString(),
        }
      : null

    const transcripts = interviews
      .filter((i) => i.turns.length > 0)
      .map((i) => ({
        id: i.id,
        title: `${i.targetRole || 'Practice Interview'} · ${i.type.replace(/_/g, ' ')}`,
        date: i.createdAt.toISOString(),
        turns: i.turns.map((t) => ({
          id: t.id,
          speaker: t.speaker === Speaker.AI ? ('Ace (Sarah)' as const) : ('You' as const),
          text: t.transcript,
          feedback: t.turnFeedback ?? undefined,
          isCorrect: t.isCorrect,
        })),
      }))

    return Response.json(
      {
        summary: {
          totalInterviews: interviews.length,
          completedInterviews: completedWithScore.length,
          resumeCount,
          latestScore,
          scoreDelta,
          averageScore,
          totalQuestions,
          correctAnswers,
        },
        scoreHistory,
        typeBreakdown,
        latestInsights,
        transcripts,
      },
      { headers: noStoreHeaders },
    )
  } catch (error) {
    return handleUserRouteError(error, 'fetch dashboard insights')
  }
}
