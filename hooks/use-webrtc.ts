'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export function useWebRtcMedia() {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const [cameraEnabled, setCameraEnabled] = useState(true)
  const [micEnabled, setMicEnabled] = useState(true)
  const [permissionError, setPermissionError] = useState<string | null>(null)
  const [isReady, setIsReady] = useState(false)

  const stopMedia = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setIsReady(false)
  }, [])

  const startMedia = useCallback(async () => {
    setPermissionError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
      }
      setCameraEnabled(true)
      setMicEnabled(true)
      setIsReady(true)
      return true
    } catch {
      setPermissionError('Camera or microphone permission was denied. You can still continue with voice/text.')
      setCameraEnabled(false)
      setIsReady(false)
      return false
    }
  }, [])

  const toggleCamera = useCallback(() => {
    const next = !cameraEnabled
    streamRef.current?.getVideoTracks().forEach((track) => {
      track.enabled = next
    })
    setCameraEnabled(next)
  }, [cameraEnabled])

  const toggleMic = useCallback(() => {
    const next = !micEnabled
    streamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = next
    })
    setMicEnabled(next)
  }, [micEnabled])

  useEffect(() => {
    return () => {
      stopMedia()
    }
  }, [stopMedia])

  return {
    videoRef,
    isReady,
    cameraEnabled,
    micEnabled,
    permissionError,
    startMedia,
    stopMedia,
    toggleCamera,
    toggleMic,
  }
}
