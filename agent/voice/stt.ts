import { getElevenLabsClient } from '@/agent/voice/client'
import type { InterviewLanguage } from '@/lib/constants'
import { stripFillerWords } from '@/lib/speech-buffer'

const GROQ_TRANSCRIBE_URL = 'https://api.groq.com/openai/v1/audio/transcriptions'
const HINGLISH_WHISPER_PROMPT =
  'Transcribe spoken Hinglish and English accurately in Roman/Latin script only. Do not use Devanagari script. Keep English technical terms and Romanized Hindi words natural.'

async function transcribeWithGroqWhisper(
  audio: File | Blob,
  language: InterviewLanguage,
): Promise<string | null> {
  const groqKey = process.env.GROQ_API_KEY
  if (!groqKey) return null

  const formData = new FormData()
  formData.append('file', audio, audio instanceof File ? audio.name : 'speech.webm')
  formData.append('model', 'whisper-large-v3-turbo')
  formData.append(
    'prompt',
    language === 'hinglish'
      ? HINGLISH_WHISPER_PROMPT
      : 'Transcribe technical interview English clearly.',
  )
  formData.append('response_format', 'json')

  const response = await fetch(GROQ_TRANSCRIBE_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${groqKey}` },
    body: formData,
  })

  if (!response.ok) return null
  const data = (await response.json().catch(() => null)) as { text?: string } | null
  return data?.text?.trim() ?? null
}

export async function transcribeAudio(
  audio: File | Blob,
  language: InterviewLanguage = 'english',
): Promise<{ text: string }> {
  if (language === 'hinglish') {
    const groqText = await transcribeWithGroqWhisper(audio, 'hinglish').catch(() => null)
    if (groqText) {
      return { text: stripFillerWords(groqText) }
    }
  }

  const client = getElevenLabsClient()
  const result = await client.speechToText.convert({
    file: audio,
    modelId: 'scribe_v3',
    languageCode: 'en',
  })

  const rawText =
    'text' in result && typeof result.text === 'string' ? result.text.trim() : ''

  return { text: stripFillerWords(rawText) }
}
