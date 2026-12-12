import { prisma } from './db'

async function main() {
  const user = await prisma.user.create({
    data: {
      clerkId: `seed_${Date.now()}`,
      email: `ada-${Date.now()}@example.com`,
      name: 'Ada',
    },
  })
  const found = await prisma.user.findUnique({ where: { id: user.id } })
  console.log('User:', found)

  const [row] = await prisma.$queryRaw<{ version: string }[]>`SELECT version()`
  console.log('Postgres version:', row.version)
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
