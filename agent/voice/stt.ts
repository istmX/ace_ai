import { getElevenLabsClient } from '@/agent/voice/client'


export async function transcribeAudio(audio: File | Blob): Promise<{ text: string }> {
  const client = getElevenLabsClient()

  const result = await client.speechToText.convert({
    file: audio,
    modelId: 'scribe_v3',
  })

  const text = 'text' in result && typeof result.text === 'string'
    ? result.text.trim()
    : ''

  return { text }
}
