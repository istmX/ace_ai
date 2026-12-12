import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js'

export const INTERVIEW_VOICES = {
  george: 'JBFqnCBsd6RMkjVDRZzb',
  sarah: 'EXAVITQu4vr4xnSDxMaL',
  daniel: 'onwK4e9ZLuTAKqWW03F9',
} as const

export const DEFAULT_INTERVIEW_VOICE_ID = INTERVIEW_VOICES.sarah

let cachedClient: ElevenLabsClient | null = null

export function getElevenLabsClient(): ElevenLabsClient {
  if (cachedClient) return cachedClient

  const apiKey =
    process.env.ELEVENLABS_API_KEY ?? process.env.eleven_lab_key__api_key

  if (!apiKey) {
    throw new Error('ELEVENLABS_API_KEY environment variable is not set')
  }

  cachedClient = new ElevenLabsClient({ apiKey })
  return cachedClient
}
