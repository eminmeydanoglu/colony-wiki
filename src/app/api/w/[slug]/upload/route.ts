import { putBinary } from '@/lib/github';
import { fail, guarded, json } from '@/lib/route';
import { slugify } from '@/lib/ui';

export const maxDuration = 60;

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' };
const MAX = 4 * 1024 * 1024;

function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}-${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`;
}

// Body: the raw image bytes. Query: name (original file name, optional).
export const POST = guarded<{ slug: string }>(async (req, person, { slug }) => {
  const type = (req.headers.get('content-type') ?? '').split(';')[0].trim();
  const ext = EXT[type];
  if (!ext) return fail(415, 'Yalnız PNG, JPEG, GIF ya da WebP resim yüklenebilir.');
  const bytes = Buffer.from(await req.arrayBuffer());
  if (!bytes.length) return fail(400, 'Boş dosya');
  if (bytes.length > MAX) return fail(413, 'Resim 4 MB’den büyük; küçültüp tekrar dene.');
  const original = new URL(req.url).searchParams.get('name') ?? '';
  const base = slugify(original.replace(/\.[a-z0-9]+$/i, '')).slice(0, 40) || 'resim';
  const path = `ekler/${base}-${stamp()}.${ext}`;
  await putBinary(slug, path, bytes, person, `web: ${path} eklendi`);
  return json({ ok: true, path }, { status: 201 });
});
