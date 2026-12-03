import { avatarVersions } from '@/lib/github';
import { guarded, json } from '@/lib/route';

// person -> photo version; people without a photo are missing.
export const GET = guarded(async () => json({ versions: await avatarVersions() }));
