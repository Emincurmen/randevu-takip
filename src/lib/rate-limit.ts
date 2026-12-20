import { db } from "@/lib/db";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
}

/**
 * PostgreSQL-backed fixed window rate limiter.
 * Safe across multiple Node.js instances and serverless workers.
 */
export async function checkRateLimit(
  key: string,
  maxRequests: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const now = new Date();
  const nextExpiry = new Date(now.getTime() + windowSeconds * 1000);

  try {
    const entry = await db.$transaction(async (tx) => {
      const existing = await tx.rateLimitEntry.findUnique({ where: { key } });
      if (!existing || existing.windowExpiresAt <= now) {
        return tx.rateLimitEntry.upsert({
          where: { key },
          create: { key, count: 1, windowExpiresAt: nextExpiry },
          update: { count: 1, windowExpiresAt: nextExpiry },
        });
      }
      return tx.rateLimitEntry.update({
        where: { key },
        data: { count: { increment: 1 } },
      });
    });

    return {
      allowed: entry.count <= maxRequests,
      remaining: Math.max(0, maxRequests - entry.count),
      resetAt: entry.windowExpiresAt,
    };
  } catch {
    // Fail open only if DB hiccups unexpectedly so health isn't deadlocked
    return { allowed: true, remaining: maxRequests, resetAt: nextExpiry };
  }
}
