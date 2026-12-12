import { getElevenLabsClient } from '@/agent/voice/client'
import { stripFillerWords } from '@/lib/speech-buffer'

export async function transcribeAudio(audio: File | Blob): Promise<{ text: string }> {
  const client = getElevenLabsClient()

  const result = await client.speechToText.convert({
    file: audio,
    modelId: 'scribe_v3',
    languageCode: 'en',
  })

  const rawText = 'text' in result && typeof result.text === 'string'
    ? result.text.trim()
    : ''

  return { text: stripFillerWords(rawText) }
}
