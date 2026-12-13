export const INTERVIEW_TYPES = [
  'Resume-based',
  'Resume + JD Hybrid',
  'Job Role',
  'System Design',
  'Behavioral',
] as const

export const INTERVIEW_LANGUAGES = [
  { id: 'english', label: 'English' },
  { id: 'hinglish', label: 'Hinglish' },
] as const

export type InterviewLanguage = (typeof INTERVIEW_LANGUAGES)[number]['id']

export const INTERVIEW_MODES = [
  { id: 'duration', label: 'Duration-based' },
  { id: 'questions', label: 'Question-based' },
] as const

export type InterviewMode = (typeof INTERVIEW_MODES)[number]['id']

export const QUESTION_COUNTS = [3, 5, 8, 10, 12] as const
export const DURATION_OPTIONS = [2, 5, 10, 15, 20] as const

export const SILENCE_AUTO_SEND_MS = 3000
export const SARAH_VOICE_ID = 'EXAVITQu4vr4xnSDxMaL'
export const WAVE_BARS = [14, 22, 16, 28, 18, 26, 12, 24, 18, 14] as const

export const INTERVIEW_SESSION_CREDIT_COST = 100
export const DEFAULT_QUESTION_COUNT = 5
export const DEFAULT_DURATION_MINUTES = 5

export const DEVANAGARI_AND_NON_LATIN_REGEX =
  /[\u0900-\u097F\u0980-\u0DFF\u0600-\u06FF\u4E00-\u9FFF]+/g

export const FILLER_WORDS_REGEX =
  /\b(um+|uh+|er+|ah+|eh+|oh+|hmm+|mm+|mhm+|uh-huh|you know|i mean|sort of|kind of|basically|literally)\b[,.]*/gi

export const LEADING_DISCOURSE_FILLER_REGEX =
  /^(?:(?:so|well|okay|ok|like|actually|right)[,\s]+)+/i

export const SPEECH_BUFFER_DEFAULTS = {
  maxChunkChars: 260,
  overlapChars: 48,
  maxWindowChunks: 32,
} as const
