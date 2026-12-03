import { BRANCH } from '@/lib/config';
import { getRaw } from '@/lib/github';
import { fail, guarded } from '@/lib/route';

const TYPES: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
  pdf: 'application/pdf', txt: 'text/plain; charset=utf-8', csv: 'text/plain; charset=utf-8', json: 'text/plain; charset=utf-8',
  mp4: 'video/mp4', webm: 'video/webm',
};

export const GET = guarded<{ slug: string }>(async (req, _person, { slug }) => {
  const params = new URL(req.url).searchParams;
  const path = params.get('path') ?? '';
  const ref = params.get('ref') ?? BRANCH;
  const res = await getRaw(slug, path, ref);
  if (!res.ok) return fail(res.status, 'Dosya bulunamadı');
  const ext = path.split('.').pop()?.toLowerCase() ?? '';
  return new Response(res.body, {
    headers: {
      'Content-Type': TYPES[ext] ?? 'application/octet-stream',
      'Cache-Control': /^[0-9a-f]{40}$/.test(ref) ? 'private, max-age=31536000, immutable' : 'private, max-age=60',
      'Content-Security-Policy': "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'",
      ...(TYPES[ext] ? {} : { 'Content-Disposition': 'attachment' }),
    },
  });
});
