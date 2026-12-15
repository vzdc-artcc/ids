import { PrismaClient } from '@/generated/prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'

// The production build loads this module once per server bundle, so the client lives on globalThis.
// Otherwise, every bundle opens its own pool of connections.
const globalForPrisma = global as unknown as {
    prisma?: PrismaClient
}

// Every connection costs memory on the database, and pages run their queries in parallel, so keep the pool small.
// Queries past the cap wait for their turn, and fail after a while instead of piling up in memory.
const createPrismaClient = () => new PrismaClient({
    adapter: new PrismaPg({
        connectionString: process.env.DATABASE_URL,
        max: Number(process.env.DATABASE_POOL_MAX) || 4,
        connectionTimeoutMillis: 10 * 1000,
        idleTimeoutMillis: 10 * 1000,
        statement_timeout: 30 * 1000,
    }),
    transactionOptions: {
        maxWait: 10 * 1000,
    },
})

const prisma = globalForPrisma.prisma ??= createPrismaClient()

export default prisma
