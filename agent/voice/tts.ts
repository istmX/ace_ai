import {
  DEFAULT_INTERVIEW_VOICE_ID,
  getElevenLabsClient,
} from '@/agent/voice/client'

type SynthesizeOptions = {
  voiceId?: string
  modelId?: 'eleven_flash_v2_5' | 'eleven_v4'
}


export async function synthesizeSpeech(
  text: string,
  options: SynthesizeOptions = {},
): Promise<ReadableStream<Uint8Array>> {
  const trimmed = text.trim()
  if (!trimmed) {
    throw new Error('Text is required for speech synthesis')
  }

  const client = getElevenLabsClient()
  const voiceId = options.voiceId || DEFAULT_INTERVIEW_VOICE_ID

  return client.textToSpeech.convert(voiceId, {
    text: trimmed,
    modelId: options.modelId ?? 'eleven_flash_v2_5',
    outputFormat: 'mp3_44100_128',
  })
}
