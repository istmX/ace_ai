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
  IconVideo,
  IconVideoOff,
  IconVolume,
  IconX,
} from '@tabler/icons-react'
import Logo from '@/components/logo'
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
  strongNote?: string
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
    isReady: mediaReady,
    cameraEnabled,
    micEnabled,
    permissionError,
    startMedia,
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

  const [hasJoined, setHasJoined] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [questionIndex, setQuestionIndex] = useState(1)
  const [currentQuestion, setCurrentQuestion] = useState(
    `Hi! I'm Ace. Let's start with a quick introduction—walk me through your background for ${setup?.targetRole ?? 'this role'}.`,
  )
  const [turns, setTurns] = useState<RoomTurn[]>([
    {
      id: 'q-1',
      speaker: 'Ace',
      text: `Hi! I'm Ace. Let's start with a quick introduction—walk me through your background for ${setup?.targetRole ?? 'this role'}.`,
    },
  ])
  const [partialText, setPartialText] = useState('')
  const [committedText, setCommittedText] = useState('')
  const [manualInput, setManualInput] = useState('')
  const [isStreamingAi, setIsStreamingAi] = useState(false)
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

  async function speakSarah(text: string) {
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
        setCurrentQuestion(reply)
      }

      const finalReply = reply.trim()
      if (finalReply) {
        setCurrentQuestion(finalReply)
        setTurns((prev) => [
          ...prev,
          { id: `a-${Date.now()}`, speaker: 'Ace', text: finalReply },
        ])
        setQuestionIndex((q) => Math.min(TOTAL_QUESTIONS, q + 1))
        await speakSarah(finalReply)
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Streaming failed')
    } finally {
      isStreamingAiRef.current = false
      setIsStreamingAi(false)
    }
  }

  async function handleJoinRoom() {
    setErrorMessage(null)
    setHasJoined(true)
    await startMedia()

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

    void speakSarah(currentQuestion)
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

  const targetRole = setup?.targetRole ?? 'Full-Stack AI Engineer'
  const isWaveActive =
    hasJoined && !isPaused && (isSpeaking || Boolean(partialText) || Boolean(committedText))

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left: Glassmorphic Interview Stage */}
      <section className="relative flex min-h-[540px] flex-col justify-between overflow-hidden rounded-3xl border border-neutral-800 bg-neutral-950 p-4 text-white shadow-xl sm:p-6 lg:col-span-8">
        {/* Camera Feed or Dark Ambient Stage */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 h-full w-full -scale-x-100 object-cover transition-opacity duration-300 ${
            hasJoined && mediaReady && cameraEnabled ? 'opacity-100' : 'opacity-0'
          }`}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(64,124,249,0.22),rgba(14,11,26,0.92))]"
        />

        {/* Top Glass Navbar */}
        <header className="relative z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-black/35 px-4 py-2.5 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <Logo showName={false} markClassName="size-8" />
            <div>
              <p className="font-display text-sm font-semibold text-white">Ace Interviewer</p>
              <p className="font-mono text-[11px] text-white/70">{targetRole}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-xs tabular-nums text-white/90">
              Q{questionIndex}/{TOTAL_QUESTIONS}
            </span>
            <div className="hidden items-center gap-1 sm:flex">
              {Array.from({ length: TOTAL_QUESTIONS }).map((_, idx) => (
                <span
                  key={idx}
                  className={`h-1 w-4 rounded-full transition-colors ${
                    idx < questionIndex ? 'bg-brand' : 'bg-white/25'
                  }`}
                />
              ))}
            </div>
            {hasJoined && !completion && (
              <button
                type="button"
                onClick={() => setIsPaused((p) => !p)}
                aria-label={isPaused ? 'Resume interview' : 'Pause interview'}
                className="flex size-8 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition-colors hover:bg-white/20"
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

        {/* Recording Badge / Pre-Join Prompt */}
        <div className="relative z-10 my-auto flex flex-col items-center justify-center py-6">
          {!hasJoined ? (
            <div className="max-w-md rounded-3xl border border-white/15 bg-black/45 p-6 text-center backdrop-blur-md">
              <p className="font-display text-xl font-semibold text-white">
                Ready to start your interview?
              </p>
              <p className="mt-2 font-mono text-xs leading-5 text-white/75">
                Ace will ask for camera and microphone permission, then begin with your resume and target role ({targetRole}).
              </p>
              <div className="mt-5 flex justify-center gap-3">
                <Button type="button" variant="primary" size="sm" onClick={() => void handleJoinRoom()}>
                  <IconMicrophone aria-hidden="true" className="size-4" data-icon="inline-start" />
                  Allow camera & start
                </Button>
              </div>
            </div>
          ) : (
            <div className="self-start rounded-full border border-white/15 bg-black/40 px-3 py-1 font-mono text-xs tabular-nums text-white backdrop-blur-md">
              <span className="mr-2 inline-block size-2 rounded-full bg-red-500" />
              {isPaused ? 'Paused' : 'Recording'} {formatTimer(elapsedSeconds)}
            </div>
          )}
        </div>

        {/* Completion Score Card Overlay (Right side on Stage) */}
        <AnimatePresence>
          {completion && (
            <motion.aside
              initial={{ opacity: 0, x: 16, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 16, scale: 0.96 }}
              className="relative z-20 mb-4 self-end rounded-3xl border border-white/25 bg-white/90 p-5 text-neutral-900 shadow-2xl backdrop-blur-xl sm:absolute sm:right-6 sm:top-20 sm:mb-0 sm:w-80"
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
                  className="flex size-7 cursor-pointer items-center justify-center rounded-full bg-neutral-200/70 text-neutral-700 hover:bg-neutral-300"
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

        {/* Bottom Question Caption + Controls Dock */}
        <div className="relative z-10 space-y-4">
          <div className="max-w-xl rounded-2xl border border-white/15 bg-black/45 px-4 py-3 backdrop-blur-md">
            <p className="flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider text-white/70">
              <IconVolume aria-hidden="true" className="size-3.5 text-brand" />
              ACE ASKS {isStreamingAi ? '· THINKING...' : isSpeaking ? '· SPEAKING' : ''}
            </p>
            <p className="mt-1 font-display text-base font-medium leading-snug text-white sm:text-lg">
              {currentQuestion}
            </p>
          </div>

          {hasJoined && (
            <div className="flex justify-center">
              <div className="inline-flex items-center gap-3 rounded-full border border-white/20 bg-black/45 px-3 py-2 backdrop-blur-md">
                <button
                  type="button"
                  onClick={toggleCamera}
                  aria-label={cameraEnabled ? 'Turn off camera' : 'Turn on camera'}
                  className={`flex size-10 cursor-pointer items-center justify-center rounded-full border transition-colors ${
                    cameraEnabled
                      ? 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                      : 'border-red-400/40 bg-red-500/20 text-red-200'
                  }`}
                >
                  {cameraEnabled ? (
                    <IconVideo aria-hidden="true" className="size-4" />
                  ) : (
                    <IconVideoOff aria-hidden="true" className="size-4" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={toggleMic}
                  aria-label={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
                  className={`flex size-10 cursor-pointer items-center justify-center rounded-full border transition-colors ${
                    micEnabled
                      ? 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                      : 'border-red-400/40 bg-red-500/20 text-red-200'
                  }`}
                >
                  {micEnabled ? (
                    <IconMicrophone aria-hidden="true" className="size-4" />
                  ) : (
                    <IconMicrophoneOff aria-hidden="true" className="size-4" />
                  )}
                </button>

                {/* Live Audio Waveform */}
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
            </div>
          )}
        </div>
      </section>

      {/* Right: Live Transcript Panel */}
      <aside className="flex min-h-[540px] flex-col justify-between rounded-3xl border border-neutral-200 bg-white p-5 lg:col-span-4">
        <div className="space-y-3">
          <div className="border-b border-neutral-200 pb-3">
            <h2 className="font-display text-base font-semibold text-neutral-900">
              Live transcript
            </h2>
            <p className="mt-0.5 font-mono text-xs text-neutral-500">
              {hasJoined
                ? 'Auto-sends after 3s of silence'
                : 'Questions & your spoken answers appear here'}
            </p>
          </div>

          {(permissionError || errorMessage) && (
            <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 font-mono text-xs text-red-600">
              {errorMessage || permissionError}
            </p>
          )}

          <div className="max-h-[360px] space-y-2.5 overflow-y-auto pr-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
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
                  {turn.speaker === 'Ace' ? 'Ace (Sarah)' : 'You'}
                </span>
                {turn.text}
              </div>
            ))}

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
            placeholder="Type an answer..."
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
