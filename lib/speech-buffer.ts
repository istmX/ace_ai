const FILLER_REGEX = /\b(um+|uh+|er+|ah+|hmm+|uh-huh|you know|i mean)\b[,.]*/gi

export function stripFillerWords(text: string): string {
  return text.replace(FILLER_REGEX, ' ').replace(/\s+/g, ' ').trim()
}

export class SpeechChunkBuffer {
  private pending = ''
  private readonly queue: string[] = []
  private readonly seen = new Set<string>()
  private readonly maxChunkChars: number
  private readonly overlapChars: number
  private readonly maxWindowChunks: number

  constructor(options?: {
    maxChunkChars?: number
    overlapChars?: number
    maxWindowChunks?: number
  }) {
    this.maxChunkChars = options?.maxChunkChars ?? 260
    this.overlapChars = options?.overlapChars ?? 48
    this.maxWindowChunks = options?.maxWindowChunks ?? 32
  }

  private enqueue(chunk: string): string | null {
    const normalized = chunk.trim().replace(/\s+/g, ' ')
    if (!normalized) return null

    const key = normalized.toLowerCase()
    if (this.seen.has(key)) return null

    this.seen.add(key)
    this.queue.push(normalized)

    if (this.queue.length > this.maxWindowChunks) {
      const evicted = this.queue.shift()
      if (evicted) this.seen.delete(evicted.toLowerCase())
    }

    return normalized
  }

  
  push(segment: string): string[] {
    const clean = stripFillerWords(segment)
    if (!clean) return []

    this.pending = this.pending ? `${this.pending} ${clean}` : clean
    const emitted: string[] = []

    while (this.pending.length >= this.maxChunkChars) {
      const sliceWindow = this.pending.slice(0, this.maxChunkChars)
      const sentenceEnd = Math.max(
        sliceWindow.lastIndexOf('. '),
        sliceWindow.lastIndexOf('? '),
        sliceWindow.lastIndexOf('! '),
      )
      const splitAt =
        sentenceEnd > Math.floor(this.maxChunkChars * 0.45)
          ? sentenceEnd + 1
          : sliceWindow.lastIndexOf(' ') > 40
            ? sliceWindow.lastIndexOf(' ')
            : this.maxChunkChars

      const chunkText = this.pending.slice(0, splitAt).trim()
      const added = this.enqueue(chunkText)
      if (added) emitted.push(added)

      const tailStart = Math.max(0, splitAt - this.overlapChars)
      this.pending = this.pending.slice(tailStart).trim()
    }

    return emitted
  }


  flush(): string[] {
    const added = this.enqueue(this.pending)
    this.pending = ''
    return added ? [added] : []
  }

  getAll(): string[] {
    return [...this.queue]
  }

  reset() {
    this.pending = ''
    this.queue.length = 0
    this.seen.clear()
  }
}
