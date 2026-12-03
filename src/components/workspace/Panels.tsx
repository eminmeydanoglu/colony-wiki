'use client';

import { Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { search, type Note } from '@/lib/model';
import { cx, dayKey, fullDate, personColor, personLabel, timeAgo } from '@/lib/ui';
import { Graph } from '../Graph';
import { Avatar } from '../common';
import { getJson, useWs } from './context';

type Commit = { sha: string; message: string; author: string; date: string };

function Highlight({ text, term }: { text: string; term: string }) {
  if (!term) return <>{text}</>;
  const fold = (s: string) => s.toLocaleLowerCase('tr-TR');
  const i = fold(text).indexOf(fold(term));
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + term.length)}</mark>
      {text.slice(i + term.length)}
    </>
  );
}

export function SearchPanel({ autoFocus }: { autoFocus: boolean }) {
  const { model, open } = useWs();
  const [q, setQ] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);
  const hits = useMemo(() => search(model, q), [model, q]);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}>
      <div style={{ padding: '0 10px 8px', position: 'relative' }}>
        <Search size={14} className="faint" style={{ position: 'absolute', left: 21, top: 11 }} />
        <input ref={ref} className="input" style={{ paddingLeft: 32 }} placeholder="Wiki'de ara…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="scroll" style={{ flex: 1, padding: '0 6px 20px' }}>
        {q && hits.length === 0 && <div className="empty">Sonuç yok.</div>}
        {!q && <div className="empty">Başlıkta, açıklamada ve metinde arar.</div>}
        {hits.map((h) => (
          <button key={h.note.id} className="search-hit" onClick={() => open(h.note.id)}>
            <div className="t">
              <Highlight text={h.note.title} term={q.trim().split(/\s+/)[0]} />
            </div>
            <div className="p">{h.note.id.replace(/\/?_index$/, '/') || '/'}</div>
            {h.snippet && (
              <div className="s">
                <Highlight text={h.snippet} term={q.trim().split(/\s+/)[0]} />
              </div>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

export function CommitRow({ c, onClick }: { c: Commit; onClick: () => void }) {
  const { people } = useWs();
  return (
    <button className="commit" onClick={onClick} title={fullDate(c.date)}>
      <Avatar name={c.author} people={people} />
      <span className="body">
        <span className="msg">{c.message.split('\n')[0]}</span>
        <span className="sub" style={{ display: 'block' }}>
          {personLabel(c.author, people)} · {timeAgo(c.date)}
        </span>
      </span>
    </button>
  );
}

function useCommits(url: string | null, key: string) {
  const [commits, setCommits] = useState<Commit[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    setError('');
    getJson<{ commits: Commit[] }>(url)
      .then((d) => !cancelled && setCommits(d.commits))
      .catch((e) => !cancelled && setError((e as Error).message));
    return () => {
      cancelled = true;
    };
  }, [url, key]);
  return { commits, error };
}

export function ActivityPanel() {
  const { slug, model, openCommit } = useWs();
  const { commits, error } = useCommits(`/api/w/${slug}/history?n=80`, model.sha);
  if (error) return <div className="empty error-text">{error}</div>;
  if (!commits) return <div className="empty">Yükleniyor…</div>;
  if (!commits.length) return <div className="empty">Henüz değişiklik yok.</div>;
  let lastDay = '';
  return (
    <div className="scroll" style={{ flex: 1, padding: '0 6px 24px' }}>
      {commits.map((c) => {
        const day = dayKey(c.date);
        const label = day !== lastDay ? day : null;
        lastDay = day;
        return (
          <div key={c.sha}>
            {label && <div className="day-label">{label}</div>}
            <CommitRow c={c} onClick={() => openCommit(c.sha)} />
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- right panel

function LinkList({ ids, empty }: { ids: string[]; empty: string }) {
  const { model, open } = useWs();
  if (!ids.length) return <div className="empty">{empty}</div>;
  return (
    <>
      {ids.map((id) => {
        const n = model.notes.get(id);
        if (!n) return null;
        return (
          <button key={id} className="link-item" onClick={() => open(id)} title={n.id}>
            <div className="t">{n.title}</div>
            {n.desc && <div className="s">{n.desc}</div>}
          </button>
        );
      })}
    </>
  );
}

export function LocalGraph({ note, depth }: { note: Note; depth: number }) {
  const { model, open } = useWs();
  const data = useMemo(() => {
    const ids = new Set<string>([note.id]);
    const neighbors = (id: string) => {
      const n = model.notes.get(id);
      const out = new Set<string>([...(n?.out ?? []), ...(n?.outGenerated ?? []), ...(model.backlinks.get(id) ?? [])]);
      for (const m of model.notes.values()) if (m.outGenerated.includes(id)) out.add(m.id);
      return out;
    };
    let frontier = [note.id];
    for (let d = 0; d < depth; d++) {
      const next: string[] = [];
      for (const id of frontier) for (const nb of neighbors(id)) if (!ids.has(nb)) (ids.add(nb), next.push(nb));
      frontier = next;
    }
    const links: { source: string; target: string; generated: boolean }[] = [];
    const seen = new Set<string>();
    const degree = new Map<string, number>();
    for (const id of ids) {
      const n = model.notes.get(id)!;
      const add = (t: string, generated: boolean) => {
        if (!ids.has(t)) return;
        const k = [id, t].sort().join('|');
        if (seen.has(k)) return;
        seen.add(k);
        links.push({ source: id, target: t, generated });
        degree.set(id, (degree.get(id) ?? 0) + 1);
        degree.set(t, (degree.get(t) ?? 0) + 1);
      };
      n.out.forEach((t) => add(t, false));
      n.outGenerated.forEach((t) => add(t, true));
    }
    const nodes = [...ids].map((id) => {
      const n = model.notes.get(id)!;
      return { id, label: n.title, note: n, color: id === note.id ? 'var-accent' : 'var-node', degree: degree.get(id) ?? 0 };
    });
    return { nodes, links };
  }, [model, note, depth]);

  // resolve CSS variables for canvas colors
  const [colors, setColors] = useState({ accent: '#8b7cf6', node: '#8a8a96' });
  useEffect(() => {
    const read = () => {
      const cs = getComputedStyle(document.documentElement);
      setColors({ accent: cs.getPropertyValue('--accent').trim() || '#8b7cf6', node: cs.getPropertyValue('--graph-node').trim() || '#8a8a96' });
    };
    read();
    window.addEventListener('colony-theme', read);
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', read);
    return () => {
      window.removeEventListener('colony-theme', read);
      mq.removeEventListener('change', read);
    };
  }, []);
  const nodes = useMemo(
    () => data.nodes.map((n) => ({ ...n, color: n.color === 'var-accent' ? colors.accent : colors.node })),
    [data.nodes, colors],
  );

  return (
    <div className="local-graph">
      <Graph nodes={nodes} links={data.links} currentId={note.id} labels="auto" compact onOpen={open} />
    </div>
  );
}

export function RightPanel({
  note,
  tab,
  setTab,
}: {
  note: Note | null;
  tab: 'links' | 'history';
  setTab: (t: 'links' | 'history') => void;
}) {
  const { model, slug, openCommit } = useWs();
  const [depth, setDepth] = useState(1);
  const { commits, error } = useCommits(note && tab === 'history' ? `/api/w/${slug}/history?path=${encodeURIComponent(note.path)}&n=50` : null, `${model.sha}${note?.path}`);
  const backlinks = note ? (model.backlinks.get(note.id) ?? []) : [];
  return (
    <>
      <div className="tabs">
        <button className={cx('tab', tab === 'links' && 'active')} onClick={() => setTab('links')}>
          Bağlantılar
        </button>
        <button className={cx('tab', tab === 'history' && 'active')} onClick={() => setTab('history')}>
          Geçmiş
        </button>
      </div>
      <div className="panel scroll">
        {!note && <div className="empty">Bir sayfa aç.</div>}
        {note && tab === 'links' && (
          <>
            <section className="panel-section">
              <div className="panel-title">
                Yerel graph
                <span className="seg">
                  <button className={cx(depth === 1 && 'on')} onClick={() => setDepth(1)}>
                    1
                  </button>
                  <button className={cx(depth === 2 && 'on')} onClick={() => setDepth(2)}>
                    2
                  </button>
                </span>
              </div>
              <LocalGraph note={note} depth={depth} />
            </section>
            <section className="panel-section">
              <div className="panel-title">Gelen bağlantılar · {backlinks.length}</div>
              <LinkList ids={backlinks} empty="Bu sayfaya bağlanan yok." />
            </section>
            <section className="panel-section">
              <div className="panel-title">Giden bağlantılar · {note.out.length}</div>
              <LinkList ids={note.out} empty="Bu sayfa başka sayfaya bağlanmıyor." />
            </section>
            {note.unresolved.length > 0 && (
              <section className="panel-section">
                <div className="panel-title">Henüz olmayan sayfalar · {note.unresolved.length}</div>
                {note.unresolved.map((u) => (
                  <div key={u} className="link-item" style={{ cursor: 'default' }}>
                    <div className="t faint">{u}</div>
                  </div>
                ))}
              </section>
            )}
          </>
        )}
        {note && tab === 'history' && (
          <>
            {error && <div className="empty error-text">{error}</div>}
            {!error && !commits && <div className="empty">Yükleniyor…</div>}
            {commits && commits.length === 0 && <div className="empty">Geçmiş yok.</div>}
            {commits?.map((c) => <CommitRow key={c.sha} c={c} onClick={() => openCommit(c.sha, note.path)} />)}
          </>
        )}
      </div>
    </>
  );
}
