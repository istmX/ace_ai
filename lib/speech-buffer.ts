import {
  DEVANAGARI_AND_NON_LATIN_REGEX,
  FILLER_WORDS_REGEX,
  LEADING_DISCOURSE_FILLER_REGEX,
  SPEECH_BUFFER_DEFAULTS,
} from '@/lib/constants'

const PHONETIC_TECH_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\b(zutsnatd|zutsand|zutstand)\b/gi, 'Zustand'],
  [/\b(taiwlind|talwind)\b/gi, 'Tailwind'],
  [/\b(shad\s*cn|shared\s*cn)\b/gi, 'shadcn'],
  [/\bnext\s+js\b/gi, 'Next.js'],
]

export function stripFillerWords(text: string): string {
  const withoutDevanagari = text.replace(DEVANAGARI_AND_NON_LATIN_REGEX, ' ')
  let cleaned = withoutDevanagari
    .replace(FILLER_WORDS_REGEX, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(LEADING_DISCOURSE_FILLER_REGEX, '')
    .replace(/\s+\blike\b[,.]*$/i, '')
    .replace(/^[,.\s-]+/, '')
    .trim()

  for (const [pattern, replacement] of PHONETIC_TECH_REPLACEMENTS) {
    cleaned = cleaned.replace(pattern, replacement)
  }

  return cleaned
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
    this.maxChunkChars = options?.maxChunkChars ?? SPEECH_BUFFER_DEFAULTS.maxChunkChars
    this.overlapChars = options?.overlapChars ?? SPEECH_BUFFER_DEFAULTS.overlapChars
    this.maxWindowChunks = options?.maxWindowChunks ?? SPEECH_BUFFER_DEFAULTS.maxWindowChunks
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
