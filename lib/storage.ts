import { Files } from 'files-sdk'
import { neon } from 'files-sdk/neon'

let cachedBucket: Files | undefined

function getUploadsBucket(): Files {
  if (!cachedBucket) {
    cachedBucket = new Files({
      adapter: neon({ bucket: 'uploads' }),
    })
  }
  return cachedBucket
}

// Lazy proxy defers neon adapter endpoint check until runtime file access so Next.js build-time route collection succeeds.
export const uploadsBucket: Files = new Proxy({} as Files, {
  get(_target, prop, receiver) {
    const bucket = getUploadsBucket()
    const value = Reflect.get(bucket, prop, receiver)
    return typeof value === 'function' ? value.bind(bucket) : value
  },
})

export function buildResumeStorageKey(userId: string, fileName: string): string {
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_')
  return `resumes/${userId}/${Date.now()}-${safeName}`
}
