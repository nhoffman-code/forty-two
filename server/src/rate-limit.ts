import { isIP } from 'node:net';

/** Per-socket message bucket. */
export class TokenBucket {
  private tokens: number;
  private last: number;

  constructor(
    private readonly capacity: number,
    private readonly refillPerSec: number,
  ) {
    this.tokens = capacity;
    this.last = Date.now();
  }

  take(): boolean {
    const now = Date.now();
    this.tokens = Math.min(
      this.capacity,
      this.tokens + ((now - this.last) / 1000) * this.refillPerSec,
    );
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

/** Per-IP join limiter (default 10 joins per minute; E2E raises it). */
export class IpLimiter {
  limit: number;
  private buckets = new Map<string, { count: number; resetAt: number }>();

  constructor(limit = 10) {
    this.limit = limit;
  }

  allow(ip: string, windowMs = 60_000): boolean {
    const now = Date.now();
    const entry = this.buckets.get(ip);
    if (!entry || now > entry.resetAt) {
      this.buckets.set(ip, { count: 1, resetAt: now + windowMs });
      return true;
    }
    entry.count += 1;
    return entry.count <= this.limit;
  }
}

function normalizeIp(ip: string): string {
  return ip.startsWith('::ffff:') ? ip.slice('::ffff:'.length) : ip;
}

function isLocalProxy(address: string): boolean {
  const normalized = normalizeIp(address);
  return normalized === '127.0.0.1' || normalized === '::1';
}

/**
 * Resolve the client IP only when the TCP peer is local Caddy. The Caddyfile
 * overwrites X-Forwarded-For with the connection's remote host, so headers
 * supplied by a direct client are never trusted here.
 */
export function clientIpFromRequest(
  remoteAddress: string,
  forwardedFor: string | string[] | undefined,
): string {
  if (isLocalProxy(remoteAddress) && typeof forwardedFor === 'string' && isIP(forwardedFor)) {
    return normalizeIp(forwardedFor);
  }
  return normalizeIp(remoteAddress);
}
