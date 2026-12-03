import { commitDetail } from '@/lib/github';
import { guarded, json } from '@/lib/route';

export const GET = guarded<{ slug: string; sha: string }>(async (_req, _person, { slug, sha }) => {
  return json(await commitDetail(slug, sha), { headers: { 'Cache-Control': 'private, max-age=31536000, immutable' } });
});
