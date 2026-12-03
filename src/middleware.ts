import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE, makeSession, readSessionInfo, sessionCookie } from '@/lib/auth';

const RENEW_AFTER = 24 * 60 * 60 * 1000;

// Pages need a session; API, git and download routes check auth themselves (cookie or Basic).
// A session in use renews itself daily, so a browser that visits now and then never has to log in again.
export async function middleware(req: NextRequest) {
  const session = await readSessionInfo(req.cookies.get(COOKIE)?.value);
  if (session) {
    const res = NextResponse.next();
    if (Date.now() - session.issued > RENEW_AFTER) {
      const secure = (req.headers.get('x-forwarded-proto') ?? req.nextUrl.protocol.replace(':', '')) === 'https';
      res.headers.append('Set-Cookie', sessionCookie(await makeSession(session.person), secure));
    }
    return res;
  }
  const url = req.nextUrl.clone();
  const next = req.nextUrl.pathname + req.nextUrl.search;
  url.pathname = '/giris';
  url.search = next && next !== '/' ? `?next=${encodeURIComponent(next)}` : '';
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/((?!api/|git/|dl/|kurulum\\.sh|giris|_next/|icon\\.svg|favicon\\.ico|robots\\.txt).*)'],
};
