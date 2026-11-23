import crypto from 'crypto';
import { cookies } from 'next/headers';

const JWT_SECRET = process.env.JWT_SECRET || 'super-secure-multi-tenant-secret-key-2026';
export const AUTH_COOKIE_NAME = 'wmd_auth_session';

export type UserRole = 'super_admin' | 'owner' | 'editor';

export interface JWTPayload {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  workspaceId: string | null; // null for super_admin
  isImpersonating?: boolean;
  impersonatedBy?: string;
  iat: number;
  exp: number;
}

// ----------------------------------------------------
// 1. PASSWORD HASHING (scrypt + random salt)
// ----------------------------------------------------
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, salt, 64);
  return `scrypt:${salt}$${derivedKey.toString('hex')}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  try {
    if (!storedHash) return false;
    // Check if it's scrypt format
    if (storedHash.startsWith('scrypt:')) {
      const [salt, key] = storedHash.slice(7).split('$');
      if (!salt || !key) return false;
      const derivedKey = crypto.scryptSync(password, salt, 64);
      return crypto.timingSafeEqual(Buffer.from(key, 'hex'), derivedKey);
    }
    // Fallback support for plain test credentials or legacy checks
    return password === storedHash;
  } catch {
    return false;
  }
}

// ----------------------------------------------------
// 2. JWT TOKENS (Self-contained HS256)
// ----------------------------------------------------
function base64UrlEncode(str: string | Buffer): string {
  return Buffer.from(str)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(str: string): string {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  return Buffer.from(base64, 'base64').toString('utf8');
}

export function signJWT(payload: Omit<JWTPayload, 'iat' | 'exp'>, expiresInSeconds = 86400): string {
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: JWTPayload = {
    ...payload,
    iat: now,
    exp: now + expiresInSeconds,
  };

  const header = { alg: 'HS256', typ: 'JWT' };
  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(fullPayload));

  const signature = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest();

  const encodedSignature = base64UrlEncode(signature);
  return `${encodedHeader}.${encodedPayload}.${encodedSignature}`;
}

export function verifyJWT(token: string): JWTPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const [encodedHeader, encodedPayload, encodedSignature] = parts;

    // Verify signature
    const expectedSignature = crypto
      .createHmac('sha256', JWT_SECRET)
      .update(`${encodedHeader}.${encodedPayload}`)
      .digest();

    const actualSignature = Buffer.from(
      encodedSignature.replace(/-/g, '+').replace(/_/g, '/'),
      'base64'
    );

    if (expectedSignature.length !== actualSignature.length) return null;
    if (!crypto.timingSafeEqual(expectedSignature, actualSignature)) return null;

    const payload: JWTPayload = JSON.parse(base64UrlDecode(encodedPayload));

    // Verify expiration
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && payload.exp < now) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

// ----------------------------------------------------
// 3. HOST-ONLY COOKIE ATTACHMENT
// Note: Omitting the 'Domain' attribute guarantees modern
// browsers treat this as a RFC 6265 Host-Only Cookie,
// preventing session leaking across subdomains or parent domains.
// ----------------------------------------------------
export function createHostOnlyCookieHeader(token: string): string {
  const isProd = process.env.NODE_ENV === 'production';
  return `${AUTH_COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400${
    isProd ? '; Secure' : ''
  }`;
}

export function createClearAuthCookieHeader(): string {
  return `${AUTH_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;
}

// ----------------------------------------------------
// 4. REQUEST AUTH VALIDATION SCOPED TO WORKSPACE
// ----------------------------------------------------
export async function getAuthenticatedUser(requestWorkspaceId?: string): Promise<JWTPayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
    if (!token) return null;

    const payload = verifyJWT(token);
    if (!payload) return null;

    // Super admin has universal access
    if (payload.role === 'super_admin') {
      return payload;
    }

    // For tenant users, verify workspace matches request context strictly
    if (requestWorkspaceId && payload.workspaceId !== requestWorkspaceId) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}
