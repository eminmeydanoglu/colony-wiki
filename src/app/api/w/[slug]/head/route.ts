import { headSha } from '@/lib/github';
import { guarded, json } from '@/lib/route';

export const GET = guarded<{ slug: string }>(async (_req, _person, { slug }) => {
  return json({ sha: await headSha(slug) });
});
