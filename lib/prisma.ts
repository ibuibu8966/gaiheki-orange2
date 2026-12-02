import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

function createPrismaClient() {
  const connectionString = process.env.DATABASE_URL
  const url = connectionString ? new URL(connectionString) : undefined
  const hostname = url?.hostname.toLowerCase()
  if (
    url && !url.searchParams.has('sslmode') &&
    (hostname?.endsWith('.pooler.supabase.com') || hostname?.endsWith('.supabase.co'))
  ) {
    url.searchParams.set('sslmode', 'verify-full')
  }

  const connectionLimit = Number(url?.searchParams.get('connection_limit'))
  const connectTimeout = Number(url?.searchParams.get('connect_timeout') ?? 5)
  const adapter = new PrismaPg({
    connectionString: url?.toString(),
    connectionTimeoutMillis: connectTimeout * 1000,
    max: connectionLimit > 0 ? connectionLimit : undefined,
  }, { schema: url?.searchParams.get('schema') ?? undefined })

  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
  })
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient()

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma
