'use client'

import { useEffect, useRef, useState } from 'react'
import { CommitStrategy, useScribe } from '@elevenlabs/react'
import axios, { AxiosError } from 'axios'
import { IconMicrophone, IconPlayerStop, IconSend, IconVolume } from '@tabler/icons-react'
import type { EmbeddedSpeechChunk } from '@/agent/rag/speech-chunk'
import { Button } from '@/components/ui/button'
import { InlineIcon } from '@/components/ui/inline-icon'
import { SpeechChunkBuffer, stripFillerWords } from '@/lib/speech-buffer'
import { useActiveResume } from '@/store/resume-store'

const SILENCE_AUTO_SEND_MS = 3000

const VOICE_OPTIONS = [
  { id: 'EXAVITQu4vr4xnSDxMaL', label: 'Sarah (Female)' },
  { id: 'JBFqnCBsd6RMkjVDRZzb', label: 'George (Male)' },
  { id: 'onwK4e9ZLuTAKqWW03F9', label: 'Daniel (Male)' },
] as const

type ChatTurn = {
  role: 'user' | 'assistant'
  content: string
}

export function VoiceDemoCard() {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const chunkBufferRef = useRef(new SpeechChunkBuffer())
  const fullTranscriptRef = useRef('')
  const silenceTimerRef = useRef<number | null>(null)
  const isSpeakingRef = useRef(false)
  const isStreamingAiRef = useRef(false)
  const activeResume = useActiveResume()

  const [voiceId, setVoiceId] = useState<string>(VOICE_OPTIONS[0].id)
  const [isConnecting, setIsConnecting] = useState(false)
  const [isStreamingAi, setIsStreamingAi] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [partialText, setPartialText] = useState('')
  const [committedText, setCommittedText] = useState('')
  const [speechChunks, setSpeechChunks] = useState<EmbeddedSpeechChunk[]>([])
  const [turns, setTurns] = useState<ChatTurn[]>([])
  const [streamingReply, setStreamingReply] = useState('')
  const [manualInput, setManualInput] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    return () => {
      if (silenceTimerRef.current !== null) {
        window.clearTimeout(silenceTimerRef.current)
      }
    }
  }, [])

  function clearSilenceTimer() {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current)
      silenceTimerRef.current = null
    }
  }

  function armSilenceTimer() {
    clearSilenceTimer()
    silenceTimerRef.current = window.setTimeout(() => {
      if (isSpeakingRef.current || isStreamingAiRef.current) return
      const flushed = chunkBufferRef.current.flush()
      void processNewChunks(flushed)

      const spoken = fullTranscriptRef.current.trim()
      if (!spoken) return

      fullTranscriptRef.current = ''
      setCommittedText('')
      setPartialText('')
      void sendToStreamingAi(spoken)
    }, SILENCE_AUTO_SEND_MS)
  }

  async function processNewChunks(newChunks: string[]) {
    if (newChunks.length === 0) return

    try {
      const { data } = await axios.post<{ embeddedChunks: EmbeddedSpeechChunk[] }>(
        '/api/voice/speech-chunk',
        {
          chunks: newChunks,
          resumeId: activeResume?.id,
        },
      )

      setSpeechChunks((prev) => {
        const offset = prev.length
        const next = data.embeddedChunks.map((item, idx) => ({
          ...item,
          index: offset + idx,
        }))
        return [...prev, ...next]
      })
    } catch {
      // Keep live UI responsive if incremental embedding fails
    }
  }

  const scribe = useScribe({
    modelId: 'scribe_v3_live',
    commitStrategy: CommitStrategy.VAD,
    onPartialTranscript: (data) => {
      if (isSpeakingRef.current || isStreamingAiRef.current) return
      const clean = stripFillerWords(data.text)
      setPartialText(clean)
      if (clean) armSilenceTimer()
    },
    onCommittedTranscript: (data) => {
      if (isSpeakingRef.current || isStreamingAiRef.current) return
      const segment = stripFillerWords(data.text)
      if (!segment) return

      setPartialText('')
      const updated = fullTranscriptRef.current
        ? `${fullTranscriptRef.current} ${segment}`
        : segment
      fullTranscriptRef.current = updated
      setCommittedText(updated)

      const readyChunks = chunkBufferRef.current.push(segment)
      void processNewChunks(readyChunks)
      armSilenceTimer()
    },
    onError: (err) => {
      setErrorMessage(err instanceof Error ? err.message : 'Realtime STT error')
    },
  })

  const isStreamingMic = scribe.status === 'connected' || scribe.status === 'transcribing'

  async function speakText(textToSpeak: string) {
    const trimmed = textToSpeak.trim()
    if (!trimmed) return

    setErrorMessage(null)
    isSpeakingRef.current = true
    setIsSpeaking(true)

    try {
      const response = await axios.post<ArrayBuffer>(
        '/api/voice/tts',
        { text: trimmed, voiceId },
        { responseType: 'arraybuffer' },
      )

      const blob = new Blob([response.data], { type: 'audio/mpeg' })
      const url = URL.createObjectURL(blob)

      if (audioRef.current) {
        audioRef.current.pause()
        URL.revokeObjectURL(audioRef.current.src)
      }

      const audio = new Audio(url)
      audioRef.current = audio
      audio.onended = () => {
        URL.revokeObjectURL(url)
        isSpeakingRef.current = false
        setIsSpeaking(false)
      }
      audio.onerror = () => {
        URL.revokeObjectURL(url)
        isSpeakingRef.current = false
        setIsSpeaking(false)
      }
      await audio.play()
    } catch (error) {
      isSpeakingRef.current = false
      setIsSpeaking(false)
      const msg =
        error instanceof AxiosError
          ? (error.response?.data as { error?: string } | undefined)?.error ?? error.message
          : 'Failed to synthesize speech'
      setErrorMessage(msg)
    }
  }

  async function sendToStreamingAi(userText: string) {
    const clean = stripFillerWords(userText)
    if (!clean) return

    clearSilenceTimer()
    setErrorMessage(null)
    isStreamingAiRef.current = true
    setIsStreamingAi(true)
    setStreamingReply('')

    const historySnapshot = [...turns]
    setTurns((prev) => [...prev, { role: 'user', content: clean }])

    try {
      const response = await fetch('/api/interviews/live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: clean,
          history: historySnapshot,
          resumeId: activeResume?.id,
        }),
      })

      if (!response.ok || !response.body) {
        const errJson = (await response.json().catch(() => null)) as { error?: string } | null
        throw new Error(errJson?.error ?? 'Failed to stream AI reply')
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let fullReply = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const tokenChunk = decoder.decode(value, { stream: true })
        fullReply += tokenChunk
        setStreamingReply(fullReply)
      }

      const finalReply = fullReply.trim()
      if (finalReply) {
        setTurns((prev) => [...prev, { role: 'assistant', content: finalReply }])
        setStreamingReply('')
        await speakText(finalReply)
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Streaming AI error')
    } finally {
      isStreamingAiRef.current = false
      setIsStreamingAi(false)
      setStreamingReply('')
    }
  }

  async function startStreaming() {
    setErrorMessage(null)
    setPartialText('')
    setCommittedText('')
    setSpeechChunks([])
    fullTranscriptRef.current = ''
    chunkBufferRef.current.reset()
    clearSilenceTimer()
    setIsConnecting(true)

    try {
      const { data } = await axios.get<{ token: string }>('/api/voice/stt-token')
      await scribe.connect({
        token: data.token,
        microphone: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
    } catch (error) {
      const msg =
        error instanceof AxiosError
          ? (error.response?.data as { error?: string } | undefined)?.error ?? error.message
          : 'Could not start live microphone transcription'
      setErrorMessage(msg)
    } finally {
      setIsConnecting(false)
    }
  }

  async function stopSession() {
    clearSilenceTimer()
    scribe.disconnect()
    setPartialText('')

    const flushed = chunkBufferRef.current.flush()
    await processNewChunks(flushed)

    const spoken = fullTranscriptRef.current.trim()
    fullTranscriptRef.current = ''
    setCommittedText('')
    if (spoken) {
      await sendToStreamingAi(spoken)
    }
  }

  return (
    <section className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <InlineIcon color="var(--accent-violet)" className="mx-0 size-9 shrink-0 rounded-xl">
            <IconVolume aria-hidden="true" className="size-5" />
          </InlineIcon>
          <div>
            <h2 className="font-display text-lg font-semibold text-neutral-900">
              Live AI Voice Conversation
            </h2>
            <p className="mt-1 font-mono text-xs leading-5 text-neutral-600 sm:text-sm">
              Hands-free Scribe v3 Live STT (auto-sends after 3s silence) → Streaming AI → Sarah TTS.
            </p>
          </div>
        </div>

        <label className="flex items-center gap-2 font-mono text-xs text-neutral-700">
          <span>Voice</span>
          <select
            value={voiceId}
            onChange={(e) => setVoiceId(e.target.value)}
            className="rounded-xl border border-neutral-300 bg-white px-3 py-1.5 font-mono text-xs text-neutral-900 focus:border-brand focus:outline-none"
          >
            {VOICE_OPTIONS.map((voice) => (
              <option key={voice.id} value={voice.id}>
                {voice.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-5 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          {isStreamingMic ? (
            <Button type="button" variant="secondary" size="sm" onClick={() => void stopSession()}>
              <IconPlayerStop aria-hidden="true" className="size-4" data-icon="inline-start" />
              End voice session
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="sm"
              loading={isConnecting}
              disabled={isConnecting || isStreamingAi || isSpeaking}
              onClick={() => void startStreaming()}
            >
              <IconMicrophone aria-hidden="true" className="size-4" data-icon="inline-start" />
              {isConnecting ? 'Connecting...' : 'Join voice interview'}
            </Button>
          )}

          <span className="font-mono text-[11px] text-neutral-500">
            Mic: {scribe.status} {isStreamingAi ? '· AI streaming...' : isSpeaking ? '· Sarah speaking...' : isStreamingMic ? '· Auto-send on 3s silence' : ''}
          </span>
        </div>

        {(committedText || partialText) && (
          <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-3.5">
            <p className="font-mono text-[11px] font-semibold text-neutral-500">
              Live STT (fillers removed)
            </p>
            <p className="mt-1 font-mono text-xs leading-5 text-neutral-900">
              {committedText}
              {partialText && (
                <span className="text-neutral-500">
                  {committedText ? ' ' : ''}
                  {partialText}
                </span>
              )}
            </p>
          </div>
        )}

        {(turns.length > 0 || streamingReply) && (
          <div className="max-h-64 space-y-2.5 overflow-y-auto rounded-2xl border border-neutral-200 bg-neutral-50/70 p-3.5">
            {turns.map((turn, idx) => (
              <div
                key={`${turn.role}-${idx}`}
                className={`rounded-xl px-3.5 py-2.5 font-mono text-xs leading-5 ${
                  turn.role === 'user'
                    ? 'border border-neutral-200 bg-white text-neutral-900'
                    : 'border border-brand/20 bg-brand/10 text-neutral-900'
                }`}
              >
                <span className="mb-0.5 block text-[10px] font-semibold text-neutral-500">
                  {turn.role === 'user' ? 'You' : 'Ace (Sarah)'}
                </span>
                {turn.content}
              </div>
            ))}
            {streamingReply && (
              <div className="rounded-xl border border-brand/20 bg-brand/10 px-3.5 py-2.5 font-mono text-xs leading-5 text-neutral-900">
                <span className="mb-0.5 block text-[10px] font-semibold text-brand">
                  Ace (streaming...)
                </span>
                {streamingReply}
              </div>
            )}
          </div>
        )}

        {speechChunks.length > 0 && (
          <div className="space-y-2 rounded-2xl border border-neutral-200 bg-neutral-50/70 p-3.5">
            <p className="font-mono text-[11px] font-semibold text-neutral-600">
              Speech chunks embedded ({speechChunks.length})
            </p>
            {speechChunks.map((chunk) => (
              <div
                key={`${chunk.index}-${chunk.content.slice(0, 12)}`}
                className="rounded-xl border border-neutral-200 bg-white p-2.5"
              >
                <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-neutral-500">
                  <span>
                    Speech Chunk #{chunk.index + 1} {chunk.cached ? '(cached)' : '(fresh)'}
                  </span>
                  <span>{chunk.dimensions}-dim</span>
                </div>
                <p className="mt-1 font-mono text-xs text-neutral-900">{chunk.content}</p>
              </div>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault()
            const text = manualInput.trim()
            if (!text || isStreamingAi) return
            setManualInput('')
            void sendToStreamingAi(text)
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <input
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder="Or type a message to test streaming AI + Sarah voice..."
            className="min-w-0 flex-1 rounded-xl border border-neutral-300 bg-neutral-50/70 px-3.5 py-2 font-mono text-xs text-neutral-900 focus:border-brand focus:bg-white focus:outline-none"
          />
          <Button
            type="submit"
            variant="secondary"
            size="sm"
            disabled={!manualInput.trim() || isStreamingAi || isSpeaking}
          >
            <IconSend aria-hidden="true" className="size-4" data-icon="inline-start" />
            Send
          </Button>
        </form>

        {errorMessage && (
          <p role="alert" className="font-mono text-xs text-red-600">
            {errorMessage}
          </p>
        )}
      </div>
    </section>
  )
}
