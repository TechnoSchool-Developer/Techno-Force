import { createClient } from 'redis';
import { config } from '../config/env';

// In-memory fallback map if Redis is not running
const memoryCache = new Map<string, { val: string; expires: number }>();
let isConnected = false;
let redisClient: any = null;

export async function initRedis() {
  try {
    redisClient = createClient({
      url: config.redis.url,
      socket: {
        reconnectStrategy: (retries: number) => {
          if (retries > 1) {
            // Stop reconnecting if server is not present; fallback to in-memory cache
            return false;
          }
          return 500;
        },
        connectTimeout: 2000,
      },
    });

    redisClient.on('error', () => {
      // Suppress unhandled error crash
    });

    await redisClient.connect();
    isConnected = true;
    console.log('[Redis] Connected successfully to', config.redis.url);
  } catch (err: any) {
    console.log('[Redis] Local Redis server not detected. Using fast in-memory cache fallback.');
    isConnected = false;
  }
}

export async function cacheSet(key: string, val: string, expireSeconds?: number): Promise<void> {
  if (isConnected && redisClient) {
    try {
      if (expireSeconds) {
        await redisClient.set(key, val, { EX: expireSeconds });
      } else {
        await redisClient.set(key, val);
      }
      return;
    } catch {
      // Fall through to memoryCache
    }
  }

  memoryCache.set(key, {
    val,
    expires: expireSeconds ? Date.now() + expireSeconds * 1000 : Infinity,
  });
}

export async function cacheGet(key: string): Promise<string | null> {
  if (isConnected && redisClient) {
    try {
      return await redisClient.get(key);
    } catch {
      // Fall through to memoryCache
    }
  }

  const item = memoryCache.get(key);
  if (!item) return null;
  if (Date.now() > item.expires) {
    memoryCache.delete(key);
    return null;
  }
  return item.val;
}
