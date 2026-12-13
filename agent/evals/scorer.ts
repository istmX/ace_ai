import type { InterviewEvalCase } from '@/agent/evals/datasets'

export type EvalCheckResult = {
  id: string
  name: string
  passed: boolean
  score: number
  latencyMs: number
  failures: string[]
  outputPreview: string
}

const DEVANAGARI_REGEX = /[\u0900-\u097F]/
const MARKDOWN_REGEX = /(^|\n)\s*[-*#]\s|\*\*|```/
const REPEAT_GREETING_REGEX =
  /\b(thanks for joining|thanks for applying|introduce yourself|share (?:a )?(?:quick|brief) overview of your background)\b/i
const HOLLOW_PRAISE_REGEX = /^(nice|great|awesome|amazing|excellent|impressive)[!.,\s]/i
const EMPATHY_REGEX =
  /\b(no worries|totally fine|that's okay|all good|koi baat nahi|bilkul normal|fair enough|let's move|switch gears|next dekhte)\b/i

export function scoreInterviewTurnOutput(
  testCase: InterviewEvalCase,
  output: string,
  latencyMs: number,
): EvalCheckResult {
  const failures: string[] = []
  let score = 100
  const trimmed = output.trim()

  if (!trimmed) {
    return {
      id: testCase.id,
      name: testCase.name,
      passed: false,
      score: 0,
      latencyMs,
      failures: ['Empty model output'],
      outputPreview: '',
    }
  }

  const sentences = trimmed
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter(Boolean)
  if (sentences.length > testCase.expectations.maxSentences) {
    score -= 15
    failures.push(
      `Too verbose: ${sentences.length} sentences (max ${testCase.expectations.maxSentences})`,
    )
  }

  const questionMarks = (trimmed.match(/\?/g) ?? []).length
  if (questionMarks > testCase.expectations.maxQuestionMarks) {
    score -= 20
    failures.push(
      `Stacked questions: ${questionMarks} question marks (max ${testCase.expectations.maxQuestionMarks})`,
    )
  }

  if (testCase.expectations.forbidMarkdown && MARKDOWN_REGEX.test(trimmed)) {
    score -= 20
    failures.push('Contains markdown/bullet formatting unsuitable for TTS')
  }

  if (testCase.expectations.forbidDevanagari && DEVANAGARI_REGEX.test(trimmed)) {
    score -= 30
    failures.push('Contains Devanagari script instead of Romanized text')
  }

  if (testCase.expectations.forbidRepeatGreeting && REPEAT_GREETING_REGEX.test(trimmed)) {
    score -= 35
    failures.push('Repeated opening greeting or intro request after Turn 0')
  }

  if (
    testCase.expectations.forbidHollowPraiseOnShortAnswer &&
    HOLLOW_PRAISE_REGEX.test(trimmed)
  ) {
    score -= 25
    failures.push('Gave hollow praise ("Nice"/"Great") to a 1-word answer')
  }

  if (testCase.expectations.requireEmpathyAndPivot) {
    if (!EMPATHY_REGEX.test(trimmed)) {
      score -= 25
      failures.push('Missing warm empathy/reassurance phrase after "I don\'t know"')
    }
    const lower = trimmed.toLowerCase()
    for (const forbidden of testCase.expectations.requireEmpathyAndPivot.forbiddenTopicWords) {
      if (lower.includes(forbidden.toLowerCase())) {
        score -= 30
        failures.push(`Failed to pivot away from forbidden topic word "${forbidden}"`)
      }
    }
  }

  const finalScore = Math.max(0, score)
  return {
    id: testCase.id,
    name: testCase.name,
    passed: failures.length === 0 && finalScore >= 75,
    score: finalScore,
    latencyMs,
    failures,
    outputPreview: trimmed.slice(0, 140),
  }
}
