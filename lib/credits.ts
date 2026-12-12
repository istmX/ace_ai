import { prisma } from '@/lib/db'

type CreditChargeResult =
  | { ok: true; creditsBalance: number; totalCreditsUsed: number }
  | { ok: false; creditsBalance: number }

/**
 * Atomically deducts credits if the user has sufficient balance.
 * Prevents race conditions across concurrent requests.
 */
export async function consumeUserCredits(
  dbUserId: string,
  cost: number,
): Promise<CreditChargeResult> {
  if (cost <= 0) {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: dbUserId },
      select: { creditsBalance: true, totalCreditsUsed: true },
    })
    return { ok: true, ...user }
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.updateMany({
      where: {
        id: dbUserId,
        creditsBalance: { gte: cost },
      },
      data: {
        creditsBalance: { decrement: cost },
        totalCreditsUsed: { increment: cost },
      },
    })

    const current = await tx.user.findUniqueOrThrow({
      where: { id: dbUserId },
      select: { creditsBalance: true, totalCreditsUsed: true },
    })

    if (updated.count === 0) {
      return { ok: false, creditsBalance: current.creditsBalance }
    }

    return {
      ok: true,
      creditsBalance: current.creditsBalance,
      totalCreditsUsed: current.totalCreditsUsed,
    }
  })
}
