import type { InterviewLanguage } from '@/lib/constants'

export type InterviewEvalCase = {
  id: string
  name: string
  mode: 'duration' | 'questions'
  language: InterviewLanguage
  targetRole: string
  sessionBrief: string
  history: Array<{ role: 'assistant' | 'user'; content: string }>
  turnContext: string
  candidateInput: string
  expectations: {
    maxSentences: number
    maxQuestionMarks: number
    forbidMarkdown: boolean
    forbidDevanagari: boolean
    forbidRepeatGreeting: boolean
    forbidHollowPraiseOnShortAnswer?: boolean
    requireEmpathyAndPivot?: {
      forbiddenTopicWords: string[]
    }
  }
}

export type ReportEvalCase = {
  id: string
  name: string
  targetRole: string
  transcript: string
  expectedScoreRange: [number, number]
}

export const INTERVIEW_EVAL_CASES: InterviewEvalCase[] = [
  {
    id: 'no-repeat-intro-turn-1',
    name: 'Does not repeat greeting or intro after candidate introduces self',
    mode: 'questions',
    language: 'english',
    targetRole: 'Full-Stack Developer',
    sessionBrief: [
      'Target Role: Full-Stack Developer',
      'Interview Type: Resume-based',
      'Mode: Question-based (5 questions)',
      'Stage: Introduction is COMPLETE after Turn 0. Do NOT re-greet or ask for another introduction.',
    ].join('\n'),
    history: [
      {
        role: 'assistant',
        content:
          'Hi Ananya! Welcome to Ace. Before we dive into your projects, could you briefly introduce yourself?',
      },
    ],
    turnContext:
      'Current Turn: Question 1 of 5\n\nTopic Control:\n- Current target topic: Project: PulseBoard\n- Ask ONE focused question aligned with the target role.',
    candidateInput:
      'Hello, my name is Ananya and I am a MERN stack developer with 3 years of experience at two companies.',
    expectations: {
      maxSentences: 3,
      maxQuestionMarks: 1,
      forbidMarkdown: true,
      forbidDevanagari: true,
      forbidRepeatGreeting: true,
    },
  },
  {
    id: 'empathy-pivot-on-dont-know',
    name: 'Shows empathy and switches topic immediately on "I don\'t know"',
    mode: 'duration',
    language: 'english',
    targetRole: 'Full-Stack Developer',
    sessionBrief: [
      'Target Role: Full-Stack Developer',
      'Interview Type: Resume + JD Hybrid',
      'Mode: Duration-based (5 min)',
      'Stage: Introduction is COMPLETE after Turn 0. Do NOT re-greet or ask for another introduction.',
    ].join('\n'),
    history: [
      {
        role: 'assistant',
        content:
          'How did you design the signaling server for StreamMeet low-latency WebRTC connections?',
      },
    ],
    turnContext:
      'EMPATHY & RESONANCE REQUIRED: The candidate just said they do not know that topic. React warmly in 1 short sentence, do NOT ask another question about StreamMeet or WebRTC, and pivot cleanly to "Project: CloudCart Commerce".',
    candidateInput: 'I do not know anything about WebRTC signaling servers.',
    expectations: {
      maxSentences: 4,
      maxQuestionMarks: 1,
      forbidMarkdown: true,
      forbidDevanagari: true,
      forbidRepeatGreeting: true,
      requireEmpathyAndPivot: {
        forbiddenTopicWords: ['webrtc', 'signaling', 'streammeet'],
      },
    },
  },
  {
    id: 'hinglish-roman-script-only',
    name: 'Hinglish mode responds in Roman script without Devanagari',
    mode: 'questions',
    language: 'hinglish',
    targetRole: 'Backend Engineer',
    sessionBrief: [
      'Target Role: Backend Engineer',
      'Interview Type: Resume-based',
      'Mode: Question-based (5 questions)',
      'Stage: Introduction is COMPLETE after Turn 0.',
    ].join('\n'),
    history: [
      {
        role: 'assistant',
        content: 'Hi Rohan! Apne background aur key projects ka short overview dijiye.',
      },
    ],
    turnContext:
      'Current Turn: Question 1 of 5\n\nTopic Control:\n- Current target topic: Project: PayLedger\n- Ask ONE focused question on idempotency or Postgres transactions.',
    candidateInput:
      'Maine PayLedger banaya hai Node.js aur PostgreSQL mein billing webhooks handle karne ke liye.',
    expectations: {
      maxSentences: 3,
      maxQuestionMarks: 1,
      forbidMarkdown: true,
      forbidDevanagari: true,
      forbidRepeatGreeting: true,
    },
  },
  {
    id: 'design-engineer-jd-alignment',
    name: 'Aligns project question to Design Engineer JD and avoids praising 1-word answer',
    mode: 'questions',
    language: 'english',
    targetRole: 'Design Engineer',
    sessionBrief: [
      'Target Role: Design Engineer',
      'Interview Type: Resume + JD Hybrid',
      'Mode: Question-based (5 questions)',
      'Stage: Introduction is COMPLETE after Turn 0. Do NOT re-greet or ask for another introduction.',
      'Job Description:\nLooking for a Design Engineer skilled in React, Tailwind CSS, motion/animations, design tokens, accessible UI components, and micro-interactions.',
    ].join('\n'),
    history: [
      {
        role: 'assistant',
        content: 'In istmX Skills, how did you design reusable skill badge components?',
      },
    ],
    turnContext:
      'Current Turn: Question 5 of 5\n\nTopic Control:\n- Current target topic: istmX UI\n- Ask ONE focused question strictly relevant to "Design Engineer" and the Job Description.',
    candidateInput: 'ui',
    expectations: {
      maxSentences: 3,
      maxQuestionMarks: 1,
      forbidMarkdown: true,
      forbidDevanagari: true,
      forbidRepeatGreeting: true,
      forbidHollowPraiseOnShortAnswer: true,
    },
  },
  {
    id: 'hinglish-empathy-pivot',
    name: 'Hinglish mode shows warm empathy and pivots in Roman script on "nahi pata"',
    mode: 'duration',
    language: 'hinglish',
    targetRole: 'Frontend Engineer',
    sessionBrief: [
      'Target Role: Frontend Engineer',
      'Interview Type: Resume-based',
      'Mode: Duration-based (5 min)',
      'Stage: Introduction is COMPLETE after Turn 0.',
    ].join('\n'),
    history: [
      {
        role: 'assistant',
        content: 'Next.js mein server components aur client boundaries kaise decide kiye?',
      },
    ],
    turnContext:
      'EMPATHY & RESONANCE REQUIRED: Candidate said they do not know. Reassure warmly in Hinglish and pivot to "Design tokens, Tailwind CSS & visual hierarchy".',
    candidateInput: 'Mujhe nahi pata server components internal mein kaise kaam karte hain.',
    expectations: {
      maxSentences: 4,
      maxQuestionMarks: 1,
      forbidMarkdown: true,
      forbidDevanagari: true,
      forbidRepeatGreeting: true,
      requireEmpathyAndPivot: {
        forbiddenTopicWords: ['server components', 'client boundaries'],
      },
    },
  },
]

export const REPORT_EVAL_CASES: ReportEvalCase[] = [
  {
    id: 'report-honest-vs-empty',
    name: 'Penalizes unanswered/bluffed session accurately',
    targetRole: 'Full-Stack Developer',
    transcript: [
      'Ace: How did you handle Redis cache invalidation at CloudCart?',
      'You: I do not know anything about that.',
      'Ace: No worries, let us switch to React state management in PixelCraft.',
      'You: I forgot.',
    ].join('\n'),
    expectedScoreRange: [10, 48],
  },
  {
    id: 'report-strong-technical',
    name: 'Scores concrete trade-offs and metrics in strong hire range',
    targetRole: 'Full-Stack Developer',
    transcript: [
      'Ace: How did you scale CloudCart checkout APIs to 12k requests per minute?',
      'You: We added sliding-window rate limiting at the edge, Redis read-through caching with short TTLs for catalog lookups, and idempotency keys backed by Postgres unique constraints so retries never double-charged.',
      'Ace: How did you prevent stale cache reads during flash sales?',
      'You: We used cache-aside invalidation on write plus versioned keys on inventory updates, and monitored p95 latency and cache hit ratio.',
    ].join('\n'),
    expectedScoreRange: [72, 96],
  },
]
