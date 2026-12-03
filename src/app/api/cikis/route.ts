import { COOKIE } from '@/lib/auth';

export async function GET(): Promise<Response> {
  return new Response(null, {
    status: 303,
    headers: { Location: '/giris', 'Set-Cookie': `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0` },
  });
}
