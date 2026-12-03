import { getFile, putFile } from '@/lib/github';
import { fail, guarded, json } from '@/lib/route';

export const GET = guarded<{ slug: string }>(async (req, _person, { slug }) => {
  const path = new URL(req.url).searchParams.get('path') ?? '';
  const file = await getFile(slug, path);
  if (!file) return fail(404, 'Dosya bulunamadı');
  return json({ sha: file.sha, content: file.content.toString('utf8') });
});

export const PUT = guarded<{ slug: string }>(async (req, person, { slug }) => {
  const body = (await req.json().catch(() => ({}))) as { path?: string; content?: string; sha?: string; message?: string };
  const path = String(body.path ?? '');
  if (!path.endsWith('.md')) return fail(400, 'Yalnız .md sayfaları düzenlenebilir');
  if (typeof body.content !== 'string') return fail(400, 'İçerik eksik');
  if (body.content.length > 500_000) return fail(413, 'Sayfa çok büyük');
  const message = (body.message?.trim() || `web: ${path} düzenlendi`).slice(0, 200);
  try {
    const res = await putFile(slug, path, body.content, body.sha ?? null, person, message);
    return json({ ok: true, commit: res.commit });
  } catch (err) {
    const status = (err as { status?: number }).status;
    if (status === 409 || status === 422) {
      return fail(409, 'Sen düzenlerken biri bu sayfayı değiştirdi. Metnini kopyala, sayfayı yenile ve tekrar dene.');
    }
    throw err;
  }
});
