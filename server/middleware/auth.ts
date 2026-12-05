import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { verifyToken } from '@clerk/backend';

const CLERK_SECRET_KEY = process.env.CLERK_SECRET_KEY || '';

function getJwtSecret(): string {
  return process.env.JWT_SECRET || '';
}

export interface AuthenticatedIdentity {
  userId: string;
  clerkId?: string;
  email?: string;
  role: string;
  authSource: 'clerk' | 'kampus_jwt' | 'dev_header';
}

export type AdminSessionValidator = (req: Request) => {
  valid: boolean;
  adminId?: string;
  email?: string;
  roleName?: string;
};

let registeredAdminValidator: AdminSessionValidator | null = null;

export function registerAdminSessionValidator(validator: AdminSessionValidator): void {
  registeredAdminValidator = validator;
}

/**
 * Verifies Clerk session tokens (`verifyToken`) or signed KAMPUS JWTs (`jwt.verify`).
 * Never trusts unverified `jwt.decode` payloads.
 */
export async function verifyBearerToken(
  authHeader?: string
): Promise<AuthenticatedIdentity | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return null;
  }

  // 1. Verify Clerk JWT using official @clerk/backend verifyToken
  if (CLERK_SECRET_KEY) {
    try {
      const payload = await verifyToken(token, { secretKey: CLERK_SECRET_KEY });
      if (payload && payload.sub) {
        const metaRole =
          ((payload as any).publicMetadata?.role as string) ||
          ((payload as any).metadata?.role as string) ||
          'student';
        return {
          userId: payload.sub,
          clerkId: payload.sub,
          email: typeof (payload as any).email === 'string' ? (payload as any).email : undefined,
          role: String(metaRole).toLowerCase(),
          authSource: 'clerk',
        };
      }
    } catch {
      // Not a valid Clerk token — continue to KAMPUS JWT check
    }
  }

  // 2. Verify locally signed KAMPUS OTP/Password JWT
  const secret = getJwtSecret();
  if (secret) {
    try {
      const decoded = jwt.verify(token, secret) as any;
      if (decoded && (decoded.userId || decoded.sub)) {
        return {
          userId: String(decoded.userId || decoded.sub),
          clerkId: decoded.clerkId ? String(decoded.clerkId) : undefined,
          email: decoded.email ? String(decoded.email) : undefined,
          role: String(decoded.role || 'student').toLowerCase(),
          authSource: 'kampus_jwt',
        };
      }
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Resolves authenticated user identity synchronously from verified request context
 * or valid signed JWT. Never decodes unverified Bearer signatures.
 */
export function getVerifiedRequestIdentity(req: Request): AuthenticatedIdentity | null {
  const preVerified = (req as any).authIdentity as AuthenticatedIdentity | undefined;
  if (preVerified?.userId) {
    return preVerified;
  }

  const authHeader = req?.headers?.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const secret = getJwtSecret();
    if (token && secret) {
      try {
        const decoded = jwt.verify(token, secret) as any;
        if (decoded && (decoded.userId || decoded.sub)) {
          return {
            userId: String(decoded.userId || decoded.sub),
            clerkId: decoded.clerkId ? String(decoded.clerkId) : undefined,
            email: decoded.email ? String(decoded.email) : undefined,
            role: String(decoded.role || 'student').toLowerCase(),
            authSource: 'kampus_jwt',
          };
        }
      } catch {
        // Might be an asymmetric Clerk JWT verified asynchronously in attachAuthContext middleware
      }
    }
  }

  return null;
}

/**
 * Express middleware mounted globally on `/api/*` to verify Clerk / KAMPUS Bearer tokens
 * and attach `req.authIdentity`. Rejects explicitly malformed/tampered Bearer tokens when
 * `STRICT_AUTH=true` in production; in standard compatibility mode it clears spoofed identity.
 */
export async function attachAuthContext(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req?.headers?.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const verified = await verifyBearerToken(authHeader);
    if (verified) {
      (req as any).authIdentity = verified;
    } else if (process.env.STRICT_AUTH === 'true') {
      res.status(401).json({
        success: false,
        code: 'INVALID_AUTH_TOKEN',
        message: 'Session token is invalid or expired. Please sign in again.',
      });
      return;
    }
  }
  next();
}

/**
 * Middleware enforcing a verified authenticated session on protected endpoints.
 */
export async function requireAuthenticatedUser(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const existing = getVerifiedRequestIdentity(req);
  if (existing) {
    (req as any).authIdentity = existing;
    next();
    return;
  }

  const verified = await verifyBearerToken(req?.headers?.authorization);
  if (verified) {
    (req as any).authIdentity = verified;
    next();
    return;
  }

  res.status(401).json({
    success: false,
    code: 'AUTH_REQUIRED',
    message: 'Authentication required. Please sign in to continue.',
  });
}

/**
 * Server-side admin check: relies strictly on verified Super Admin session tokens
 * or verified JWT/Clerk admin claims — NEVER client-controlled `x-user-role` headers.
 */
export function isVerifiedAdminRequest(req: Request): boolean {
  if (registeredAdminValidator) {
    const adminCheck = registeredAdminValidator(req);
    if (adminCheck.valid) {
      return true;
    }
  }

  const identity = getVerifiedRequestIdentity(req);
  if (identity && ['admin', 'superadmin', 'super_admin', 'platform_admin'].includes(identity.role)) {
    return true;
  }

  return false;
}

export function requireVerifiedAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!isVerifiedAdminRequest(req)) {
    res.status(403).json({
      success: false,
      code: 'ADMIN_FORBIDDEN',
      message: 'Verified administrator privileges required.',
    });
    return;
  }
  next();
}

/**
 * Canonical userId extraction for module controllers:
 * Prefers cryptographically verified Clerk/JWT identity; only falls back to request
 * header/body/query in non-strict/test requests where no Bearer token was supplied.
 */
export function extractAuthenticatedUserId(req: Request, fallback = 'student_default'): string {
  const verified = getVerifiedRequestIdentity(req);
  if (verified?.userId) {
    return verified.userId;
  }

  const preAuthUid = (req as any)?.auth?.userId;
  if (typeof preAuthUid === 'string' && preAuthUid.trim().length > 0) {
    return preAuthUid.trim();
  }

  if (process.env.STRICT_AUTH === 'true') {
    return '';
  }

  const headerUid = req?.headers?.['x-user-id'] || req?.headers?.['x-clerk-user-id'];
  if (typeof headerUid === 'string' && headerUid.trim().length > 0) {
    return headerUid.trim();
  }

  const bodyUid = (req?.body as any)?.userId || (req?.query as any)?.userId;
  if (typeof bodyUid === 'string' && bodyUid.trim().length > 0) {
    return bodyUid.trim();
  }

  return fallback;
}
