import type { AuthProvider, PlanTier } from '@/src/generated/prisma/enums'

export type AppUser = {
  id: string
  clerkId: string
  email: string
  name: string | null
  imageUrl: string | null
  provider: AuthProvider
  plan: PlanTier
  creditsBalance: number
  totalCreditsUsed: number
  createdAt: string
  updatedAt: string
}
