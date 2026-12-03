import { headSha, snapshot } from '@/lib/github';
import { fail, guarded, json } from '@/lib/route';

export const maxDuration = 60;

export const GET = guarded<{ slug: string }>(async (req, _person, { slug }) => {
  const asked = new URL(req.url).searchParams.get('sha');
  const sha = asked && /^[0-9a-f]{40}$/.test(asked) ? asked : await headSha(slug);
  if (!sha) return fail(404, 'Wiki bulunamadı ya da boş');
  const snap = await snapshot(slug, sha);
  return json(snap, asked ? { headers: { 'Cache-Control': 'private, max-age=31536000, immutable' } } : {});
});
