'use client';

import { FileText, Folder, History, Link2 } from 'lucide-react';
import { useMemo } from 'react';
import type { Note, TreeFolder } from '@/lib/model';
import { fullDate, personColor, personLabel, timeAgo } from '@/lib/ui';
import { Markdown } from '../Markdown';
import { Avatar } from '../common';
import { useWs } from './context';

function folderOf(tree: TreeFolder, path: string): TreeFolder | null {
  if (!path) return tree;
  let cur: TreeFolder | undefined = tree;
  for (const seg of path.split('/')) {
    cur = cur?.folders.find((f) => f.name === seg);
    if (!cur) return null;
  }
  return cur ?? null;
}

function countNotes(f: TreeFolder): number {
  return f.notes.length + f.folders.reduce((s, x) => s + countNotes(x) + (x.index ? 1 : 0), 0);
}

export function NoteView({ note, onShowHistory }: { note: Note; onShowHistory: () => void }) {
  const { model, slug, authors, people, open } = useWs();
  const info = authors?.[note.path];
  const backlinks = model.backlinks.get(note.id) ?? [];
  const folder = note.isIndex ? folderOf(model.tree, note.folder) : null;
  const isRoot = note.id === '_index';

  const rootStats = useMemo(() => {
    if (!isRoot || !authors) return null;
    const contributors = new Map<string, number>();
    let last: { name: string; date: string } | null = null;
    for (const a of Object.values(authors)) {
      for (const n of a.authors) contributors.set(n, (contributors.get(n) ?? 0) + 1);
      if (a.last && (!last || a.last.date > last.date)) last = a.last;
    }
    return { contributors: [...contributors.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n), last };
  }, [isRoot, authors]);

  const childCard = (n: Note, kind: 'folder' | 'note', count?: number) => {
    const a = authors?.[n.path]?.last;
    return (
      <button key={n.id} className="card" onClick={() => open(n.id)}>
        <span className="card-title">
          {kind === 'folder' ? <Folder size={15} className="faint" /> : <FileText size={15} className="faint" />}
          {n.title}
          {kind === 'folder' && count !== undefined && <span className="faint" style={{ fontWeight: 400, fontSize: 12 }}>{count}</span>}
        </span>
        {n.desc && <span className="card-desc">{n.desc}</span>}
        {a && (
          <span className="card-foot">
            <Avatar name={a.name} people={people} px={16} />
            {personLabel(a.name, people)} · {timeAgo(a.date)}
          </span>
        )}
      </button>
    );
  };

  return (
    <article className="note">
      <h1 className="note-title">{note.title}</h1>
      {note.desc && <p className="note-desc">{note.desc}</p>}
      <div className="note-meta">
        {info?.last ? (
          <button className="item" onClick={onShowHistory} title={fullDate(info.last.date)}>
            <Avatar name={info.last.name} people={people} />
            <span>
              <strong style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{personLabel(info.last.name, people)}</strong> düzenledi ·{' '}
              {timeAgo(info.last.date)}
            </span>
          </button>
        ) : (
          <span className="item">{authors ? '' : 'Geçmiş yükleniyor…'}</span>
        )}
        {info && info.edits > 0 && (
          <button className="item" onClick={onShowHistory}>
            <History size={13} />
            {info.edits} düzenleme
          </button>
        )}
        {info && info.authors.length > 1 && (
          <span className="item">
            <span className="avatar-stack">
              {info.authors.slice(0, 5).map((a) => (
                <Avatar key={a} name={a} people={people} />
              ))}
            </span>
            {info.authors.length} kişi katkı verdi
          </span>
        )}
        {backlinks.length > 0 && (
          <span className="item">
            <Link2 size={13} />
            {backlinks.length} gelen bağlantı
          </span>
        )}
        {!note.isIndex && <span className="item">{note.words} kelime</span>}
        {note.tags.map((t) => (
          <span key={t} className="chip">
            #{t}
          </span>
        ))}
      </div>

      {isRoot && (
        <div className="stats">
          <div className="stat">
            <div className="num">{model.ordered.filter((n) => !n.isIndex).length}</div>
            <div className="lbl">sayfa</div>
          </div>
          <div className="stat">
            <div className="num">{model.ordered.filter((n) => n.isIndex).length - 1}</div>
            <div className="lbl">klasör</div>
          </div>
          <div className="stat">
            <div className="num" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {rootStats ? rootStats.contributors.length : '–'}
              {rootStats && (
                <span className="avatar-stack">
                  {rootStats.contributors.slice(0, 6).map((a) => (
                    <Avatar key={a} name={a} people={people} />
                  ))}
                </span>
              )}
            </div>
            <div className="lbl">katkı veren</div>
          </div>
          <div className="stat">
            <div className="num" style={{ fontSize: 16, paddingTop: 5 }}>{rootStats?.last ? timeAgo(rootStats.last.date) : '–'}</div>
            <div className="lbl">son değişiklik{rootStats?.last ? ` · ${personLabel(rootStats.last.name, people)}` : ''}</div>
          </div>
        </div>
      )}

      {folder && (folder.folders.length > 0 || folder.notes.length > 0) && (
        <>
          <h2 className="section-label">{isRoot ? 'İçerik' : 'Bu klasörde'}</h2>
          <div className="cards">
            {folder.folders.map((f) => (f.index ? childCard(f.index, 'folder', countNotes(f)) : null))}
            {folder.notes.map((n) => childCard(n, 'note'))}
          </div>
        </>
      )}

      {(note.isIndex ? note.authored : note.body).trim() ? (
        <Markdown source={note.isIndex ? note.authored : note.body} model={model} slug={slug} onOpen={open} />
      ) : (
        !note.isIndex && <p className="faint">Bu sayfa henüz boş.</p>
      )}

      {backlinks.length > 0 && (
        <section style={{ marginTop: 48, paddingTop: 18, borderTop: '1px solid var(--border)' }}>
          <h2 className="section-label">Bu sayfaya bağlananlar</h2>
          <div className="cards" style={{ marginBottom: 0 }}>
            {backlinks.map((id) => {
              const n = model.notes.get(id);
              return n ? childCard(n, n.isIndex ? 'folder' : 'note') : null;
            })}
          </div>
        </section>
      )}
    </article>
  );
}
