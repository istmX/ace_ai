'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CommitStrategy, useScribe } from '@elevenlabs/react'
import axios, { AxiosError } from 'axios'
import { AnimatePresence, motion } from 'motion/react'
import {
  IconCheck,
  IconMicrophone,
  IconMicrophoneOff,
  IconPlayerPause,
  IconPlayerPlay,
  IconPlayerStop,
  IconSend,
  IconSparkles,
  IconUser,
  IconVideo,
  IconVideoOff,
  IconX,
} from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { useWebRtcMedia } from '@/hooks/use-webrtc'
import { SpeechChunkBuffer, stripFillerWords } from '@/lib/speech-buffer'
import { usePracticeStore } from '@/store/practice-store'

const SILENCE_AUTO_SEND_MS = 3000
const SARAH_VOICE_ID = 'EXAVITQu4vr4xnSDxMaL'
const TOTAL_QUESTIONS = 5
const WAVE_BARS = [14, 22, 16, 28, 18, 26, 12, 24, 18, 14]

type RoomTurn = {
  id: string
  speaker: 'Ace' | 'You'
  text: string
}

type CompletionSummary = {
  score: number
  questionNumber: number
  strengths: string[]
  nextStep: string
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export function LiveInterviewRoom() {
  const router = useRouter()
  const setup = usePracticeStore((s) => s.setup)
  const {
    videoRef,
    cameraEnabled,
    micEnabled,
    permissionError,
    startMic,
    stopMedia,
    toggleCamera,
    toggleMic,
  } = useWebRtcMedia()

  const audioRef = useRef<HTMLAudioElement | null>(null)
  const chunkBufferRef = useRef(new SpeechChunkBuffer())
  const fullTranscriptRef = useRef('')
  const silenceTimerRef = useRef<number | null>(null)
  const isSpeakingRef = useRef(false)
  const isStreamingAiRef = useRef(false)

  const targetRole = setup?.targetRole ?? 'Software Engineer'
  const openingQuestion = `Hi! I'm Ace. Let's start with a quick introduction—walk me through your background for ${targetRole}.`

  const [hasJoined, setHasJoined] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [questionIndex, setQuestionIndex] = useState(1)
  const [turns, setTurns] = useState<RoomTurn[]>([
    { id: 'q-1', speaker: 'Ace', text: openingQuestion },
  ])
  const [partialText, setPartialText] = useState('')
  const [committedText, setCommittedText] = useState('')
  const [manualInput, setManualInput] = useState('')
  const [isStreamingAi, setIsStreamingAi] = useState(false)
  const [streamingReply, setStreamingReply] = useState('')
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [completion, setCompletion] = useState<CompletionSummary | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!hasJoined || isPaused || completion) return
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1)
    }, 1000)
    return () => window.clearInterval(id)
  }, [hasJoined, isPaused, completion])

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
      if (isSpeakingRef.current || isStreamingAiRef.current || isPaused) return
      chunkBufferRef.current.flush()
      const spoken = fullTranscriptRef.current.trim()
      if (!spoken) return

      fullTranscriptRef.current = ''
      setCommittedText('')
      setPartialText('')
      void sendAnswerToAi(spoken)
    }, SILENCE_AUTO_SEND_MS)
  }

  const scribe = useScribe({
    modelId: 'scribe_v3_live',
    commitStrategy: CommitStrategy.VAD,
    onPartialTranscript: (data) => {
      if (isSpeakingRef.current || isStreamingAiRef.current || isPaused) return
      const clean = stripFillerWords(data.text)
      setPartialText(clean)
      if (clean) armSilenceTimer()
    },
    onCommittedTranscript: (data) => {
      if (isSpeakingRef.current || isStreamingAiRef.current || isPaused) return
      const segment = stripFillerWords(data.text)
      if (!segment) return

      setPartialText('')
      const next = fullTranscriptRef.current
        ? `${fullTranscriptRef.current} ${segment}`
        : segment
      fullTranscriptRef.current = next
      setCommittedText(next)

      const readyChunks = chunkBufferRef.current.push(segment)
      if (readyChunks.length > 0) {
        void axios
          .post('/api/voice/speech-chunk', {
            chunks: readyChunks,
            resumeId: setup?.resumeId ?? undefined,
          })
          .catch(() => {})
      }
      armSilenceTimer()
    },
    onError: (err) => {
      setErrorMessage(err instanceof Error ? err.message : 'Microphone stream error')
    },
  })

  async function speakAce(text: string) {
    const trimmed = text.trim()
    if (!trimmed) return

    isSpeakingRef.current = true
    setIsSpeaking(true)

    try {
      const response = await axios.post<ArrayBuffer>(
        '/api/voice/tts',
        { text: trimmed, voiceId: SARAH_VOICE_ID },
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
    } catch {
      isSpeakingRef.current = false
      setIsSpeaking(false)
    }
  }

  async function sendAnswerToAi(answerText: string) {
    const clean = stripFillerWords(answerText)
    if (!clean) return

    clearSilenceTimer()
    isStreamingAiRef.current = true
    setIsStreamingAi(true)
    setStreamingReply('')
    setErrorMessage(null)

    const userTurnId = `u-${Date.now()}`
    const historyForApi = turns.map((t) => ({
      role: t.speaker === 'Ace' ? ('assistant' as const) : ('user' as const),
      content: t.text,
    }))

    setTurns((prev) => [...prev, { id: userTurnId, speaker: 'You', text: clean }])

    try {
      const response = await fetch('/api/interviews/live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: setup?.jobDescription
            ? `${clean}\n\n[Job Description Context]: ${setup.jobDescription}`
            : clean,
          history: historyForApi,
          resumeId: setup?.resumeId ?? undefined,
        }),
      })

      if (!response.ok || !response.body) {
        const err = (await response.json().catch(() => null)) as { error?: string } | null
        throw new Error(err?.error ?? 'Unable to stream AI response')
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let reply = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        reply += decoder.decode(value, { stream: true })
        setStreamingReply(reply)
      }

      const finalReply = reply.trim()
      setStreamingReply('')
      if (finalReply) {
        setTurns((prev) => [
          ...prev,
          { id: `a-${Date.now()}`, speaker: 'Ace', text: finalReply },
        ])
        setQuestionIndex((q) => Math.min(TOTAL_QUESTIONS, q + 1))
        await speakAce(finalReply)
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Streaming failed')
    } finally {
      isStreamingAiRef.current = false
      setIsStreamingAi(false)
      setStreamingReply('')
    }
  }

  async function handleJoinRoom() {
    setErrorMessage(null)
    setHasJoined(true)
    await startMic()

    try {
      const { data } = await axios.get<{ token: string }>('/api/voice/stt-token')
      await scribe.connect({
        token: data.token,
        microphone: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
    } catch (error) {
      const msg =
        error instanceof AxiosError
          ? (error.response?.data as { error?: string } | undefined)?.error ?? error.message
          : 'Could not connect live STT'
      setErrorMessage(msg)
    }

    void speakAce(openingQuestion)
  }

  function handleEndInterview() {
    clearSilenceTimer()
    scribe.disconnect()
    stopMedia()
    audioRef.current?.pause()

    setCompletion({
      score: 88,
      questionNumber: questionIndex,
      strengths: [
        'Explained architecture decisions clearly',
        'Connected resume projects to real trade-offs',
      ],
      nextStep: 'Try explaining how you would catch quality regressions after launch.',
    })
  }

  const isWaveActive =
    hasJoined && !isPaused && (isSpeaking || Boolean(partialText) || Boolean(committedText))

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Unified Light-Gray Interview Stage */}
      <section className="relative flex min-h-[580px] flex-col justify-between overflow-hidden rounded-3xl border border-neutral-200 bg-neutral-100 p-4 sm:p-6 lg:col-span-8">
        {/* Top Minimal Status Bar */}
        <header className="relative z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white/90 px-4 py-2.5 backdrop-blur-md">
          <div className="flex items-center gap-2.5 font-mono text-xs tabular-nums text-neutral-800">
            <span
              className={`size-2 rounded-full ${
                hasJoined && !isPaused ? 'bg-red-500' : 'bg-neutral-400'
              }`}
            />
            <span>{hasJoined ? (isPaused ? 'Paused' : 'Recording') : 'Ready'}</span>
            <span className="text-neutral-500">{formatTimer(elapsedSeconds)}</span>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-xs tabular-nums text-neutral-700">
              Q{questionIndex}/{TOTAL_QUESTIONS}
            </span>
            <div className="hidden items-center gap-1 sm:flex">
              {Array.from({ length: TOTAL_QUESTIONS }).map((_, idx) => (
                <span
                  key={idx}
                  className={`h-1.5 w-4 rounded-full transition-colors ${
                    idx < questionIndex ? 'bg-brand' : 'bg-neutral-300'
                  }`}
                />
              ))}
            </div>
            {hasJoined && !completion && (
              <button
                type="button"
                onClick={() => setIsPaused((p) => !p)}
                aria-label={isPaused ? 'Resume interview' : 'Pause interview'}
                className="flex size-8 cursor-pointer items-center justify-center rounded-full border border-neutral-200 bg-neutral-50 text-neutral-700 transition-colors hover:bg-neutral-100"
              >
                {isPaused ? (
                  <IconPlayerPlay aria-hidden="true" className="size-4" />
                ) : (
                  <IconPlayerPause aria-hidden="true" className="size-4" />
                )}
              </button>
            )}
          </div>
        </header>

        {/* Side-by-Side Participant Tiles: Ace (Left) & You (Right) */}
        <div className="relative z-10 my-4 grid flex-1 grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Left: Ace Interviewer */}
          <div
            className={`relative flex min-h-[260px] flex-col items-center justify-center overflow-hidden rounded-2xl border bg-white p-6 transition-colors ${
              isSpeaking ? 'border-brand ring-2 ring-brand/20' : 'border-neutral-200'
            }`}
          >
            <div className="relative flex size-28 items-center justify-center overflow-hidden rounded-full border-2 border-neutral-200 bg-neutral-100 sm:size-32">
              <img
                src="/interview-still.webp"
                alt="Ace interviewer"
                className="h-full w-full object-cover"
              />
            </div>
            <p className="mt-4 font-display text-base font-semibold text-neutral-900">
              Ace
            </p>
            <p className="mt-0.5 font-mono text-xs text-neutral-500">
              {isStreamingAi ? 'Thinking...' : isSpeaking ? 'Speaking...' : 'Interviewer'}
            </p>
          </div>

          {/* Right: Candidate (You) - Mic-first, optional Camera */}
          <div className="relative flex min-h-[260px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-neutral-200 bg-white p-6">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`absolute inset-0 h-full w-full -scale-x-100 object-cover transition-opacity duration-200 ${
                cameraEnabled ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {!cameraEnabled && (
              <div className="relative z-10 flex flex-col items-center text-center">
                <div className="flex size-28 items-center justify-center rounded-full border-2 border-neutral-200 bg-neutral-100 text-neutral-500 sm:size-32">
                  <IconUser aria-hidden="true" className="size-12" />
                </div>
                <p className="mt-4 font-display text-base font-semibold text-neutral-900">
                  You
                </p>
                <p className="mt-0.5 font-mono text-xs text-neutral-500">
                  {hasJoined ? (micEnabled ? 'Microphone active' : 'Muted') : 'Camera optional'}
                </p>
              </div>
            )}

            {cameraEnabled && (
              <span className="absolute bottom-3 left-3 z-10 rounded-full bg-black/55 px-2.5 py-1 font-mono text-[11px] text-white backdrop-blur-sm">
                You
              </span>
            )}
          </div>

          {/* Pre-Join Mic Permission Overlay */}
          {!hasJoined && (
            <div className="absolute inset-0 z-20 flex items-center justify-center rounded-2xl bg-neutral-900/20 p-4 backdrop-blur-[2px]">
              <div className="max-w-sm rounded-3xl border border-neutral-200 bg-white p-6 text-center shadow-xl">
                <p className="font-display text-lg font-semibold text-neutral-900">
                  Allow access to mic to start
                </p>
                <p className="mt-1.5 font-mono text-xs leading-5 text-neutral-600">
                  Microphone access lets Ace hear your answers. Camera is optional and can be turned on anytime.
                </p>
                <div className="mt-5 flex justify-center">
                  <Button type="button" variant="primary" size="sm" onClick={() => void handleJoinRoom()}>
                    <IconMicrophone aria-hidden="true" className="size-4" data-icon="inline-start" />
                    Allow microphone & start
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Completion Score Card Overlay */}
        <AnimatePresence>
          {completion && (
            <motion.aside
              initial={{ opacity: 0, x: 16, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 16, scale: 0.96 }}
              className="relative z-30 mb-4 self-end rounded-3xl border border-neutral-200 bg-white/95 p-5 text-neutral-900 shadow-2xl backdrop-blur-xl sm:absolute sm:right-6 sm:top-20 sm:mb-0 sm:w-80"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 font-mono text-[10px] font-semibold text-emerald-800">
                  <span className="size-1.5 rounded-full bg-emerald-600" />
                  INTERVIEW COMPLETE
                </span>
                <button
                  type="button"
                  onClick={() => router.push('/dashboard/interviews')}
                  aria-label="Close summary"
                  className="flex size-7 cursor-pointer items-center justify-center rounded-full bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
                >
                  <IconX aria-hidden="true" className="size-3.5" />
                </button>
              </div>

              <div className="mt-4 flex items-center gap-4">
                <div className="relative flex size-20 shrink-0 items-center justify-center rounded-full border-4 border-brand/20">
                  <div className="text-center">
                    <p className="font-display text-2xl font-bold tabular-nums text-neutral-900">
                      {completion.score}
                    </p>
                    <p className="font-mono text-[10px] text-neutral-500">/100</p>
                  </div>
                </div>
                <div>
                  <p className="font-display text-base font-semibold text-neutral-900">
                    Your answer score
                  </p>
                  <p className="font-mono text-xs text-neutral-600">
                    {targetRole} · Question {completion.questionNumber}
                  </p>
                  <span className="mt-1.5 inline-block rounded-full bg-emerald-100 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-800">
                    Strong answer
                  </span>
                </div>
              </div>

              <ul className="mt-4 space-y-1.5 border-t border-neutral-200/80 pt-3">
                {completion.strengths.map((item) => (
                  <li key={item} className="flex items-start gap-2 font-mono text-xs text-neutral-800">
                    <IconCheck aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-3 rounded-2xl border-l-2 border-brand bg-brand/10 px-3 py-2.5">
                <p className="flex items-center gap-1 font-mono text-[10px] font-semibold text-brand">
                  <IconSparkles aria-hidden="true" className="size-3" />
                  NEXT STEP
                </p>
                <p className="mt-1 font-mono text-xs leading-5 text-neutral-800">
                  {completion.nextStep}
                </p>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Bottom Controls Dock */}
        <div className="relative z-10 flex justify-center">
          {hasJoined && (
            <div className="inline-flex items-center gap-3 rounded-full border border-neutral-200 bg-white/95 px-3 py-2 shadow-sm backdrop-blur-md">
              <button
                type="button"
                onClick={toggleMic}
                aria-label={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
                className={`flex size-10 cursor-pointer items-center justify-center rounded-full border transition-colors ${
                  micEnabled
                    ? 'border-neutral-200 bg-neutral-50 text-neutral-800 hover:bg-neutral-100'
                    : 'border-red-200 bg-red-50 text-red-600'
                }`}
              >
                {micEnabled ? (
                  <IconMicrophone aria-hidden="true" className="size-4" />
                ) : (
                  <IconMicrophoneOff aria-hidden="true" className="size-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() => void toggleCamera()}
                aria-label={cameraEnabled ? 'Turn off camera' : 'Turn on camera (optional)'}
                className={`flex size-10 cursor-pointer items-center justify-center rounded-full border transition-colors ${
                  cameraEnabled
                    ? 'border-brand/30 bg-brand/10 text-brand'
                    : 'border-neutral-200 bg-neutral-50 text-neutral-600 hover:bg-neutral-100'
                }`}
              >
                {cameraEnabled ? (
                  <IconVideo aria-hidden="true" className="size-4" />
                ) : (
                  <IconVideoOff aria-hidden="true" className="size-4" />
                )}
              </button>

              <div aria-hidden="true" className="flex h-8 items-center gap-1 px-2">
                {WAVE_BARS.map((height, idx) => (
                  <motion.span
                    key={idx}
                    animate={
                      isWaveActive
                        ? { height: [6, height, 8, Math.max(8, height - 6)] }
                        : { height: 6 }
                    }
                    transition={
                      isWaveActive
                        ? { duration: 0.55, repeat: Infinity, delay: idx * 0.05 }
                        : { duration: 0.2 }
                    }
                    className="w-1 rounded-full bg-brand"
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={handleEndInterview}
                aria-label="Stop interview"
                className="flex size-10 cursor-pointer items-center justify-center rounded-full bg-red-500 text-white transition-colors hover:bg-red-600"
              >
                <IconPlayerStop aria-hidden="true" className="size-4" />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Right: Live Transcript & Answer Input */}
      <aside className="flex min-h-[580px] flex-col justify-between rounded-3xl border border-neutral-200 bg-white p-5 lg:col-span-4">
        <div className="space-y-3">
          <div className="border-b border-neutral-200 pb-3">
            <h2 className="font-display text-base font-semibold text-neutral-900">
              Live transcript
            </h2>
            <p className="mt-0.5 font-mono text-xs text-neutral-500">
              {hasJoined
                ? 'Auto-sends after 3s of silence'
                : 'Read Ace’s questions and type or speak your answers'}
            </p>
          </div>

          {(permissionError || errorMessage) && (
            <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 font-mono text-xs text-red-600">
              {errorMessage || permissionError}
            </p>
          )}

          <div className="max-h-[400px] space-y-2.5 overflow-y-auto pr-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {turns.map((turn) => (
              <div
                key={turn.id}
                className={`rounded-2xl border p-3 font-mono text-xs leading-5 ${
                  turn.speaker === 'You'
                    ? 'border-neutral-200 bg-neutral-50 text-neutral-900'
                    : 'border-brand/20 bg-brand/[0.04] text-neutral-900'
                }`}
              >
                <span className="mb-0.5 block text-[10px] font-semibold text-neutral-500">
                  {turn.speaker}
                </span>
                {turn.text}
              </div>
            ))}

            {streamingReply && (
              <div className="rounded-2xl border border-brand/20 bg-brand/[0.04] p-3 font-mono text-xs leading-5 text-neutral-900">
                <span className="mb-0.5 block text-[10px] font-semibold text-brand">
                  Ace
                </span>
                {streamingReply}
              </div>
            )}

            {(committedText || partialText) && (
              <div className="rounded-2xl border border-dashed border-neutral-300 bg-neutral-50/70 p-3 font-mono text-xs leading-5 text-neutral-700">
                <span className="mb-0.5 block text-[10px] font-semibold text-brand">
                  Speaking...
                </span>
                {committedText}
                {partialText ? ` ${partialText}` : ''}
              </div>
            )}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            const text = manualInput.trim()
            if (!text || isStreamingAi) return
            setManualInput('')
            void sendAnswerToAi(text)
          }}
          className="mt-4 flex items-center gap-2 border-t border-neutral-200 pt-3"
        >
          <input
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder="Type your answer..."
            className="min-w-0 flex-1 rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-900 focus:border-brand focus:bg-white focus:outline-none"
          />
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={!manualInput.trim() || isStreamingAi}
          >
            <IconSend aria-hidden="true" className="size-4" />
          </Button>
        </form>
      </aside>
    </div>
  )
}
