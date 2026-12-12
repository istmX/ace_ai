import type { BaseMessage } from '@langchain/core/messages'
import { Annotation } from '@langchain/langgraph'

export type TurnEvaluation = {
  isCorrect: boolean
  empathyNeeded: boolean
  needsFollowUp: boolean
  followUpAngle: string
  expectedAnswer: string
  strongPoint: string
  feedback: string
}

export type InterviewFinalReport = {
  overallScore: number
  strengths: string[]
  areasOfImprovement: string[]
  topicSummary: string
}

export const InterviewState = Annotation.Root({
  interviewId: Annotation<string>,
  resumeId: Annotation<string>,
  targetRole: Annotation<string>,
  turnIndex: Annotation<number>,
  maxTurns: Annotation<number>,
  followUpDepth: Annotation<number>,
  empathyMode: Annotation<boolean>,
  shouldEnd: Annotation<boolean>,
  currentTopic: Annotation<string>,
  topicQueue: Annotation<string[]>({
    reducer: (_left, right) => right,
    default: () => [],
  }),
  followUpStack: Annotation<string[]>({
    reducer: (_left, right) => right,
    default: () => [],
  }),
  askedQuestionHashes: Annotation<string[]>({
    reducer: (left, right) => Array.from(new Set([...left, ...right])),
    default: () => [],
  }),
  retrievedChunks: Annotation<string[]>({
    reducer: (_left, right) => right,
    default: () => [],
  }),
  lastEvaluation: Annotation<TurnEvaluation | null>({
    reducer: (_left, right) => right,
    default: () => null,
  }),
  aiReply: Annotation<string>({
    reducer: (_left, right) => right,
    default: () => '',
  }),
  finalReport: Annotation<InterviewFinalReport | null>({
    reducer: (_left, right) => right,
    default: () => null,
  }),
  messages: Annotation<BaseMessage[]>({
    reducer: (left, right) => left.concat(right),
    default: () => [],
  }),
})

export type InterviewGraphState = typeof InterviewState.State
