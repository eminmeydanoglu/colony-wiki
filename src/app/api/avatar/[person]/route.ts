import { PEOPLE } from '@/lib/config';
import { avatarImage } from '@/lib/github';
import { fail, guarded } from '@/lib/route';

// The photo itself. With ?v=<version> it never changes, so browsers may keep it.
export const GET = guarded<{ person: string }>(async (req, _me, { person }) => {
  if (!PEOPLE.includes(person)) return fail(404, 'Böyle biri yok');
  const res = await avatarImage(person);
  if (res.status === 404) return fail(404, 'Profil fotoğrafı yok');
  if (!res.ok) return fail(502, `GitHub ${res.status}`);
  const versioned = new URL(req.url).searchParams.has('v');
  return new Response(res.body, {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': versioned ? 'private, max-age=31536000, immutable' : 'private, max-age=60',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});
