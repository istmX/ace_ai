'use client'

import { useEffect, useId, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  IconCheck,
  IconFileText,
  IconLoader2,
  IconUpload,
  IconX,
} from '@tabler/icons-react'
import { InlineIcon } from '@/components/ui/inline-icon'
import { DotGridBackdrop } from '@/components/dashboard/practice/dot-grid-backdrop'

const MAX_FILE_BYTES = 5 * 1024 * 1024
const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1]

type UploadPhase = 'idle' | 'uploading' | 'ready' | 'error'

type PdfUploaderProps = {
  file: File | null
  onFileChange: (file: File | null) => void
  onUploadStateChange?: (isUploading: boolean) => void
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function PdfUploader({
  file,
  onFileChange,
  onUploadStateChange,
}: PdfUploaderProps) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const timerRef = useRef<number | null>(null)
  const dragDepthRef = useRef(0)

  const [isDragging, setIsDragging] = useState(false)
  const [isHovered, setIsHovered] = useState(false)
  const [phase, setPhase] = useState<UploadPhase>(file ? 'ready' : 'idle')
  const [progress, setProgress] = useState(file ? 100 : 0)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current)
      }
    }
  }, [])

  function clearTimer() {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
  }

  function startUploadAnimation(selectedFile: File) {
    clearTimer()
    setErrorMessage(null)
    setPhase('uploading')
    setProgress(8)
    onFileChange(selectedFile)
    onUploadStateChange?.(true)

    let current = 8
    timerRef.current = window.setInterval(() => {
      current = Math.min(100, current + Math.max(12, Math.round((100 - current) * 0.32)))
      setProgress(current)

      if (current >= 100) {
        clearTimer()
        setPhase('ready')
        onUploadStateChange?.(false)
      }
    }, 90)
  }

  function handleSelectedFile(candidate: File | undefined) {
    if (!candidate) return

    const isPdf =
      candidate.type === 'application/pdf' ||
      candidate.name.toLowerCase().endsWith('.pdf')

    if (!isPdf) {
      clearTimer()
      setPhase('error')
      setProgress(0)
      setErrorMessage('Please select a PDF file (.pdf).')
      onFileChange(null)
      onUploadStateChange?.(false)
      return
    }

    if (candidate.size > MAX_FILE_BYTES) {
      clearTimer()
      setPhase('error')
      setProgress(0)
      setErrorMessage('PDF must be 5 MB or smaller.')
      onFileChange(null)
      onUploadStateChange?.(false)
      return
    }

    startUploadAnimation(candidate)
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    handleSelectedFile(event.target.files?.[0])
    event.target.value = ''
  }

  function handleDragEnter(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault()
    event.stopPropagation()
    dragDepthRef.current += 1
    setIsDragging(true)
  }

  function handleDragOver(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault()
    event.stopPropagation()
    event.dataTransfer.dropEffect = 'copy'
    if (!isDragging) setIsDragging(true)
  }

  function handleDragLeave(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault()
    event.stopPropagation()
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
    if (dragDepthRef.current === 0) {
      setIsDragging(false)
    }
  }

  function handleDrop(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault()
    event.stopPropagation()
    dragDepthRef.current = 0
    setIsDragging(false)
    handleSelectedFile(event.dataTransfer.files?.[0])
  }

  function handleReset() {
    clearTimer()
    setPhase('idle')
    setProgress(0)
    setErrorMessage(null)
    onFileChange(null)
    onUploadStateChange?.(false)
  }

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="application/pdf,.pdf"
        onChange={handleInputChange}
        className="sr-only"
      />

      <motion.button
        type="button"
        onClick={() => inputRef.current?.click()}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        whileHover={{ y: -1 }}
        whileTap={{ scale: 0.99 }}
        transition={{ duration: 0.16, ease: EASE_OUT }}
        aria-describedby={errorMessage ? `${inputId}-error` : undefined}
        className={`group relative flex w-full cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
          isDragging
            ? 'border-brand bg-brand/5'
            : phase === 'error'
              ? 'border-red-300 bg-red-50/40'
              : phase === 'ready'
                ? 'border-brand/40 bg-brand/[0.03]'
                : 'border-neutral-300 bg-neutral-50/70 hover:border-brand/50 hover:bg-neutral-50'
        }`}
      >
        <DotGridBackdrop active={isHovered || isDragging} />

        <motion.div
          className="relative z-10"
          animate={{
            scale: isDragging ? 1.08 : 1,
            y: isDragging ? -2 : 0,
          }}
          transition={{ type: 'spring', stiffness: 420, damping: 28 }}
        >
          <InlineIcon
            color={phase === 'ready' ? 'var(--status-success)' : 'var(--brand-primary)'}
            className="mx-0 size-11 rounded-2xl"
          >
            <AnimatePresence mode="wait" initial={false}>
              {phase === 'ready' ? (
                <motion.span
                  key="ready-icon"
                  initial={{ scale: 0.75, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.75, opacity: 0 }}
                  transition={{ duration: 0.16, ease: EASE_OUT }}
                >
                  <IconCheck aria-hidden="true" className="size-5" />
                </motion.span>
              ) : (
                <motion.span
                  key="upload-icon"
                  initial={{ scale: 0.75, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.75, opacity: 0 }}
                  transition={{ duration: 0.16, ease: EASE_OUT }}
                >
                  <IconUpload aria-hidden="true" className="size-5" />
                </motion.span>
              )}
            </AnimatePresence>
          </InlineIcon>
        </motion.div>

        <p className="relative z-10 mt-4 font-display text-base font-semibold text-neutral-900">
          {phase === 'uploading'
            ? 'Uploading your PDF...'
            : phase === 'ready' && file
              ? file.name
              : 'Click to upload a PDF resume'}
        </p>

        <p className="relative z-10 mt-1 font-mono text-xs text-neutral-600">
          {phase === 'ready' && file
            ? `${formatFileSize(file.size)} · Click to replace`
            : 'Drag and drop or browse from your device (PDF up to 5 MB)'}
        </p>
      </motion.button>

      <AnimatePresence initial={false}>
        {file && (phase === 'uploading' || phase === 'ready') && (
          <motion.div
            key="pdf-upload-loader"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className="rounded-2xl border border-neutral-200 bg-neutral-50/80 p-3.5"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
                  {phase === 'uploading' ? (
                    <IconLoader2 aria-hidden="true" className="size-4 animate-spin" />
                  ) : (
                    <IconFileText aria-hidden="true" className="size-4" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="truncate font-mono text-xs font-medium text-neutral-900">
                    {file.name}
                  </p>
                  <p className="font-mono text-[11px] text-neutral-600">
                    {phase === 'uploading'
                      ? `Uploading PDF · ${progress}%`
                      : `${formatFileSize(file.size)} · Ready`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleReset}
                aria-label="Remove PDF"
                className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-200/70 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-focus"
              >
                <IconX aria-hidden="true" className="size-4" />
              </button>
            </div>

            <div
              role="progressbar"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="PDF upload progress"
              className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-neutral-200"
            >
              <motion.div
                className="h-full rounded-full bg-brand"
                initial={{ width: '0%' }}
                animate={{ width: `${progress}%` }}
                transition={{ duration: 0.14, ease: 'linear' }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {errorMessage && (
        <p
          id={`${inputId}-error`}
          role="alert"
          className="font-mono text-xs text-red-600"
        >
          {errorMessage}
        </p>
      )}
    </div>
  )
}
