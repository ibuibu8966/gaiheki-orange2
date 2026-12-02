import { rootCertificates } from 'node:tls'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client'
import { supabaseDatabaseCa } from '../src/infrastructure/database/supabase-database-ca'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

function createPrismaClient() {
  const connectionString = process.env.DATABASE_URL
  const url = connectionString ? new URL(connectionString) : undefined
  const hostname = url?.hostname.toLowerCase()
  const isSupabase = hostname?.endsWith('.pooler.supabase.com') || hostname?.endsWith('.supabase.co')
  const hasCustomCertificate = ['sslrootcert', 'sslcert', 'sslkey'].some(
    parameter => url?.searchParams.has(parameter),
  )
  const useSupabaseCa = url && isSupabase && !hasCustomCertificate
  if (useSupabaseCa) {
    // node-postgres lets URL SSL options replace the driver's CA configuration.
    url.searchParams.delete('sslmode')
    url.searchParams.delete('ssl')
  }

  const connectionLimit = Number(url?.searchParams.get('connection_limit'))
  const connectTimeout = Number(url?.searchParams.get('connect_timeout') ?? 5)
  const adapter = new PrismaPg({
    connectionString: url?.toString(),
    connectionTimeoutMillis: connectTimeout * 1000,
    max: connectionLimit > 0 ? connectionLimit : undefined,
    ssl: useSupabaseCa
      ? { ca: [...rootCertificates, supabaseDatabaseCa], rejectUnauthorized: true }
      : undefined,
  }, { schema: url?.searchParams.get('schema') ?? undefined })

  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
  })
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient()

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma
