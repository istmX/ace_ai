'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { CommitStrategy, useScribe } from '@elevenlabs/react'
import axios, { AxiosError } from 'axios'
import { AnimatePresence, motion } from 'motion/react'
import {
  IconAlertCircle,
  IconCheck,
  IconLoader2,
  IconMicrophone,
  IconMicrophoneOff,
  IconPhoneOff,
  IconPlayerPause,
  IconPlayerPlay,
  IconSend,
  IconSparkles,
  IconUser,
  IconVideo,
  IconVideoOff,
  IconX,
} from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { ShimmerText } from '@/components/ui/shimmer-text'
import {
  DASHBOARD_INSIGHTS_QUERY_KEY,
  USER_INTERVIEWS_QUERY_KEY,
} from '@/hooks/use-dashboard'
import { useWebRtcMedia } from '@/hooks/use-webrtc'
import {
  DEFAULT_DURATION_MINUTES,
  DEFAULT_QUESTION_COUNT,
  SARAH_VOICE_ID,
  SILENCE_AUTO_SEND_MS,
  WAVE_BARS,
  type InterviewLanguage,
} from '@/lib/constants'
import { SpeechChunkBuffer, stripFillerWords } from '@/lib/speech-buffer'
import { usePracticeStore } from '@/store/practice-store'

type RoomTurn = {
  id: string
  speaker: 'Ace' | 'You'
  text: string
}

type CompletionReport = {
  overallScore: number
  strengths: string[]
  areasOfImprovement: string[]
  topicSummary: string
  correctAnswersCount: number
  totalQuestions: number
  creditsCharged: number
  creditsBalance: number | null
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export function LiveInterviewRoom() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const activeSession = usePracticeStore((s) => s.activeSession)
  const setupFallback = usePracticeStore((s) => s.setup)
  const clearSession = usePracticeStore((s) => s.clearSession)
  const setup = activeSession ?? setupFallback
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
  const micEnabledRef = useRef(true)
  const isPausedRef = useRef(false)
  const hinglishCleanupRef = useRef<(() => void) | null>(null)
  const openingPromiseRef = useRef<Promise<string> | null>(null)
  const turnsRef = useRef<RoomTurn[]>([])
  const turnSeqRef = useRef(0)
  const questionIndexRef = useRef(0)

  const targetRole = setup?.targetRole ?? 'Software Engineer'
  const interviewMode = setup?.interviewMode ?? 'duration'
  const totalQuestions = setup?.questionCount ?? DEFAULT_QUESTION_COUNT
  const durationMinutes = setup?.durationMinutes ?? DEFAULT_DURATION_MINUTES
  const language: InterviewLanguage = setup?.language === 'hinglish' ? 'hinglish' : 'english'

  const [hasJoined, setHasJoined] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [questionIndex, setQuestionIndex] = useState(0)
  const [turns, setTurns] = useState<RoomTurn[]>([])
  const [partialText, setPartialText] = useState('')
  const [committedText, setCommittedText] = useState('')
  const [manualInput, setManualInput] = useState('')
  const [isStreamingAi, setIsStreamingAi] = useState(false)
  const [streamingReply, setStreamingReply] = useState('')
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [isFinishing, setIsFinishing] = useState(false)
  const [completion, setCompletion] = useState<CompletionReport | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    micEnabledRef.current = micEnabled
  }, [micEnabled])

  useEffect(() => {
    isPausedRef.current = isPaused
  }, [isPaused])

  useEffect(() => {
    turnsRef.current = turns
  }, [turns])

  useEffect(() => {
    if (!hasJoined || isPaused || isFinishing || completion) return
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1)
    }, 1000)
    return () => window.clearInterval(id)
  }, [hasJoined, isPaused, isFinishing, completion])

  useEffect(() => {
    if (!openingPromiseRef.current) {
      openingPromiseRef.current = fetch('/api/interviews/live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isOpening: true,
          resumeId: setup?.resumeId ?? undefined,
          targetRole,
          interviewType: setup?.interviewType,
          jobDescription: setup?.jobDescription,
          interviewMode,
          questionCount: totalQuestions,
          durationMinutes,
          language,
        }),
      })
        .then(async (response) => {
          if (!response.ok || !response.body) {
            const err = (await response.json().catch(() => null)) as { error?: string } | null
            throw new Error(err?.error ?? 'Unable to generate opening question')
          }
          const reader = response.body.getReader()
          const decoder = new TextDecoder()
          let reply = ''
          while (true) {
            const { done, value } = await reader.read()
            if (done) break
            reply += decoder.decode(value, { stream: true })
          }
          return reply.trim()
        })
    }

    return () => {
      if (silenceTimerRef.current !== null) {
        window.clearTimeout(silenceTimerRef.current)
      }
      hinglishCleanupRef.current?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function clearSilenceTimer() {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current)
      silenceTimerRef.current = null
    }
  }

  function armSilenceTimer() {
    clearSilenceTimer()
    if (!micEnabledRef.current || isPausedRef.current) return
    silenceTimerRef.current = window.setTimeout(() => {
      if (
        !micEnabledRef.current ||
        isPausedRef.current ||
        isSpeakingRef.current ||
        isStreamingAiRef.current
      ) {
        return
      }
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
      if (
        !micEnabledRef.current ||
        isPausedRef.current ||
        isSpeakingRef.current ||
        isStreamingAiRef.current
      ) {
        return
      }
      const clean = stripFillerWords(data.text)
      setPartialText(clean)
      if (clean) armSilenceTimer()
    },
    onCommittedTranscript: (data) => {
      if (
        !micEnabledRef.current ||
        isPausedRef.current ||
        isSpeakingRef.current ||
        isStreamingAiRef.current
      ) {
        return
      }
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

    turnSeqRef.current += 1
    const userTurnId = `u-${turnSeqRef.current}`
    const currentTurns = turnsRef.current
    const historyForApi = currentTurns.map((t) => ({
      role: t.speaker === 'Ace' ? ('assistant' as const) : ('user' as const),
      content: t.text,
    }))

    const withUserTurn: RoomTurn[] = [
      ...currentTurns,
      { id: userTurnId, speaker: 'You', text: clean },
    ]
    turnsRef.current = withUserTurn
    setTurns(withUserTurn)

    try {
      const response = await fetch('/api/interviews/live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: clean,
          history: historyForApi,
          resumeId: setup?.resumeId ?? undefined,
          targetRole,
          interviewType: setup?.interviewType,
          jobDescription: setup?.jobDescription,
          interviewMode,
          questionCount: totalQuestions,
          durationMinutes,
          language,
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
        turnSeqRef.current += 1
        const withAiTurn: RoomTurn[] = [
          ...turnsRef.current,
          { id: `a-${turnSeqRef.current}`, speaker: 'Ace', text: finalReply },
        ]
        turnsRef.current = withAiTurn
        setTurns(withAiTurn)
        const wasFinalQuestion =
          interviewMode === 'questions' && questionIndexRef.current >= totalQuestions
        if (!wasFinalQuestion) {
          const nextQ =
            interviewMode === 'questions'
              ? Math.min(totalQuestions, questionIndexRef.current + 1)
              : questionIndexRef.current + 1
          questionIndexRef.current = nextQ
          setQuestionIndex(nextQ)
        }
        await speakAce(finalReply)
        if (wasFinalQuestion) {
          void handleEndInterview()
        }
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Streaming failed')
    } finally {
      isStreamingAiRef.current = false
      setIsStreamingAi(false)
      setStreamingReply('')
    }
  }

  async function requestAiOpening() {
    isStreamingAiRef.current = true
    setIsStreamingAi(true)
    setStreamingReply('')
    setErrorMessage(null)

    try {
      const finalReply = openingPromiseRef.current
        ? await openingPromiseRef.current
        : ''

      if (finalReply) {
        const openingTurn: RoomTurn[] = [{ id: 'q-1', speaker: 'Ace', text: finalReply }]
        turnsRef.current = openingTurn
        setTurns(openingTurn)
        await speakAce(finalReply)
      }
    } catch (error) {
      openingPromiseRef.current = null
      setErrorMessage(error instanceof Error ? error.message : 'Unable to start interview')
    } finally {
      isStreamingAiRef.current = false
      setIsStreamingAi(false)
      setStreamingReply('')
    }
  }

  async function startHinglishWhisperLoop() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const audioCtx = new AudioContext()
    const source = audioCtx.createMediaStreamSource(stream)
    const analyser = audioCtx.createAnalyser()
    analyser.fftSize = 512
    source.connect(analyser)
    const data = new Uint8Array(analyser.frequencyBinCount)

    let chunks: BlobPart[] = []
    let recorder = new MediaRecorder(stream)
    let hasSpeech = false
    let lastSpeechAt = 0
    let stopped = false

    const startNewSegment = () => {
      if (stopped) return
      chunks = []
      hasSpeech = false
      recorder = new MediaRecorder(stream)
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data)
      }
      recorder.onstop = async () => {
        const recorded = chunks
        chunks = []
        if (stopped || recorded.length === 0) return
        const blob = new Blob(recorded, { type: recorder.mimeType || 'audio/webm' })
        startNewSegment()
        if (blob.size < 1200) return
        try {
          const formData = new FormData()
          formData.append('audio', blob, 'speech.webm')
          formData.append('language', 'hinglish')
          const { data: sttData } = await axios.post<{ text: string }>('/api/voice/stt', formData)
          const clean = stripFillerWords(sttData.text ?? '')
          if (clean && micEnabledRef.current && !isPausedRef.current) {
            void sendAnswerToAi(clean)
          }
        } catch {
          // Ignore transient STT segment failure and continue listening
        }
      }
      recorder.start(250)
    }

    startNewSegment()

    const intervalId = window.setInterval(() => {
      if (
        stopped ||
        !micEnabledRef.current ||
        isPausedRef.current ||
        isSpeakingRef.current ||
        isStreamingAiRef.current
      ) {
        return
      }
      analyser.getByteTimeDomainData(data)
      let sum = 0
      for (let i = 0; i < data.length; i += 1) {
        const v = (data[i]! - 128) / 128
        sum += v * v
      }
      const rms = Math.sqrt(sum / data.length)
      if (rms > 0.022) {
        hasSpeech = true
        lastSpeechAt = Date.now()
        setPartialText('Listening...')
      } else if (hasSpeech && Date.now() - lastSpeechAt >= SILENCE_AUTO_SEND_MS) {
        hasSpeech = false
        setPartialText('')
        if (recorder.state === 'recording') {
          recorder.stop()
        }
      }
    }, 150)

    hinglishCleanupRef.current = () => {
      stopped = true
      window.clearInterval(intervalId)
      if (recorder.state === 'recording') recorder.stop()
      stream.getTracks().forEach((t) => t.stop())
      void audioCtx.close()
    }
  }

  async function handleJoinRoom() {
    setErrorMessage(null)
    setHasJoined(true)
    await startMic()

    if (language === 'hinglish') {
      try {
        await startHinglishWhisperLoop()
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : 'Could not start Hinglish mic')
      }
    } else {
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
    }

    void requestAiOpening()
  }

  function handleToggleMic() {
    if (micEnabled) {
      micEnabledRef.current = false
      clearSilenceTimer()
      setPartialText('')
    } else {
      micEnabledRef.current = true
    }
    toggleMic()
  }

  function handleTogglePause() {
    setIsPaused((prev) => {
      const next = !prev
      isPausedRef.current = next
      if (next) {
        clearSilenceTimer()
        setPartialText('')
        audioRef.current?.pause()
      }
      return next
    })
  }

  async function handleEndInterview() {
    clearSilenceTimer()
    hinglishCleanupRef.current?.()
    hinglishCleanupRef.current = null
    scribe.disconnect()
    stopMedia()
    audioRef.current?.pause()

    setIsFinishing(true)
    setErrorMessage(null)

    try {
      const { data } = await axios.post<{
        report: Omit<CompletionReport, 'creditsCharged' | 'creditsBalance'>
        creditsCharged: number
        creditsBalance: number | null
      }>('/api/interviews/complete', {
        interviewId: setup?.interviewId ?? null,
        resumeId: setup?.resumeId ?? null,
        targetRole,
        interviewType: setup?.interviewType,
        jobDescription: setup?.jobDescription,
        durationSeconds: elapsedSeconds,
        totalQuestions: interviewMode === 'questions' ? totalQuestions : questionIndex,
        turns: turns.map((t) => ({ speaker: t.speaker, text: t.text })),
      })

      setCompletion({
        ...data.report,
        creditsCharged: data.creditsCharged,
        creditsBalance: data.creditsBalance,
      })
      clearSession()

      void queryClient.invalidateQueries({ queryKey: USER_INTERVIEWS_QUERY_KEY })
      void queryClient.invalidateQueries({ queryKey: DASHBOARD_INSIGHTS_QUERY_KEY })
      void queryClient.invalidateQueries({ queryKey: ['user'] })
    } catch (error) {
      const msg =
        error instanceof AxiosError
          ? (error.response?.data as { error?: string } | undefined)?.error ?? error.message
          : 'Unable to save interview report'
      setErrorMessage(msg)
      setCompletion({
        overallScore: 0,
        strengths: ['Completed live interview session.'],
        areasOfImprovement: ['Report generation failed—please check your connection and retry.'],
        topicSummary: msg,
        correctAnswersCount: 0,
        totalQuestions,
        creditsCharged: 0,
        creditsBalance: null,
      })
    } finally {
      setIsFinishing(false)
    }
  }

  const isWaveActive =
    hasJoined &&
    !isPaused &&
    micEnabled &&
    (isSpeaking || Boolean(partialText) || Boolean(committedText))

  return (
    <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-5 lg:grid-cols-12">
    
      <section className="relative flex min-h-[580px] flex-col justify-between overflow-hidden rounded-3xl border border-neutral-200 bg-neutral-100 p-4 sm:p-6 lg:col-span-8">
   
        <header className="relative z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white/90 px-4 py-2.5 backdrop-blur-md">
          <div className="flex items-center gap-2.5 font-mono text-xs tabular-nums text-neutral-800">
            <span
              className={`size-2 rounded-full ${
                hasJoined && !isPaused ? 'bg-red-500' : 'bg-neutral-400'
              }`}
            />
            <span>{hasJoined ? (isPaused ? 'Paused' : 'Recording') : 'Ready'}</span>
            <span className="text-neutral-500">
              {interviewMode === 'duration'
                ? `${formatTimer(elapsedSeconds)} / ${formatTimer(durationMinutes * 60)}`
                : formatTimer(elapsedSeconds)}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-xs tabular-nums text-neutral-700">
              {questionIndex === 0
                ? 'Intro'
                : interviewMode === 'questions'
                  ? `Q${questionIndex}/${totalQuestions}`
                  : `Q${questionIndex}`}
            </span>
            {interviewMode === 'questions' && (
              <div className="hidden items-center gap-1 sm:flex">
                {Array.from({ length: totalQuestions }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-1.5 w-4 rounded-full transition-colors ${
                      idx < questionIndex ? 'bg-brand' : 'bg-neutral-300'
                    }`}
                  />
                ))}
              </div>
            )}
            {hasJoined && !completion && !isFinishing && (
              <button
                type="button"
                onClick={handleTogglePause}
                aria-label={isPaused ? 'Resume interview' : 'Pause interview'}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-neutral-200 bg-neutral-50 px-3 font-mono text-xs text-neutral-700 transition-colors hover:bg-neutral-100"
              >
                {isPaused ? (
                  <>
                    <IconPlayerPlay aria-hidden="true" className="size-3.5" />
                    Resume
                  </>
                ) : (
                  <>
                    <IconPlayerPause aria-hidden="true" className="size-3.5" />
                    Pause
                  </>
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
              {isStreamingAi ? (
                <ShimmerText>Thinking...</ShimmerText>
              ) : isSpeaking ? (
                'Speaking...'
              ) : (
                'Interviewer'
              )}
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

        {/* Fullscreen Completion Report Modal */}
        <AnimatePresence>
          {(isFinishing || completion) && (
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Interview evaluation report"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/50 p-4 backdrop-blur-sm sm:p-6"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.97, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 10 }}
                className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-neutral-200 bg-white p-6 text-neutral-900 shadow-2xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:p-8"
              >
                {isFinishing ? (
                  <div className="flex min-h-[360px] flex-col items-center justify-center text-center">
                    <div className="flex size-14 items-center justify-center rounded-2xl bg-brand/10 text-brand">
                      <IconLoader2 aria-hidden="true" className="size-7 animate-spin" />
                    </div>
                    <h2 className="mt-5 font-display text-2xl font-semibold text-neutral-900">
                      Evaluating your interview...
                    </h2>
                    <p className="mt-2 max-w-md font-mono text-xs leading-6 text-neutral-600">
                      Ace is reviewing your transcript against {targetRole}, calculating your score, and saving this session to My Interviews and Transcriptions.
                    </p>
                  </div>
                ) : completion ? (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-200 pb-5">
                      <div>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 font-mono text-[11px] font-semibold text-emerald-800">
                          <span className="size-1.5 rounded-full bg-emerald-600" />
                          INTERVIEW COMPLETE
                        </span>
                        <h2 className="mt-3 font-display text-2xl font-semibold text-neutral-900 sm:text-3xl">
                          {targetRole} Evaluation
                        </h2>
                        <p className="mt-1 font-mono text-xs text-neutral-600">
                          Duration: {formatTimer(elapsedSeconds)} · Questions: {questionIndex}/{completion.totalQuestions}
                          {completion.creditsCharged > 0
                            ? ` · ${completion.creditsCharged} credits used`
                            : ''}
                          {completion.creditsBalance !== null
                            ? ` (${completion.creditsBalance} left)`
                            : ''}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => router.push('/dashboard/interviews')}
                        aria-label="Back to My Interviews"
                        className="flex size-9 cursor-pointer items-center justify-center rounded-full border border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100"
                      >
                        <IconX aria-hidden="true" className="size-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
                      <div className="flex flex-col items-center justify-center rounded-2xl border border-neutral-200 bg-neutral-50 p-6 text-center md:col-span-4">
                        <div className="flex size-28 items-center justify-center rounded-full border-4 border-brand/25 bg-white">
                          <div>
                            <p className="font-display text-4xl font-bold tabular-nums text-neutral-900">
                              {completion.overallScore}
                            </p>
                            <p className="font-mono text-xs text-neutral-500">/ 100</p>
                          </div>
                        </div>
                        <p className="mt-4 font-display text-base font-semibold text-neutral-900">
                          Overall Score
                        </p>
                        <p className="mt-1 font-mono text-xs text-neutral-600">
                          {completion.correctAnswersCount} strong technical responses
                        </p>
                      </div>

                      <div className="rounded-2xl border border-neutral-200 bg-neutral-50/70 p-5 md:col-span-8">
                        <p className="flex items-center gap-1.5 font-mono text-xs font-semibold text-brand">
                          <IconSparkles aria-hidden="true" className="size-4" />
                          SESSION SUMMARY
                        </p>
                        <p className="mt-2 font-mono text-xs leading-6 text-neutral-800 sm:text-sm">
                          {completion.topicSummary}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                      <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-5">
                        <h3 className="font-display text-sm font-semibold text-emerald-950">
                          Strengths
                        </h3>
                        <ul className="mt-3 space-y-2">
                          {completion.strengths.map((item) => (
                            <li key={item} className="flex items-start gap-2 font-mono text-xs leading-5 text-neutral-800">
                              <IconCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="rounded-2xl border border-amber-200/80 bg-amber-50/40 p-5">
                        <h3 className="font-display text-sm font-semibold text-amber-950">
                          Areas to Improve
                        </h3>
                        <ul className="mt-3 space-y-2">
                          {completion.areasOfImprovement.map((item) => (
                            <li key={item} className="flex items-start gap-2 font-mono text-xs leading-5 text-neutral-800">
                              <IconAlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-600" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-3 border-t border-neutral-200 pt-5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => router.push('/dashboard/transcriptions')}
                      >
                        View transcriptions
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => router.push('/dashboard/interviews')}
                      >
                        Back to My Interviews
                      </Button>
                    </div>
                  </div>
                ) : null}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Bottom Controls Dock */}
        <div className="relative z-10 flex justify-center">
          {hasJoined && (
            <div className="inline-flex items-center gap-3 rounded-full border border-neutral-200 bg-white/95 px-3 py-2 shadow-sm backdrop-blur-md">
              <button
                type="button"
                onClick={handleToggleMic}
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
                onClick={() => void handleEndInterview()}
                aria-label="End interview"
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-red-500 px-3.5 font-mono text-xs font-medium text-white transition-colors hover:bg-red-600"
              >
                <IconPhoneOff aria-hidden="true" className="size-4" />
                End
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
                ? 'Auto-sends after 2s of silence'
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

            {isStreamingAi && !streamingReply && (
              <div className="rounded-2xl border border-brand/20 bg-brand/[0.04] p-3 font-mono text-xs leading-5">
                <span className="mb-0.5 block text-[10px] font-semibold text-brand">
                  Ace
                </span>
                <ShimmerText>Thinking...</ShimmerText>
              </div>
            )}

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
