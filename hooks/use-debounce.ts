'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Debounces a rapidly changing value (e.g. search input or live transcript preview).
 */
export function useDebounce<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs)
    return () => window.clearTimeout(timer)
  }, [value, delayMs])

  return debounced
}

/**
 * Throttles a callback so it fires at most once per `intervalMs`.
 */
export function useThrottledCallback<Args extends unknown[]>(
  callback: (...args: Args) => void,
  intervalMs = 400,
) {
  const lastRunRef = useRef(0)
  const callbackRef = useRef(callback)

  useEffect(() => {
    callbackRef.current = callback
  }, [callback])

  return useCallback(
    (...args: Args) => {
      const now = Date.now()
      if (now - lastRunRef.current < intervalMs) return
      lastRunRef.current = now
      callbackRef.current(...args)
    },
    [intervalMs],
  )
}
