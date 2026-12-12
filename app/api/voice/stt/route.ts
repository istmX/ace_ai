import { auth } from '@clerk/nextjs/server'
import { transcribeAudio } from '@/agent/voice/stt'
import { checkRateLimit, userRateLimiter } from '@/lib/rate-limiter'
import {
  handleUserRouteError,
  isSameOrigin,
  jsonError,
  noStoreHeaders,
} from '@/lib/user'

const MAX_AUDIO_BYTES = 15 * 1024 * 1024

export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) return jsonError('Forbidden', 403)

    const { isAuthenticated, userId } = await auth()
    if (!isAuthenticated || !userId) return jsonError('Unauthorized', 401)

    const limit = await checkRateLimit(userRateLimiter, userId)
    if (!limit.allowed) return limit.response

    const formData = await request.formData().catch(() => null)
    const audio = formData?.get('audio')
    if (!(audio instanceof Blob)) {
      return jsonError('audio file is required', 400)
    }

    if (audio.size === 0 || audio.size > MAX_AUDIO_BYTES) {
      return jsonError('audio must be between 1 byte and 15 MB', 400)
    }

    const rawLang = formData?.get('language')
    const language = rawLang === 'hinglish' ? 'hinglish' : 'english'

    const result = await transcribeAudio(audio, language)
    return Response.json(result, { headers: noStoreHeaders })
  } catch (error) {
    return handleUserRouteError(error, 'transcribe audio')
  }
}
