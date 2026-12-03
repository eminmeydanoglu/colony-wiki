import { PEOPLE, SLUG_RE } from '@/lib/config';
import { createWikiRepo, listWikis, wikiExists } from '@/lib/github';
import { fail, guarded, json } from '@/lib/route';
import { newWikiFiles } from '@/lib/templates';

export const GET = guarded(async (req) => {
  const wikis = await listWikis();
  if (new URL(req.url).searchParams.get('format') === 'tsv') {
    const body = wikis.map((w) => `${w.slug}\t${w.description.replace(/[\t\n]/g, ' ')}`).join('\n');
    return new Response(body ? body + '\n' : '', { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
  return json({ wikis });
});

export const POST = guarded(async (req, person) => {
  const body = (await req.json().catch(() => ({}))) as { slug?: string; description?: string };
  const slug = String(body.slug ?? '').trim().toLowerCase();
  const description = String(body.description ?? '').trim().slice(0, 300);
  if (!SLUG_RE.test(slug)) {
    return fail(400, 'Wiki adı küçük harf, rakam ve tire olmalı (ör. x-yarismasi), en çok 40 karakter.');
  }
  if (!description) return fail(400, 'Kısa bir açıklama yaz.');
  if (await wikiExists(slug)) return fail(409, `"${slug}" adında bir wiki zaten var.`);
  await createWikiRepo(slug, description, newWikiFiles(slug, description, person, PEOPLE), person);
  return json({ ok: true, slug }, { status: 201 });
});
