import type { Request, Response, NextFunction } from 'express';

interface RateBucket {
  count: number;
  windowStart: number;
}

const rateBuckets = new Map<string, RateBucket>();

/**
 * Lightweight in-memory rate limiter for API routes to protect auth, AI & upload endpoints.
 */
export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
}) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const clientIp =
      req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
      req.ip ||
      'unknown';
    const key = `${options.keyPrefix}:${clientIp}`;

    const existing = rateBuckets.get(key);
    if (!existing || now - existing.windowStart >= options.windowMs) {
      rateBuckets.set(key, { count: 1, windowStart: now });
      next();
      return;
    }

    if (existing.count >= options.maxRequests) {
      const retryAfterSec = Math.ceil((options.windowMs - (now - existing.windowStart)) / 1000);
      res.setHeader('Retry-After', String(Math.max(1, retryAfterSec)));
      res.status(429).json({
        success: false,
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many requests. Please slow down and try again shortly.',
      });
      return;
    }

    existing.count += 1;
    next();
  };
}

/**
 * Structured non-sensitive API request logger. Never logs Authorization headers or secrets.
 */
export function apiRequestLogger(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();
  res.on('finish', () => {
    if (req.path.startsWith('/api/')) {
      const durationMs = Date.now() - start;
      if (process.env.NODE_ENV !== 'test') {
        console.log(`[API] ${req.method} ${req.path} -> ${res.statusCode} (${durationMs}ms)`);
      }
    }
  });
  next();
}

/**
 * Centralized Express error handling middleware.
 * Never leaks stack traces or raw environment details to API clients.
 */
export function apiErrorHandler(
  err: any,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const status =
    typeof err?.status === 'number' && err.status >= 400 && err.status < 600
      ? err.status
      : typeof err?.statusCode === 'number' && err.statusCode >= 400 && err.statusCode < 600
      ? err.statusCode
      : 500;

  if (err?.type === 'entity.too.large') {
    res.status(413).json({
      success: false,
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Uploaded payload exceeds the 16MB server request limit.',
    });
    return;
  }

  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({
      success: false,
      code: 'INVALID_JSON',
      message: 'Malformed JSON request body.',
    });
    return;
  }

  console.error('[API Unhandled Error]:', err?.message || err);
  res.status(status).json({
    success: false,
    code: typeof err?.code === 'string' ? err.code : 'INTERNAL_SERVER_ERROR',
    message:
      status < 500 && err?.message
        ? String(err.message)
        : 'An unexpected server error occurred. Please try again.',
  });
}
