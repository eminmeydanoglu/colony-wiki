import { checkLogin, makeSession, sessionCookie } from '@/lib/auth';
import { configProblems } from '@/lib/config';

function safeNext(next: string | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//')) return '/';
  return next;
}

export async function POST(req: Request): Promise<Response> {
  const form = await req.formData();
  const name = String(form.get('isim') ?? '');
  const password = String(form.get('sifre') ?? '');
  const next = safeNext(String(form.get('next') ?? '/'));
  const back = (error: string) =>
    new Response(null, {
      status: 303,
      headers: { Location: `/giris?hata=${error}&isim=${encodeURIComponent(name)}&next=${encodeURIComponent(next)}` },
    });
  if (configProblems().length) return back('ayar');
  const person = checkLogin(name, password);
  if (!person) {
    await new Promise((r) => setTimeout(r, 700)); // slow down guessing
    return back(name ? 'sifre' : 'isim');
  }
  const token = await makeSession(person);
  const secure = new URL(req.url).protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https';
  return new Response(null, {
    status: 303,
    headers: {
      Location: next,
      'Set-Cookie': sessionCookie(token, secure),
    },
  });
}
