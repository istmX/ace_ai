import { Redis } from '@upstash/redis'

const hasUpstashConfig = Boolean(
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN,
)

export const redis = hasUpstashConfig ? Redis.fromEnv() : null

type MemoryEntry = {
  value: string
  expiresAt: number
}

const MAX_MEMORY_ENTRIES = 200
const memoryCache = new Map<string, MemoryEntry>()

function setMemoryEntry(key: string, value: string, ttlSeconds: number) {
  if (memoryCache.has(key)) {
    memoryCache.delete(key)
  } else if (memoryCache.size >= MAX_MEMORY_ENTRIES) {
    // Evict oldest entry in O(1) using Map insertion order
    const oldestKey = memoryCache.keys().next().value
    if (oldestKey !== undefined) {
      memoryCache.delete(oldestKey)
    }
  }

  memoryCache.set(key, {
    value,
    expiresAt: Date.now() + ttlSeconds * 1000,
  })
}

export async function getCachedJson<T>(key: string): Promise<T | null> {
  const local = memoryCache.get(key)
  if (local) {
    if (local.expiresAt > Date.now()) {
      // Refresh LRU position
      memoryCache.delete(key)
      memoryCache.set(key, local)
      return JSON.parse(local.value) as T
    }
    memoryCache.delete(key)
  }

  if (!redis) return null

  try {
    const raw = await redis.get<string>(key)
    if (!raw) return null
    const parsed = typeof raw === 'string' ? (JSON.parse(raw) as T) : (raw as T)
    setMemoryEntry(key, JSON.stringify(parsed), 60)
    return parsed
  } catch {
    return null
  }
}

export async function setCachedJson<T>(
  key: string,
  value: T,
  ttlSeconds = 300,
): Promise<void> {
  const serialized = JSON.stringify(value)
  setMemoryEntry(key, serialized, ttlSeconds)

  if (!redis) return

  try {
    await redis.set(key, serialized, { ex: ttlSeconds })
  } catch {
    // Non-fatal: in-memory cache still holds the entry
  }
}
