// GitHub access. Every wiki is a private repository named `${REPO_PREFIX}${slug}`.

import { gunzipSync } from 'node:zlib';
import { BRANCH, GH_OWNER, GH_TOKEN, PROFILE_REPO, REPO_PREFIX, SLUG_RE } from './config';
import { readTar } from './tar';

const API = 'https://api.github.com';

export class GitHubError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function repoName(slug: string): string {
  if (!SLUG_RE.test(slug)) throw new GitHubError(400, 'Geçersiz wiki adı');
  return `${REPO_PREFIX}${slug}`;
}

async function gh(path: string, init: RequestInit & { accept?: string } = {}): Promise<Response> {
  const res = await fetch(path.startsWith('http') ? path : `${API}${path}`, {
    ...init,
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${GH_TOKEN}`,
      Accept: init.accept ?? 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'colony-wiki',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers as Record<string, string> | undefined),
    },
  });
  return res;
}

async function ghJson<T>(path: string, init: RequestInit & { accept?: string } = {}): Promise<T> {
  const res = await gh(path, init);
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    let msg = text;
    try {
      msg = (JSON.parse(text) as { message?: string }).message ?? text;
    } catch {}
    throw new GitHubError(res.status, `GitHub ${res.status}: ${msg.slice(0, 300)}`);
  }
  return (await res.json()) as T;
}

async function graphql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const data = await ghJson<{ data?: T; errors?: { message: string }[] }>('/graphql', {
    method: 'POST',
    body: JSON.stringify({ query, variables }),
  });
  if (data.errors?.length && !data.data) throw new GitHubError(502, data.errors[0].message);
  return data.data as T;
}

// ---------------------------------------------------------------- wikis

export type WikiInfo = {
  slug: string;
  description: string;
  pushedAt: string;
  createdAt: string;
};

type Repo = {
  name: string;
  description: string | null;
  pushed_at: string;
  created_at: string;
  owner: { login: string };
  private: boolean;
};

let ownerKind: 'user' | 'org' | null = null;

async function getOwnerKind(): Promise<'user' | 'org'> {
  if (ownerKind) return ownerKind;
  const me = await ghJson<{ login: string }>('/user');
  ownerKind = me.login.toLowerCase() === GH_OWNER.toLowerCase() ? 'user' : 'org';
  return ownerKind;
}

export async function listWikis(): Promise<WikiInfo[]> {
  const kind = await getOwnerKind();
  const out: WikiInfo[] = [];
  for (let page = 1; page <= 5; page++) {
    const path =
      kind === 'user'
        ? `/user/repos?affiliation=owner&per_page=100&page=${page}&sort=pushed`
        : `/orgs/${GH_OWNER}/repos?type=all&per_page=100&page=${page}&sort=pushed`;
    const repos = await ghJson<Repo[]>(path);
    for (const r of repos) {
      if (r.owner.login.toLowerCase() !== GH_OWNER.toLowerCase()) continue;
      if (!r.name.startsWith(REPO_PREFIX)) continue;
      const slug = r.name.slice(REPO_PREFIX.length);
      if (!SLUG_RE.test(slug)) continue;
      out.push({
        slug,
        description: r.description ?? '',
        pushedAt: r.pushed_at,
        createdAt: r.created_at,
      });
    }
    if (repos.length < 100) break;
  }
  out.sort((a, b) => b.pushedAt.localeCompare(a.pushedAt));
  return out;
}

export async function wikiExists(slug: string): Promise<boolean> {
  const res = await gh(`/repos/${GH_OWNER}/${repoName(slug)}`);
  return res.ok;
}

// ---------------------------------------------------------------- head and snapshot

export async function headSha(slug: string): Promise<string | null> {
  const res = await gh(`/repos/${GH_OWNER}/${repoName(slug)}/commits/${BRANCH}`, {
    accept: 'application/vnd.github.sha',
  });
  if (res.status === 404 || res.status === 409 || res.status === 422) return null;
  if (!res.ok) throw new GitHubError(res.status, `GitHub ${res.status}`);
  return (await res.text()).trim();
}

export type SnapshotFile = { path: string; content: string };
export type Snapshot = {
  sha: string;
  notes: SnapshotFile[]; // markdown pages
  assets: { path: string; size: number }[]; // everything else outside hidden folders
};

const snapshotCache = new Map<string, Snapshot>();

function hidden(path: string): boolean {
  return path.split('/').some((seg) => seg.startsWith('.'));
}

export async function snapshot(slug: string, sha: string): Promise<Snapshot> {
  const key = `${slug}@${sha}`;
  const cached = snapshotCache.get(key);
  if (cached) return cached;
  const res = await gh(`/repos/${GH_OWNER}/${repoName(slug)}/tarball/${sha}`, { redirect: 'follow' });
  if (!res.ok) throw new GitHubError(res.status, `Arşiv alınamadı (${res.status})`);
  const buf = Buffer.from(await res.arrayBuffer());
  const entries = readTar(gunzipSync(buf));
  const notes: SnapshotFile[] = [];
  const assets: { path: string; size: number }[] = [];
  for (const e of entries) {
    const path = e.path.split('/').slice(1).join('/'); // drop "<owner>-<repo>-<sha>/"
    if (!path || hidden(path)) continue;
    if (path.toLowerCase().endsWith('.md')) notes.push({ path, content: e.data.toString('utf8') });
    else assets.push({ path, size: e.data.length });
  }
  const snap = { sha, notes, assets };
  snapshotCache.set(key, snap);
  if (snapshotCache.size > 30) snapshotCache.delete(snapshotCache.keys().next().value as string);
  return snap;
}

// ---------------------------------------------------------------- authorship

export type FileAuthors = {
  edits: number;
  last: { name: string; date: string; message: string; sha: string } | null;
  authors: string[]; // distinct author names, most recent first
};

const authorsCache = new Map<string, Record<string, FileAuthors>>();

/** Last editor, edit count and contributors for every path, at commit `sha`. */
export async function fileAuthors(slug: string, sha: string, paths: string[]): Promise<Record<string, FileAuthors>> {
  const key = `${slug}@${sha}`;
  const cached = authorsCache.get(key);
  if (cached) return cached;
  const out: Record<string, FileAuthors> = {};
  const chunk = 60;
  for (let i = 0; i < paths.length; i += chunk) {
    const part = paths.slice(i, i + chunk);
    const fields = part
      .map(
        (_, j) =>
          `f${j}: history(first: 40, path: $p${j}) { totalCount nodes { oid messageHeadline committedDate author { name date } } }`,
      )
      .join('\n');
    const varDefs = part.map((_, j) => `$p${j}: String!`).join(', ');
    const query = `query($owner: String!, $name: String!, $expr: String!, ${varDefs}) {
      repository(owner: $owner, name: $name) { object(expression: $expr) { ... on Commit { ${fields} } } }
    }`;
    const variables: Record<string, unknown> = { owner: GH_OWNER, name: repoName(slug), expr: sha };
    part.forEach((p, j) => (variables[`p${j}`] = p));
    type Hist = {
      totalCount: number;
      nodes: { oid: string; messageHeadline: string; committedDate: string; author: { name: string; date: string } | null }[];
    };
    const data = await graphql<{ repository: { object: Record<string, Hist> | null } | null }>(query, variables);
    const obj = data.repository?.object ?? {};
    part.forEach((p, j) => {
      const h = obj[`f${j}`];
      if (!h) return;
      const first = h.nodes[0];
      const names: string[] = [];
      for (const n of h.nodes) {
        const nm = n.author?.name ?? '?';
        if (!names.includes(nm)) names.push(nm);
      }
      out[p] = {
        edits: h.totalCount,
        last: first
          ? { name: first.author?.name ?? '?', date: first.author?.date ?? first.committedDate, message: first.messageHeadline, sha: first.oid }
          : null,
        authors: names,
      };
    });
  }
  authorsCache.set(key, out);
  if (authorsCache.size > 30) authorsCache.delete(authorsCache.keys().next().value as string);
  return out;
}

// ---------------------------------------------------------------- history and diffs

export type CommitSummary = { sha: string; message: string; author: string; date: string };

type RestCommit = {
  sha: string;
  commit: { message: string; author: { name: string; date: string } | null };
};

export async function history(slug: string, path?: string, perPage = 40): Promise<CommitSummary[]> {
  const q = new URLSearchParams({ sha: BRANCH, per_page: String(perPage) });
  if (path) q.set('path', path);
  const res = await gh(`/repos/${GH_OWNER}/${repoName(slug)}/commits?${q}`);
  if (res.status === 409) return [];
  if (!res.ok) throw new GitHubError(res.status, `GitHub ${res.status}`);
  const list = (await res.json()) as RestCommit[];
  return list.map((c) => ({
    sha: c.sha,
    message: c.commit.message,
    author: c.commit.author?.name ?? '?',
    date: c.commit.author?.date ?? '',
  }));
}

export type CommitDetail = CommitSummary & {
  files: { path: string; status: string; additions: number; deletions: number; patch: string | null }[];
};

export async function commitDetail(slug: string, sha: string): Promise<CommitDetail> {
  if (!/^[0-9a-f]{7,40}$/.test(sha)) throw new GitHubError(400, 'Geçersiz commit');
  const c = await ghJson<
    RestCommit & { files?: { filename: string; status: string; additions: number; deletions: number; patch?: string }[] }
  >(`/repos/${GH_OWNER}/${repoName(slug)}/commits/${sha}`);
  return {
    sha: c.sha,
    message: c.commit.message,
    author: c.commit.author?.name ?? '?',
    date: c.commit.author?.date ?? '',
    files: (c.files ?? []).map((f) => ({
      path: f.filename,
      status: f.status,
      additions: f.additions,
      deletions: f.deletions,
      patch: f.patch ?? null,
    })),
  };
}

// ---------------------------------------------------------------- writes

function cleanPath(path: string): string {
  const p = path.replace(/^\/+/, '');
  if (!p || p.split('/').some((s) => s === '..' || s === '.' || s === '' || s.startsWith('.'))) {
    throw new GitHubError(400, 'Geçersiz dosya yolu');
  }
  return p;
}

export function authorFor(person: string) {
  return { name: person, email: `${person}@colony-wiki.local` };
}

/** Get a file's blob sha and content at the branch head. */
export async function getFile(slug: string, path: string): Promise<{ sha: string; content: Buffer } | null> {
  const p = cleanPath(path);
  const res = await gh(`/repos/${GH_OWNER}/${repoName(slug)}/contents/${encodeURI(p)}?ref=${BRANCH}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new GitHubError(res.status, `GitHub ${res.status}`);
  const data = (await res.json()) as { sha: string; content?: string; encoding?: string; download_url?: string; size: number };
  if (data.content && data.encoding === 'base64') return { sha: data.sha, content: Buffer.from(data.content, 'base64') };
  // large files: fetch the raw blob
  const raw = await gh(`/repos/${GH_OWNER}/${repoName(slug)}/git/blobs/${data.sha}`, { accept: 'application/vnd.github.raw' });
  if (!raw.ok) throw new GitHubError(raw.status, `GitHub ${raw.status}`);
  return { sha: data.sha, content: Buffer.from(await raw.arrayBuffer()) };
}

export async function getRaw(slug: string, path: string, ref: string): Promise<Response> {
  const p = cleanPath(path);
  return gh(`/repos/${GH_OWNER}/${repoName(slug)}/contents/${encodeURI(p)}?ref=${encodeURIComponent(ref)}`, {
    accept: 'application/vnd.github.raw',
  });
}

/**
 * Write one file as `person`. `baseSha` is the blob sha the editor started from;
 * GitHub refuses the write with 409 when the file changed since then.
 */
export async function putFile(
  slug: string,
  path: string,
  content: string,
  baseSha: string | null,
  person: string,
  message: string,
): Promise<{ commit: string }> {
  const p = cleanPath(path);
  const body: Record<string, unknown> = {
    message,
    content: Buffer.from(content, 'utf8').toString('base64'),
    branch: BRANCH,
    author: authorFor(person),
  };
  if (baseSha) body.sha = baseSha;
  const data = await ghJson<{ commit: { sha: string } }>(`/repos/${GH_OWNER}/${repoName(slug)}/contents/${encodeURI(p)}`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
  return { commit: data.commit.sha };
}

/** Add a new binary file (an uploaded image) as `person`. */
export async function putBinary(slug: string, path: string, bytes: Buffer, person: string, message: string): Promise<void> {
  const p = cleanPath(path);
  await ghJson(`/repos/${GH_OWNER}/${repoName(slug)}/contents/${encodeURI(p)}`, {
    method: 'PUT',
    body: JSON.stringify({ message, content: bytes.toString('base64'), branch: BRANCH, author: authorFor(person) }),
  });
}

/** Create a private wiki repository holding `files` as its first commit by `person`. */
export async function createWikiRepo(
  slug: string,
  description: string,
  files: Record<string, string>,
  person: string,
): Promise<void> {
  const name = repoName(slug);
  const kind = await getOwnerKind();
  const repo = await ghJson<{ default_branch: string }>(kind === 'user' ? '/user/repos' : `/orgs/${GH_OWNER}/repos`, {
    method: 'POST',
    body: JSON.stringify({
      name,
      description,
      private: true,
      auto_init: true,
      has_issues: false,
      has_projects: false,
      has_wiki: false,
    }),
  });
  const base = `/repos/${GH_OWNER}/${name}`;
  const defaultBranch = repo.default_branch || BRANCH;
  // auto_init made a README commit; read it (it can take a moment to appear)
  let parent: string | null = null;
  for (let i = 0; i < 10 && !parent; i++) {
    const res = await gh(`${base}/git/ref/heads/${defaultBranch}`);
    if (res.ok) parent = ((await res.json()) as { object: { sha: string } }).object.sha;
    else await new Promise((r) => setTimeout(r, 600));
  }
  if (!parent) throw new GitHubError(502, 'Yeni repo hazır olmadı, tekrar dene');
  const tree = await ghJson<{ sha: string }>(`${base}/git/trees`, {
    method: 'POST',
    body: JSON.stringify({
      tree: Object.entries(files).map(([path, content]) => ({ path, mode: '100644', type: 'blob', content })),
    }),
  });
  const now = new Date().toISOString();
  const commit = await ghJson<{ sha: string }>(`${base}/git/commits`, {
    method: 'POST',
    body: JSON.stringify({
      message: `Wiki açıldı: ${slug}`,
      tree: tree.sha,
      parents: [parent],
      author: { ...authorFor(person), date: now },
    }),
  });
  if (defaultBranch === BRANCH) {
    await ghJson(`${base}/git/refs/heads/${BRANCH}`, { method: 'PATCH', body: JSON.stringify({ sha: commit.sha, force: true }) });
  } else {
    await ghJson(`${base}/git/refs`, { method: 'POST', body: JSON.stringify({ ref: `refs/heads/${BRANCH}`, sha: commit.sha }) });
    await ghJson(base, { method: 'PATCH', body: JSON.stringify({ default_branch: BRANCH }) });
  }
}

// ---------------------------------------------------------------- profile photos
// One private repository (PROFILE_REPO) with avatars/<person>.jpg. Created on the first upload.

const avatarPath = (person: string) => `avatars/${person}.jpg`;
let avatarCache: { at: number; versions: Record<string, string> } | null = null;

/** person -> short blob sha of their photo (used as a cache-busting version). */
export async function avatarVersions(): Promise<Record<string, string>> {
  if (avatarCache && Date.now() - avatarCache.at < 20_000) return avatarCache.versions;
  const res = await gh(`/repos/${GH_OWNER}/${PROFILE_REPO}/contents/avatars?ref=${BRANCH}`);
  let versions: Record<string, string> = {};
  if (res.ok) {
    const items = (await res.json()) as { name: string; sha: string; type: string }[];
    for (const it of items) {
      const m = it.type === 'file' && /^([a-z0-9._-]+)\.jpg$/.exec(it.name);
      if (m) versions[m[1]] = it.sha.slice(0, 10);
    }
  } else if (res.status !== 404) {
    throw new GitHubError(res.status, `GitHub ${res.status}: profil fotoğrafları okunamadı`);
  }
  avatarCache = { at: Date.now(), versions };
  return versions;
}

export async function avatarImage(person: string): Promise<Response> {
  return gh(`/repos/${GH_OWNER}/${PROFILE_REPO}/contents/${avatarPath(person)}?ref=${BRANCH}`, {
    accept: 'application/vnd.github.raw',
  });
}

async function ensureProfileRepo(): Promise<void> {
  const res = await gh(`/repos/${GH_OWNER}/${PROFILE_REPO}`);
  if (res.ok) return;
  if (res.status !== 404) throw new GitHubError(res.status, `GitHub ${res.status}: profil deposu okunamadı`);
  const kind = await getOwnerKind();
  await ghJson(kind === 'user' ? '/user/repos' : `/orgs/${GH_OWNER}/repos`, {
    method: 'POST',
    body: JSON.stringify({
      name: PROFILE_REPO,
      description: 'Colony Wiki profile photos',
      private: true,
      auto_init: true,
      has_issues: false,
      has_projects: false,
      has_wiki: false,
    }),
  });
  // the first commit can take a moment to appear
  for (let i = 0; i < 10; i++) {
    const r = await gh(`/repos/${GH_OWNER}/${PROFILE_REPO}/git/ref/heads/${BRANCH}`);
    if (r.ok) return;
    await new Promise((ok) => setTimeout(ok, 600));
  }
}

async function avatarSha(person: string): Promise<string | null> {
  const res = await gh(`/repos/${GH_OWNER}/${PROFILE_REPO}/contents/${avatarPath(person)}?ref=${BRANCH}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new GitHubError(res.status, `GitHub ${res.status}: profil fotoğrafı okunamadı`);
  return ((await res.json()) as { sha: string }).sha;
}

export async function putAvatar(person: string, bytes: Buffer): Promise<string> {
  await ensureProfileRepo();
  const sha = await avatarSha(person);
  const out = await ghJson<{ content: { sha: string } }>(`/repos/${GH_OWNER}/${PROFILE_REPO}/contents/${avatarPath(person)}`, {
    method: 'PUT',
    body: JSON.stringify({
      message: `${person}: profil fotoğrafı`,
      content: bytes.toString('base64'),
      branch: BRANCH,
      author: authorFor(person),
      ...(sha ? { sha } : {}),
    }),
  });
  avatarCache = null;
  return out.content.sha.slice(0, 10);
}

export async function deleteAvatar(person: string): Promise<void> {
  const sha = await avatarSha(person).catch(() => null);
  if (!sha) return;
  await ghJson(`/repos/${GH_OWNER}/${PROFILE_REPO}/contents/${avatarPath(person)}`, {
    method: 'DELETE',
    body: JSON.stringify({ message: `${person}: profil fotoğrafı kaldırıldı`, sha, branch: BRANCH, author: authorFor(person) }),
  });
  avatarCache = null;
}

export { GH_OWNER };
