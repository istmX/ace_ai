import { auth } from '@clerk/nextjs/server'
import { InterviewStatus, InterviewType, Speaker } from '@/src/generated/prisma/client'
import { interviewGraph } from '@/agent/interviewer/graph'
import type { ExtractedResumeData } from '@/components/dashboard/practice/extracted-resume-view'
import { consumeUserCredits } from '@/lib/credits'
import { prisma } from '@/lib/db'
import { checkPlanRateLimit, CREDIT_COSTS } from '@/lib/rate-limiter'
import {
  handleUserRouteError,
  isSameOrigin,
  jsonError,
  noStoreHeaders,
  syncAuthenticatedUser,
} from '@/lib/user'

function buildTopicQueue(structured: ExtractedResumeData | null, targetRole?: string | null): string[] {
  const topics = new Set<string>()
  if (targetRole?.trim()) topics.add(targetRole.trim())

  if (structured) {
    for (const project of structured.projects ?? []) {
      if (project.name) topics.add(`Project: ${project.name}`)
    }
    for (const exp of structured.experience ?? []) {
      if (exp.role && exp.company) topics.add(`${exp.role} at ${exp.company}`)
    }
    for (const skill of (structured.skills ?? []).slice(0, 5)) {
      if (skill) topics.add(skill)
    }
  }

  if (topics.size === 0) {
    topics.add('Core engineering background')
  }

  return Array.from(topics)
}

export async function GET() {
  try {
    const { isAuthenticated, userId } = await auth()
    if (!isAuthenticated || !userId) return jsonError('Unauthorized', 401)

    const user = await prisma.user.findUnique({
      where: { clerkId: userId },
      select: { id: true, plan: true },
    })
    if (!user) return jsonError('User not found', 404)

    const limit = await checkPlanRateLimit('interview', user.plan, userId)
    if (!limit.allowed) return limit.response

    const rawInterviews = await prisma.interview.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        type: true,
        targetRole: true,
        status: true,
        overallScore: true,
        totalQuestions: true,
        correctAnswersCount: true,
        createdAt: true,
        completedAt: true,
        turns: {
          where: { isCorrect: true },
          orderBy: { turnIndex: 'desc' },
          take: 1,
          select: {
            transcript: true,
            turnFeedback: true,
          },
        },
      },
    })

    const interviews = rawInterviews.map(({ turns, ...rest }) => ({
      ...rest,
      strongestAnswer: turns[0]
        ? {
            excerpt: turns[0].transcript.slice(0, 140),
            feedback: turns[0].turnFeedback ?? 'Strong, accurate technical response.',
          }
        : null,
    }))

    return Response.json({ interviews }, { headers: noStoreHeaders })
  } catch (error) {
    return handleUserRouteError(error, 'fetch interviews')
  }
}

export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) return jsonError('Forbidden', 403)

    const { isAuthenticated, userId } = await auth()
    if (!isAuthenticated || !userId) return jsonError('Unauthorized', 401)

    let dbUser = await prisma.user.findUnique({
      where: { clerkId: userId },
      select: { id: true, plan: true },
    })
    if (!dbUser) {
      const synced = await syncAuthenticatedUser()
      if (!synced.ok) return synced.response
      dbUser = { id: synced.user.id, plan: synced.user.plan }
    }

    const limit = await checkPlanRateLimit('interview', dbUser.plan, userId)
    if (!limit.allowed) return limit.response

    const body = (await request.json().catch(() => null)) as {
      resumeId?: string
      targetRole?: string
      type?: InterviewType
      jobDesc?: string
      customInstructions?: string
    } | null

    if (!body?.resumeId) {
      return jsonError('resumeId is required', 400)
    }

    const resume = await prisma.resume.findFirst({
      where: { id: body.resumeId, userId: dbUser.id },
      select: { id: true, structuredJson: true },
    })
    if (!resume) {
      return jsonError('Resume not found', 404)
    }

    const creditResult = await consumeUserCredits(dbUser.id, CREDIT_COSTS.INTERVIEW_START)
    if (!creditResult.ok) {
      return jsonError('Insufficient credits to start an interview', 402)
    }

    const topicQueue = buildTopicQueue(
      resume.structuredJson as ExtractedResumeData | null,
      body.targetRole,
    )

    const interview = await prisma.interview.create({
      data: {
        userId: dbUser.id,
        resumeId: resume.id,
        type: body.type ?? InterviewType.RESUME_BASED,
        targetRole: body.targetRole?.trim() || null,
        jobDesc: body.jobDesc?.trim() || null,
        customInstructions: body.customInstructions?.trim() || null,
        status: InterviewStatus.IN_PROGRESS,
        totalQuestions: 1,
      },
    })

    const graphResult = await interviewGraph.invoke({
      interviewId: interview.id,
      resumeId: resume.id,
      targetRole: interview.targetRole ?? 'Software Engineer',
      turnIndex: 0,
      maxTurns: 8,
      followUpDepth: 0,
      empathyMode: false,
      shouldEnd: false,
      currentTopic: topicQueue[0] ?? 'Background',
      topicQueue,
      followUpStack: [],
      askedQuestionHashes: [],
      retrievedChunks: [],
      lastEvaluation: null,
      aiReply: '',
      finalReport: null,
      messages: [],
    })

    const openingTurn = await prisma.interviewTurn.create({
      data: {
        interviewId: interview.id,
        turnIndex: 0,
        speaker: Speaker.AI,
        transcript: graphResult.aiReply,
      },
    })

    return Response.json(
      {
        interview,
        openingTurn,
        creditsBalance: creditResult.creditsBalance,
      },
      { status: 201, headers: noStoreHeaders },
    )
  } catch (error) {
    return handleUserRouteError(error, 'create interview')
  }
}
