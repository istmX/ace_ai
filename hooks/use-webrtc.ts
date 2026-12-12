'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export function useWebRtcMedia() {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const audioStreamRef = useRef<MediaStream | null>(null)
  const videoStreamRef = useRef<MediaStream | null>(null)

  const [cameraEnabled, setCameraEnabled] = useState(false)
  const [micEnabled, setMicEnabled] = useState(true)
  const [permissionError, setPermissionError] = useState<string | null>(null)

  const stopMedia = useCallback(() => {
    audioStreamRef.current?.getTracks().forEach((track) => track.stop())
    audioStreamRef.current = null
    videoStreamRef.current?.getTracks().forEach((track) => track.stop())
    videoStreamRef.current = null
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraEnabled(false)
  }, [])

  const startMic = useCallback(async () => {
    setPermissionError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
      audioStreamRef.current = stream
      setMicEnabled(true)
      return true
    } catch {
      setPermissionError('Microphone permission was denied. You can still type your answers.')
      setMicEnabled(false)
      return false
    }
  }, [])

  const toggleCamera = useCallback(async () => {
    setPermissionError(null)
    if (cameraEnabled) {
      videoStreamRef.current?.getTracks().forEach((track) => track.stop())
      videoStreamRef.current = null
      if (videoRef.current) {
        videoRef.current.srcObject = null
      }
      setCameraEnabled(false)
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
      })
      videoStreamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
      }
      setCameraEnabled(true)
    } catch {
      setPermissionError('Camera permission was denied.')
      setCameraEnabled(false)
    }
  }, [cameraEnabled])

  const toggleMic = useCallback(() => {
    const next = !micEnabled
    audioStreamRef.current?.getAudioTracks().forEach((track) => {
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
    cameraEnabled,
    micEnabled,
    permissionError,
    startMic,
    stopMedia,
    toggleCamera,
    toggleMic,
  }
}
