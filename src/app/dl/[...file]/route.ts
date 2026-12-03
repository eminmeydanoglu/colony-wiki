import { personFrom, unauthorized } from '@/lib/auth';
import { renderClientFile } from '@/lib/client-files';
import { configProblems } from '@/lib/config';
import { baseUrl } from '@/lib/route';

export const dynamic = 'force-dynamic';

const SERVED = new Set(['colony-wiki', 'skill/SKILL.md', 'skill/agents/openai.yaml']);

export async function GET(req: Request, ctx: { params: Promise<{ file: string[] }> }): Promise<Response> {
  if (configProblems().length) return new Response('Sunucu ayarı eksik.\n', { status: 500 });
  const person = await personFrom(req);
  if (!person) return unauthorized();
  const name = (await ctx.params).file.join('/');
  if (!SERVED.has(name)) return new Response('Yok.\n', { status: 404 });
  const body = renderClientFile(name, baseUrl(req), person)!;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
}
