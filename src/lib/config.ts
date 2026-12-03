// Server configuration, read from environment variables (set them in Vercel).

function list(value: string | undefined, fallback: string): string[] {
  return (value ?? fallback)
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

/** Allowed people. Their name is their login and their git author name. */
export const PEOPLE = list(process.env.COLONY_PEOPLE, '');

/** The one shared password. */
export const PASSWORD = process.env.COLONY_PASSWORD ?? '';

/** Random secret used to sign session cookies. */
export const SECRET = process.env.COLONY_SECRET ?? '';

/** GitHub token with access to the wiki repositories. Never sent to clients. */
export const GH_TOKEN = process.env.GITHUB_TOKEN ?? '';

/** GitHub user or organization that owns the wiki repositories. */
export const GH_OWNER = process.env.GITHUB_OWNER ?? '';

/** Only repositories whose name starts with this are wikis. */
export const REPO_PREFIX = process.env.WIKI_REPO_PREFIX ?? 'colony-wiki-';

/** Private repository that holds profile photos (avatars/<person>.jpg). Must not start with WIKI_REPO_PREFIX. */
export const PROFILE_REPO = process.env.PROFILE_REPO ?? 'colony-profiles';

export const SITE_NAME = process.env.COLONY_SITE_NAME ?? 'Colony Wiki';

export const BRANCH = 'main';

export const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$|^[a-z0-9]$/;

export function displayName(person: string): string {
  return person.charAt(0).toLocaleUpperCase('tr-TR') + person.slice(1);
}

export function configProblems(): string[] {
  const out: string[] = [];
  if (!PASSWORD) out.push('COLONY_PASSWORD');
  if (!SECRET || SECRET.length < 16) out.push('COLONY_SECRET');
  if (!GH_TOKEN) out.push('GITHUB_TOKEN');
  if (!GH_OWNER) out.push('GITHUB_OWNER');
  if (!PEOPLE.length) out.push('COLONY_PEOPLE');
  return out;
}
