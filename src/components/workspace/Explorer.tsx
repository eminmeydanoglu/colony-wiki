'use client';

import { ChevronRight, File, FileText, Folder, FolderOpen, Home, Image as ImageIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Note, TreeFolder } from '@/lib/model';
import { cx, personColor, personLabel, timeAgo } from '@/lib/ui';
import { useWs } from './context';

const IMG = /\.(png|jpe?g|gif|webp|svg)$/i;

function storageKey(slug: string) {
  return `colony-open-${slug}`;
}

export function Explorer({ currentId, collapseSignal }: { currentId: string | null; collapseSignal: number }) {
  const { slug, model, authors, open, people } = useWs();
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey(slug));
      if (saved) setExpanded(new Set(JSON.parse(saved) as string[]));
      else setExpanded(new Set(model.tree.folders.map((f) => f.path)));
    } catch {
      setExpanded(new Set(model.tree.folders.map((f) => f.path)));
    }
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(storageKey(slug), JSON.stringify([...expanded]));
    } catch {}
  }, [expanded, loaded, slug]);

  // reveal the current note
  useEffect(() => {
    if (!currentId) return;
    const note = model.notes.get(currentId);
    if (!note) return;
    const folder = note.folder;
    if (!folder) return;
    setExpanded((prev) => {
      const next = new Set(prev);
      let acc = '';
      for (const seg of folder.split('/')) {
        acc = acc ? `${acc}/${seg}` : seg;
        next.add(acc);
      }
      return next.size === prev.size ? prev : next;
    });
  }, [currentId, model]);

  useEffect(() => {
    if (collapseSignal) setExpanded(new Set());
  }, [collapseSignal]);

  const toggle = (path: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });

  const now = useMemo(() => Date.now(), [model]);

  const whoDot = (n: Note) => {
    const a = authors?.[n.path]?.last;
    if (!a) return null;
    const fresh = now - new Date(a.date).getTime() < 36 * 3600 * 1000;
    return (
      <>
        {fresh && <span className="fresh">{timeAgo(a.date, now)}</span>}
        <span className="who" style={{ background: personColor(a.name, people) }} title={`Son düzenleyen: ${personLabel(a.name, people)}`} />
      </>
    );
  };

  const renderFolder = (f: TreeFolder, depth: number): React.ReactNode => {
    const isOpen = expanded.has(f.path);
    const active = f.index && f.index.id === currentId;
    return (
      <div key={f.path}>
        <button
          className={cx('tree-row folder', active && 'active')}
          style={{ ['--depth' as string]: depth }}
          onClick={() => {
            if (f.index && !active) {
              open(f.index.id);
              if (!isOpen) toggle(f.path);
            } else toggle(f.path);
          }}
          title={f.index?.desc || f.name}
        >
          <ChevronRight
            size={14}
            className={cx('chev', isOpen && 'open')}
            onClick={(e) => {
              e.stopPropagation();
              toggle(f.path);
            }}
          />
          {isOpen ? <FolderOpen size={15} className="ico" /> : <Folder size={15} className="ico" />}
          <span className="label">{f.index?.title && f.index.meta.title ? f.index.title : f.name}</span>
          {f.index && whoDot(f.index)}
        </button>
        {isOpen && (
          <div className="tree-children" style={{ ['--depth' as string]: depth }}>
            {renderChildren(f, depth + 1)}
          </div>
        )}
      </div>
    );
  };

  const renderChildren = (f: TreeFolder, depth: number): React.ReactNode => (
    <>
      {f.folders.map((sub) => renderFolder(sub, depth))}
      {f.notes.map((n) => (
        <button
          key={n.id}
          className={cx('tree-row', n.id === currentId && 'active')}
          style={{ ['--depth' as string]: depth }}
          onClick={() => open(n.id)}
          title={n.desc || n.title}
        >
          <span className="chev" />
          <FileText size={15} className="ico" />
          <span className="label">{n.title}</span>
          {whoDot(n)}
        </button>
      ))}
      {f.assets.map((a) => (
        <a
          key={a.path}
          className="tree-row"
          style={{ ['--depth' as string]: depth }}
          href={`/api/w/${slug}/raw?path=${encodeURIComponent(a.path)}&ref=${model.sha}`}
          target="_blank"
          rel="noreferrer"
          title={`${a.path} · ${(a.size / 1024).toFixed(0)} KB`}
        >
          <span className="chev" />
          {IMG.test(a.name) ? <ImageIcon size={15} className="ico" /> : <File size={15} className="ico" />}
          <span className="label">{a.name}</span>
        </a>
      ))}
    </>
  );

  const root = model.tree;
  return (
    <nav className="tree scroll" aria-label="Dosyalar">
      {root.index && (
        <button className={cx('tree-row', currentId === '_index' && 'active')} style={{ ['--depth' as string]: 0 }} onClick={() => open('_index')}>
          <span className="chev" />
          <Home size={15} className="ico" />
          <span className="label">Ana sayfa</span>
          {whoDot(root.index)}
        </button>
      )}
      {renderChildren(root, 0)}
    </nav>
  );
}
