// Authentication: a signed session cookie for browsers, HTTP Basic auth for agents and git.
// Uses Web Crypto only, so it runs in both the Edge middleware and Node route handlers.

import { PASSWORD, PEOPLE, SECRET } from './config';

export const COOKIE = 'colony_oturum';
export const COOKIE_MAX_AGE = 60 * 60 * 24 * 180; // 180 days

const enc = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(s: string): Uint8Array {
  const pad = s.length % 4 ? '='.repeat(4 - (s.length % 4)) : '';
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hmac(data: string): Promise<Uint8Array> {
  // The password is part of the key: changing the password logs everyone out.
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(`${SECRET}\u0000${PASSWORD}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}

/** Compare two strings without leaking where they differ. */
export function safeEqual(a: string, b: string): boolean {
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) diff |= (x[i % (x.length || 1)] ?? 0) ^ (y[i % (y.length || 1)] ?? 0);
  return diff === 0 && x.length === y.length;
}

export function checkLogin(name: string, password: string): string | null {
  const person = name.trim().toLowerCase();
  if (!PASSWORD || !SECRET) return null;
  const okPassword = safeEqual(password, PASSWORD);
  if (!okPassword || !PEOPLE.includes(person)) return null;
  return person;
}

export function sessionCookie(token: string, secure: boolean): string {
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${COOKIE_MAX_AGE}${secure ? '; Secure' : ''}`;
}

export async function makeSession(person: string): Promise<string> {
  const payload = b64url(enc.encode(JSON.stringify({ n: person, t: Date.now() })));
  const sig = b64url(await hmac(payload));
  return `${payload}.${sig}`;
}

export async function readSession(token: string | undefined | null): Promise<string | null> {
  return (await readSessionInfo(token))?.person ?? null;
}

/** The person and when their session was issued; null when the cookie is missing, forged or expired. */
export async function readSessionInfo(token: string | undefined | null): Promise<{ person: string; issued: number } | null> {
  if (!token || !SECRET || !PASSWORD) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = b64url(await hmac(payload));
  if (!safeEqual(sig, expected)) return null;
  try {
    const data = JSON.parse(new TextDecoder().decode(fromB64url(payload))) as { n?: string; t?: number };
    if (!data.n || !PEOPLE.includes(data.n)) return null;
    if (!data.t || Date.now() - data.t > COOKIE_MAX_AGE * 1000) return null;
    return { person: data.n, issued: data.t };
  } catch {
    return null;
  }
}

export function readBasic(header: string | null): string | null {
  if (!header || !header.toLowerCase().startsWith('basic ')) return null;
  try {
    const decoded = new TextDecoder().decode(fromB64url(header.slice(6).trim().replace(/=+$/, '')));
    const i = decoded.indexOf(':');
    if (i < 0) return null;
    return checkLogin(decoded.slice(0, i), decoded.slice(i + 1));
  } catch {
    return null;
  }
}

function cookieFrom(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

/** Who is making this request: from the session cookie, else from Basic auth. */
export async function personFrom(req: Request): Promise<string | null> {
  const fromCookie = await readSession(cookieFrom(req.headers.get('cookie'), COOKIE));
  if (fromCookie) return fromCookie;
  return readBasic(req.headers.get('authorization'));
}

export function unauthorized(message = 'Giriş gerekli: kullanıcı adı isminiz, parola ortak şifre.'): Response {
  return new Response(message + '\n', {
    status: 401,
    headers: {
      'WWW-Authenticate': 'Basic realm="Colony Wiki", charset="UTF-8"',
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}
