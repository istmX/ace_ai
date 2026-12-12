import { Ratelimit } from '@upstash/ratelimit'
import { PlanTier } from '@/src/generated/prisma/client'
import { redis } from '@/lib/cache'

export const authRateLimiter = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(10, '1 m'),
      analytics: true,
      prefix: 'ace:ratelimit:auth',
    })
  : null

export const userRateLimiter = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(30, '1 m'),
      analytics: true,
      prefix: 'ace:ratelimit:user',
    })
  : null

export const resumeUploadRateLimiter = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(5, '1 m'),
      analytics: true,
      prefix: 'ace:ratelimit:resume:free',
    })
  : null

const proResumeUploadRateLimiter = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(20, '1 m'),
      analytics: true,
      prefix: 'ace:ratelimit:resume:pro',
    })
  : null

const freeInterviewTurnRateLimiter = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(12, '1 m'),
      analytics: true,
      prefix: 'ace:ratelimit:interview:free',
    })
  : null

const proInterviewTurnRateLimiter = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(45, '1 m'),
      analytics: true,
      prefix: 'ace:ratelimit:interview:pro',
    })
  : null

export const CREDIT_COSTS = {
  RESUME_PROCESS: 25,
  INTERVIEW_START: 20,
  INTERVIEW_TURN: 10,
} as const

type RateLimitResult =
  | { allowed: true }
  | { allowed: false; response: Response }

/**
 * Checks an Upstash sliding-window rate limit for a given identifier (e.g. Clerk userId).
 * Returns a ready-to-send 429 Response with standard rate-limit headers when exceeded.
 */
export async function checkRateLimit(
  limiter: Ratelimit | null,
  identifier: string,
): Promise<RateLimitResult> {
  if (!limiter) return { allowed: true }

  try {
    const { success, limit, remaining, reset } = await limiter.limit(identifier)
    if (success) return { allowed: true }

    const retryAfterSeconds = Math.max(1, Math.ceil((reset - Date.now()) / 1000))

    return {
      allowed: false,
      response: Response.json(
        { error: 'Too many requests. Please try again shortly.' },
        {
          status: 429,
          headers: {
            'Cache-Control': 'no-store',
            'Retry-After': String(retryAfterSeconds),
            'X-RateLimit-Limit': String(limit),
            'X-RateLimit-Remaining': String(remaining),
            'X-RateLimit-Reset': String(reset),
          },
        },
      ),
    }
  } catch (error) {
    console.error('Rate limiter check failed, allowing request', {
      errorName: error instanceof Error ? error.name : 'UnknownError',
    })
    return { allowed: true }
  }
}

export async function checkPlanRateLimit(
  scope: 'resume' | 'interview',
  plan: PlanTier,
  userId: string,
): Promise<RateLimitResult> {
  const limiter =
    scope === 'resume'
      ? plan === PlanTier.PRO
        ? proResumeUploadRateLimiter
        : resumeUploadRateLimiter
      : plan === PlanTier.PRO
        ? proInterviewTurnRateLimiter
        : freeInterviewTurnRateLimiter

  return checkRateLimit(limiter, userId)
}
