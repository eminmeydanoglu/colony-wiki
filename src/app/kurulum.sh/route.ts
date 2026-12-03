import { personFrom, unauthorized } from '@/lib/auth';
import { renderClientFile } from '@/lib/client-files';
import { configProblems } from '@/lib/config';
import { baseUrl } from '@/lib/route';

export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<Response> {
  if (configProblems().length) return new Response('Sunucu ayarı eksik.\n', { status: 500 });
  const person = await personFrom(req);
  if (!person) return unauthorized();
  const body = renderClientFile('kurulum.sh', baseUrl(req), person)!;
  return new Response(body, {
    headers: { 'Content-Type': 'text/x-shellscript; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
