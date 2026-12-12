import { Files } from 'files-sdk'
import { neon } from 'files-sdk/neon'

export const uploadsBucket = new Files({
  adapter: neon({ bucket: 'uploads' }),
})

export function buildResumeStorageKey(userId: string, fileName: string): string {
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_')
  return `resumes/${userId}/${Date.now()}-${safeName}`
}
