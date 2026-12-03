import { deleteAvatar, putAvatar } from '@/lib/github';
import { fail, guarded, json } from '@/lib/route';

export const maxDuration = 60;

const MAX = 1024 * 1024;

// Body: the raw JPEG (the browser crops and shrinks it first). Always the logged-in person's own photo.
export const POST = guarded(async (req, person) => {
  const type = (req.headers.get('content-type') ?? '').split(';')[0].trim();
  if (type !== 'image/jpeg') return fail(415, 'Profil fotoğrafı JPEG olarak gönderilmeli.');
  const bytes = Buffer.from(await req.arrayBuffer());
  if (!bytes.length) return fail(400, 'Boş dosya');
  if (bytes.length > MAX) return fail(413, 'Fotoğraf çok büyük.');
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return fail(415, 'Geçersiz JPEG');
  const version = await putAvatar(person, bytes);
  return json({ ok: true, person, version }, { status: 201 });
});

export const DELETE = guarded(async (_req, person) => {
  await deleteAvatar(person);
  return json({ ok: true });
});
