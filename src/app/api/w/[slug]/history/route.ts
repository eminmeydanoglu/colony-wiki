import { history } from '@/lib/github';
import { guarded, json } from '@/lib/route';

export const GET = guarded<{ slug: string }>(async (req, _person, { slug }) => {
  const params = new URL(req.url).searchParams;
  const path = params.get('path') ?? undefined;
  const n = Math.min(100, Math.max(1, Number(params.get('n') ?? 40) || 40));
  return json({ commits: await history(slug, path, n) });
});
