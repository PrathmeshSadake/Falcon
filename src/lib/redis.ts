import Redis from "ioredis";

const redis = process.env.REDIS_URL
  ? new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 2 })
  : null;

redis?.on("error", (error) => console.error("Redis error:", error.message));

export async function cached<T>(
  key: string,
  ttlSeconds: number,
  load: () => Promise<T>,
): Promise<T> {
  if (!redis) return load();

  const hit = await redis.get(key).catch(() => null);
  if (hit) return JSON.parse(hit) as T;

  const value = await load();
  redis.set(key, JSON.stringify(value), "EX", ttlSeconds).catch(() => {});
  return value;
}

export async function rateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
) {
  if (!redis) return { allowed: true };

  try {
    const count = await redis.incr(key);
    if (count === 1) await redis.expire(key, windowSeconds);
    return { allowed: count <= limit };
  } catch {
    return { allowed: true };
  }
}
