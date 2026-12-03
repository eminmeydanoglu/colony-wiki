import { fileAuthors, snapshot } from '@/lib/github';
import { fail, guarded, json } from '@/lib/route';

export const maxDuration = 60;

export const GET = guarded<{ slug: string }>(async (req, _person, { slug }) => {
  const sha = new URL(req.url).searchParams.get('sha') ?? '';
  if (!/^[0-9a-f]{40}$/.test(sha)) return fail(400, 'sha gerekli');
  const snap = await snapshot(slug, sha);
  const paths = [...snap.notes.map((n) => n.path), ...snap.assets.map((a) => a.path)];
  const authors = await fileAuthors(slug, sha, paths);
  return json(authors, { headers: { 'Cache-Control': 'private, max-age=31536000, immutable' } });
});
