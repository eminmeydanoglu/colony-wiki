'use client';

import { Maximize2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { fold, lastSegment } from '@/lib/model';
import { cx, personColor, personKey, personLabel, timeAgo } from '@/lib/ui';
import { Graph, fitGraph, type GraphNode } from '../Graph';
import { Avatar } from '../common';
import { useWs } from './context';

const FOLDER_COLORS = ['#8b7cf6', '#2dd4bf', '#f5b14c', '#fb7185', '#60a5fa', '#a3e635', '#f472b6', '#38bdf8', '#c084fc', '#34d399'];

type Opts = { color: 'folder' | 'person'; showIndex: boolean; labels: 'auto' | 'always' };

function loadOpts(): Opts {
  const d: Opts = { color: 'folder', showIndex: true, labels: 'auto' };
  try {
    return { ...d, ...(JSON.parse(localStorage.getItem('colony-graph') ?? '{}') as Partial<Opts>) };
  } catch {
    return d;
  }
}

export function GraphView({ currentId }: { currentId: string | null }) {
  const { model, authors, people, open } = useWs();
  const [opts, setOpts] = useState<Opts>({ color: 'folder', showIndex: true, labels: 'auto' });
  const [filter, setFilter] = useState('');
  const [tip, setTip] = useState<{ node: GraphNode; x: number; y: number } | null>(null);
  const [nodeGray, setNodeGray] = useState('#8a8a96');

  useEffect(() => setOpts(loadOpts()), []);
  useEffect(() => {
    try {
      localStorage.setItem('colony-graph', JSON.stringify(opts));
    } catch {}
  }, [opts]);
  useEffect(() => {
    const read = () => setNodeGray(getComputedStyle(document.documentElement).getPropertyValue('--graph-node').trim() || '#8a8a96');
    read();
    window.addEventListener('colony-theme', read);
    return () => window.removeEventListener('colony-theme', read);
  }, []);

  const topFolders = useMemo(() => model.tree.folders.map((f) => f.name), [model]);

  const colorFor = useMemo(() => {
    return (id: string): string => {
      const n = model.notes.get(id)!;
      if (opts.color === 'person') {
        const a = authors?.[n.path]?.last?.name;
        return a ? personColor(a, people) : nodeGray;
      }
      if (n.id === '_index') return FOLDER_COLORS[0];
      const top = n.id.includes('/') ? n.id.split('/')[0] : null;
      if (!top) return nodeGray;
      return FOLDER_COLORS[(topFolders.indexOf(top) + 1) % FOLDER_COLORS.length];
    };
  }, [model, authors, opts.color, people, nodeGray, topFolders]);

  const data = useMemo(() => {
    const visible = model.ordered.filter((n) => opts.showIndex || !n.isIndex);
    const ids = new Set(visible.map((n) => n.id));
    const seen = new Set<string>();
    const links: { source: string; target: string; generated: boolean }[] = [];
    const degree = new Map<string, number>();
    const add = (a: string, b: string, generated: boolean) => {
      if (!ids.has(a) || !ids.has(b) || a === b) return;
      const k = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (seen.has(k)) return;
      seen.add(k);
      links.push({ source: a, target: b, generated });
      degree.set(a, (degree.get(a) ?? 0) + 1);
      degree.set(b, (degree.get(b) ?? 0) + 1);
    };
    for (const n of visible) {
      n.out.forEach((t) => add(n.id, t, false));
      if (opts.showIndex) n.outGenerated.forEach((t) => add(n.id, t, true));
    }
    const nodes = visible.map((n) => ({ id: n.id, label: n.title, note: n, color: colorFor(n.id), degree: degree.get(n.id) ?? 0 }));
    return { nodes, links };
  }, [model, opts.showIndex, colorFor]);

  const focusIds = useMemo(() => {
    const q = fold(filter.trim());
    if (!q) return null;
    return new Set(data.nodes.filter((n) => fold(`${n.label} ${n.id} ${n.note.desc}`).includes(q)).map((n) => n.id));
  }, [filter, data.nodes]);

  const legend = useMemo(() => {
    if (opts.color === 'person') {
      const seen = new Map<string, string>();
      for (const n of model.notes.values()) {
        const a = authors?.[n.path]?.last?.name;
        if (a) seen.set(personKey(a, people) ?? a, a);
      }
      return [...seen.values()].map((a) => ({ label: personLabel(a, people), color: personColor(a, people) }));
    }
    const items = [{ label: 'Ana sayfa', color: FOLDER_COLORS[0] }];
    topFolders.forEach((f, i) => items.push({ label: `${f}/`, color: FOLDER_COLORS[(i + 1) % FOLDER_COLORS.length] }));
    if (model.tree.notes.length) items.push({ label: 'kökteki sayfalar', color: nodeGray });
    return items;
  }, [opts.color, model, authors, people, topFolders, nodeGray]);

  const tipInfo = tip ? authors?.[tip.node.note.path]?.last : null;

  return (
    <div className="graph-view">
      <Graph
        nodes={data.nodes}
        links={data.links}
        currentId={currentId}
        focusIds={focusIds}
        labels={opts.labels}
        onOpen={open}
        onHover={(node, pos) => setTip(node && pos ? { node, x: pos.x, y: pos.y } : null)}
      />
      <div className="graph-controls">
        <input className="input" style={{ height: 30 }} placeholder="Süz…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <div className="row">
          <span className="muted">Renk</span>
          <span className="seg">
            <button className={cx(opts.color === 'folder' && 'on')} onClick={() => setOpts({ ...opts, color: 'folder' })}>
              Klasör
            </button>
            <button className={cx(opts.color === 'person' && 'on')} onClick={() => setOpts({ ...opts, color: 'person' })}>
              Son düzenleyen
            </button>
          </span>
        </div>
        <div className="row">
          <span className="muted">Klasör sayfaları</span>
          <button
            className={cx('switch', opts.showIndex && 'on')}
            onClick={() => setOpts({ ...opts, showIndex: !opts.showIndex })}
            aria-pressed={opts.showIndex}
            aria-label="Klasör sayfalarını göster"
          />
        </div>
        <div className="row">
          <span className="muted">Etiketler hep görünsün</span>
          <button
            className={cx('switch', opts.labels === 'always' && 'on')}
            onClick={() => setOpts({ ...opts, labels: opts.labels === 'always' ? 'auto' : 'always' })}
            aria-pressed={opts.labels === 'always'}
            aria-label="Etiketleri hep göster"
          />
        </div>
        <div className="row">
          <span className="faint">
            {data.nodes.length} sayfa · {data.links.length} bağlantı
          </span>
          <button className="icon-btn" style={{ width: 26, height: 26 }} onClick={fitGraph} title="Sığdır">
            <Maximize2 size={14} />
          </button>
        </div>
        <div className="legend">
          {legend.map((l) => (
            <div key={l.label} className="li">
              <span className="sw" style={{ background: l.color }} />
              {l.label}
            </div>
          ))}
        </div>
      </div>
      {tip && (
        <div className="graph-tooltip" style={{ left: Math.max(8, tip.x + 14), top: Math.max(8, tip.y + 14) }}>
          <div className="t">{tip.node.label}</div>
          <div className="faint" style={{ fontSize: 11.5 }}>
            {tip.node.note.isIndex ? `${tip.node.note.folder || lastSegment(tip.node.id)}/` : tip.node.id}
          </div>
          {tip.node.note.desc && <div className="d">{tip.node.note.desc}</div>}
          {tipInfo && (
            <div className="w">
              <Avatar name={tipInfo.name} people={people} px={16} />
              {personLabel(tipInfo.name, people)} · {timeAgo(tipInfo.date)}
            </div>
          )}
        </div>
      )}
      <div className="graph-hint desktop-only">Tıkla: aç · sürükle: taşı · tekerlek: yakınlaştır</div>
    </div>
  );
}
