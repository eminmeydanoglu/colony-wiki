// Client-side model of one wiki snapshot: notes, folder tree, links and backlinks.

import { parse as parseYaml } from 'yaml';

export type RawSnapshot = {
  sha: string;
  notes: { path: string; content: string }[];
  assets: { path: string; size: number }[];
};

export type FileAuthors = {
  edits: number;
  last: { name: string; date: string; message: string; sha: string } | null;
  authors: string[];
};

export type Note = {
  id: string; // path without .md, e.g. "bilgi/kurallar" or "bilgi/_index" or "_index"
  path: string; // "bilgi/kurallar.md"
  folder: string; // "bilgi" ("" for root)
  isIndex: boolean;
  title: string;
  desc: string;
  tags: string[];
  meta: Record<string, unknown>;
  raw: string;
  body: string; // content after frontmatter
  generated: string; // _index.md: part above *** (tool-written)
  authored: string; // _index.md: part below ***; other notes: body
  words: number;
  out: string[]; // resolved outgoing note ids (authored links)
  outGenerated: string[]; // resolved outgoing ids from the generated index block
  unresolved: string[];
};

export type TreeFolder = {
  kind: 'folder';
  name: string;
  path: string; // "bilgi" or "" for root
  index: Note | null;
  folders: TreeFolder[];
  notes: Note[];
  assets: { path: string; name: string; size: number }[];
};

export type Model = {
  sha: string;
  notes: Map<string, Note>;
  ordered: Note[];
  assets: { path: string; size: number }[];
  tree: TreeFolder;
  backlinks: Map<string, string[]>;
  resolve: (target: string) => { note?: Note; asset?: string; folder?: string } | null;
};

const WIKILINK = /(!?)\[\[([^\[\]\n]+?)\]\]/g;

export function splitFrontmatter(raw: string): { meta: Record<string, unknown>; body: string } {
  if (!raw.startsWith('---')) return { meta: {}, body: raw };
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { meta: {}, body: raw };
  let meta: Record<string, unknown> = {};
  try {
    const parsed = parseYaml(m[1]);
    if (parsed && typeof parsed === 'object') meta = parsed as Record<string, unknown>;
  } catch {}
  return { meta, body: raw.slice(m[0].length) };
}

export function lastSegment(path: string): string {
  const parts = path.split('/');
  return parts[parts.length - 1];
}

/** Parse a wikilink's inner text: target, anchor, alias. */
export function parseLink(inner: string): { target: string; anchor: string; alias: string } {
  const pipe = inner.indexOf('|');
  const alias = pipe >= 0 ? inner.slice(pipe + 1).trim() : '';
  const left = (pipe >= 0 ? inner.slice(0, pipe) : inner).trim();
  const hash = left.indexOf('#');
  return {
    target: (hash >= 0 ? left.slice(0, hash) : left).trim(),
    anchor: hash >= 0 ? left.slice(hash + 1).trim() : '',
    alias,
  };
}

/** Text outside fenced code blocks and inline code, for link scanning. */
export function stripCode(md: string): string {
  return md.replace(/```[\s\S]*?(```|$)/g, '').replace(/~~~[\s\S]*?(~~~|$)/g, '').replace(/`[^`\n]*`/g, '');
}

function countWords(s: string): number {
  const m = stripCode(s).match(/[\p{L}\p{N}]+/gu);
  return m ? m.length : 0;
}

export function buildModel(snap: RawSnapshot, slug: string): Model {
  const notes = new Map<string, Note>();
  for (const f of snap.notes) {
    const id = f.path.replace(/\.md$/i, '');
    const isIndex = lastSegment(id) === '_index';
    const folder = id.includes('/') ? id.slice(0, id.lastIndexOf('/')) : '';
    const { meta, body } = splitFrontmatter(f.content);
    let generated = '';
    let authored = body;
    if (isIndex) {
      const m = body.match(/^\*\*\*\s*$/m);
      if (m && m.index !== undefined) {
        generated = body.slice(0, m.index);
        authored = body.slice(m.index + m[0].length);
      } else {
        generated = '';
        authored = body;
      }
    }
    const name = typeof meta.name === 'string' ? meta.name : '';
    // drop the tool-written "# <name>" heading
    const dropH1 = (s: string) =>
      s.replace(/^\s*#\s+(.+)\n?/, (all, h: string) => (h.trim() === name || h.trim() === id || h.trim() === lastSegment(name) ? '' : all));
    if (isIndex) generated = dropH1(generated);
    else authored = dropH1(authored);
    const title =
      typeof meta.title === 'string' && meta.title.trim()
        ? meta.title.trim()
        : isIndex
          ? folder
            ? lastSegment(folder)
            : slug
          : lastSegment(id);
    notes.set(id, {
      id,
      path: f.path,
      folder,
      isIndex,
      title,
      desc: typeof meta.desc === 'string' ? meta.desc : '',
      tags: Array.isArray(meta.tags) ? (meta.tags as unknown[]).map(String) : [],
      meta,
      raw: f.content,
      body,
      generated,
      authored,
      words: countWords(isIndex ? authored : body),
      out: [],
      outGenerated: [],
      unresolved: [],
    });
  }
  // an index note's "folder" is the folder it describes
  for (const n of notes.values()) if (n.isIndex) n.folder = n.id === '_index' ? '' : n.id.slice(0, -'/_index'.length);

  const assetSet = new Set(snap.assets.map((a) => a.path));
  const byBasename = new Map<string, Note[]>();
  for (const n of notes.values()) {
    if (n.isIndex) continue;
    const b = lastSegment(n.id).toLowerCase();
    byBasename.set(b, [...(byBasename.get(b) ?? []), n]);
  }

  const resolve = (rawTarget: string) => {
    let t = rawTarget.trim().replace(/^\/+/, '').replace(/\\/g, '/');
    if (!t) return null;
    if (assetSet.has(t)) return { asset: t };
    t = t.replace(/\.md$/i, '').replace(/\/+$/, '');
    if (t === '' || t === '_index') return notes.has('_index') ? { note: notes.get('_index')! } : null;
    if (notes.has(t)) return { note: notes.get(t)! };
    if (notes.has(`${t}/_index`)) return { note: notes.get(`${t}/_index`)!, folder: t };
    const lower = t.toLowerCase();
    for (const n of notes.values()) if (n.id.toLowerCase() === lower) return { note: n };
    const cands = byBasename.get(lastSegment(lower));
    if (cands && cands.length === 1) return { note: cands[0] };
    for (const a of assetSet) if (lastSegment(a) === lastSegment(t)) return { asset: a };
    return null;
  };

  const backlinks = new Map<string, string[]>();
  const addBack = (to: string, from: string) => {
    const list = backlinks.get(to) ?? [];
    if (!list.includes(from)) list.push(from);
    backlinks.set(to, list);
  };
  for (const n of notes.values()) {
    const scan = (text: string, into: string[], recordBack: boolean) => {
      for (const m of stripCode(text).matchAll(WIKILINK)) {
        if (m[1]) continue; // embeds are not graph links
        const { target } = parseLink(m[2]);
        const r = resolve(target);
        if (r?.note) {
          if (r.note.id !== n.id && !into.includes(r.note.id)) into.push(r.note.id);
          if (recordBack && r.note.id !== n.id) addBack(r.note.id, n.id);
        } else if (!r?.asset && target && !target.startsWith('.') && !n.unresolved.includes(target)) {
          n.unresolved.push(target);
        }
      }
    };
    if (n.isIndex) {
      scan(n.generated, n.outGenerated, false);
      scan(n.authored, n.out, true);
    } else {
      scan(n.body, n.out, true);
    }
  }

  // folder tree
  const root: TreeFolder = { kind: 'folder', name: slug, path: '', index: notes.get('_index') ?? null, folders: [], notes: [], assets: [] };
  const folderAt = (path: string): TreeFolder => {
    if (!path) return root;
    let cur = root;
    let acc = '';
    for (const seg of path.split('/')) {
      acc = acc ? `${acc}/${seg}` : seg;
      let next = cur.folders.find((f) => f.name === seg);
      if (!next) {
        next = { kind: 'folder', name: seg, path: acc, index: null, folders: [], notes: [], assets: [] };
        cur.folders.push(next);
      }
      cur = next;
    }
    return cur;
  };
  for (const n of notes.values()) {
    if (n.isIndex) {
      if (n.id !== '_index') folderAt(n.folder).index = n;
    } else folderAt(n.folder).notes.push(n);
  }
  for (const a of snap.assets) {
    const dir = a.path.includes('/') ? a.path.slice(0, a.path.lastIndexOf('/')) : '';
    folderAt(dir).assets.push({ path: a.path, name: lastSegment(a.path), size: a.size });
  }
  const sortTree = (f: TreeFolder) => {
    f.folders.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    f.notes.sort((a, b) => lastSegment(a.id).localeCompare(lastSegment(b.id), 'tr'));
    f.assets.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    f.folders.forEach(sortTree);
  };
  sortTree(root);

  const ordered = [...notes.values()].sort((a, b) => a.id.localeCompare(b.id, 'tr'));
  return { sha: snap.sha, notes, ordered, assets: snap.assets, tree: root, backlinks, resolve };
}

/** URL path segment for a note id: "bilgi/_index" -> "bilgi", "_index" -> "". */
export function noteRoute(id: string): string {
  if (id === '_index') return '';
  return id.endsWith('/_index') ? id.slice(0, -'/_index'.length) : id;
}

export function noteFromRoute(model: Model, route: string): Note | null {
  const r = decodeURIComponent(route).replace(/^\/+|\/+$/g, '');
  if (!r) return model.notes.get('_index') ?? null;
  return model.notes.get(r) ?? model.notes.get(`${r}/_index`) ?? null;
}

// ---------------------------------------------------------------- search

export type SearchHit = { note: Note; score: number; snippet: string; match: string };

function fold(s: string): string {
  return s
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

export function search(model: Model, query: string, limit = 50): SearchHit[] {
  const q = fold(query.trim());
  if (!q) return [];
  const terms = q.split(/\s+/).filter(Boolean);
  const hits: SearchHit[] = [];
  for (const n of model.notes.values()) {
    const title = fold(n.title);
    const id = fold(n.id);
    const desc = fold(n.desc);
    const body = fold(n.isIndex ? n.authored : n.body);
    let score = 0;
    let ok = true;
    for (const t of terms) {
      let s = 0;
      if (title === t) s += 60;
      else if (title.startsWith(t)) s += 35;
      else if (title.includes(t)) s += 25;
      if (id.includes(t)) s += 10;
      if (desc.includes(t)) s += 8;
      const count = body.split(t).length - 1;
      s += Math.min(count, 10) * 2;
      if (!s) {
        ok = false;
        break;
      }
      score += s;
    }
    if (!ok) continue;
    const plain = (n.isIndex ? n.authored : n.body).replace(/\s+/g, ' ');
    const foldedPlain = fold(plain);
    const at = foldedPlain.indexOf(terms[0]);
    const snippet = at >= 0 ? (at > 50 ? '…' : '') + plain.slice(Math.max(0, at - 50), at + 110) + '…' : n.desc;
    hits.push({ note: n, score, snippet, match: terms[0] });
  }
  hits.sort((a, b) => b.score - a.score || a.note.id.localeCompare(b.note.id));
  return hits.slice(0, limit);
}

export function fuzzyNotes(model: Model, query: string, limit = 30): Note[] {
  const q = fold(query.trim());
  const all = model.ordered;
  if (!q) return all.slice(0, limit);
  const scored: { n: Note; s: number }[] = [];
  for (const n of all) {
    const hay = fold(`${n.title} ${n.id}`);
    let s = 0;
    if (fold(n.title).startsWith(q)) s = 100;
    else if (hay.includes(q)) s = 60;
    else {
      // subsequence match
      let i = 0;
      for (const ch of hay) if (ch === q[i]) i++;
      if (i === q.length) s = 20;
    }
    if (s) scored.push({ n, s: s - n.id.length * 0.1 });
  }
  return scored.sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.n);
}

export { fold };
