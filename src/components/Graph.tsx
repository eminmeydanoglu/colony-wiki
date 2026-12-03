'use client';

import { useEffect, useRef, useState } from 'react';
import type { Note } from '@/lib/model';

export type GraphNode = {
  id: string;
  label: string;
  note: Note;
  color: string;
  r: number;
  x?: number;
  y?: number;
  vx?: number;
  vy?: number;
};
export type GraphLink = { source: string | GraphNode; target: string | GraphNode; generated: boolean };

type Props = {
  nodes: { id: string; label: string; note: Note; color: string; degree: number }[];
  links: { source: string; target: string; generated: boolean }[];
  currentId?: string | null;
  focusIds?: Set<string> | null; // when set, everything else is dimmed (search filter)
  labels: 'auto' | 'always';
  compact?: boolean;
  onOpen: (id: string) => void;
  onHover?: (node: GraphNode | null, pos: { x: number; y: number } | null) => void;
};

type Theme = { link: string; linkHi: string; label: string; accent: string; bg: string };

function readTheme(el: HTMLElement): Theme {
  const cs = getComputedStyle(el);
  const v = (n: string, f: string) => cs.getPropertyValue(n).trim() || f;
  return {
    link: v('--graph-link', 'rgba(150,150,170,.2)'),
    linkHi: v('--graph-link-hi', '#8b7cf6'),
    label: v('--graph-label', '#ccc'),
    accent: v('--accent', '#8b7cf6'),
    bg: v('--bg-2', '#1e1e21'),
  };
}

const id = (x: string | GraphNode) => (typeof x === 'string' ? x : x.id);

export function Graph({ nodes, links, currentId, focusIds, labels, compact, onOpen, onHover }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const fgRef = useRef<any>(null);
  const nodeMap = useRef(new Map<string, GraphNode>());
  const state = useRef({
    hover: null as string | null,
    neighbors: new Set<string>(),
    adjacency: new Map<string, Set<string>>(),
    currentId: currentId ?? null,
    focusIds: focusIds ?? null,
    labels,
    compact: !!compact,
    theme: null as Theme | null,
    fitted: false,
    onOpen,
    onHover,
  });
  const [ready, setReady] = useState(false);

  state.current.currentId = currentId ?? null;
  state.current.focusIds = focusIds ?? null;
  state.current.labels = labels;
  state.current.onOpen = onOpen;
  state.current.onHover = onHover;

  // create the graph once
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let ro: ResizeObserver | null = null;
    let fitListener: (() => void) | null = null;
    const refreshTheme = () => {
      state.current.theme = readTheme(host);
    };
    refreshTheme();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', refreshTheme);
    window.addEventListener('colony-theme', refreshTheme);

    import('force-graph').then(({ default: ForceGraph }) => {
      if (disposed) return;
      const s = state.current;
      const fg = new ForceGraph<GraphNode, GraphLink>(host)
        .width(host.clientWidth)
        .height(host.clientHeight)
        .backgroundColor('rgba(0,0,0,0)')
        .nodeId('id')
        .nodeRelSize(1)
        .autoPauseRedraw(false)
        .minZoom(0.2)
        .maxZoom(s.compact ? 3.2 : 8)
        .warmupTicks(s.compact ? 160 : 0)
        .cooldownTicks(s.compact ? 60 : 320)
        .d3VelocityDecay(0.32)
        .linkColor((l: GraphLink) => {
          const t = s.theme!;
          if (s.hover) {
            const touches = id(l.source) === s.hover || id(l.target) === s.hover;
            return touches ? t.linkHi : t.link;
          }
          return t.link;
        })
        .linkWidth((l: GraphLink) => (s.hover && (id(l.source) === s.hover || id(l.target) === s.hover) ? 1.6 : 1))
        .linkLineDash((l: GraphLink) => (l.generated ? [2, 2] : null))
        .nodeCanvasObject((node: GraphNode, ctx: CanvasRenderingContext2D, scale: number) => {
          const t = s.theme!;
          const x = node.x ?? 0;
          const y = node.y ?? 0;
          const isHover = s.hover === node.id;
          const isNeighbor = s.neighbors.has(node.id);
          const isCurrent = s.currentId === node.id;
          const inFocus = s.focusIds ? s.focusIds.has(node.id) : true;
          let alpha = 1;
          if (s.hover && !isHover && !isNeighbor) alpha = 0.16;
          else if (!inFocus) alpha = 0.12;
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.arc(x, y, node.r, 0, 2 * Math.PI);
          ctx.fillStyle = node.color;
          ctx.fill();
          if (node.note.isIndex) {
            ctx.lineWidth = 1.2 / scale;
            ctx.strokeStyle = t.bg;
            ctx.beginPath();
            ctx.arc(x, y, node.r * 0.45, 0, 2 * Math.PI);
            ctx.stroke();
          }
          if (isCurrent || isHover) {
            ctx.lineWidth = 1.8 / scale;
            ctx.strokeStyle = t.accent;
            ctx.beginPath();
            ctx.arc(x, y, node.r + 2.5 / scale + 1, 0, 2 * Math.PI);
            ctx.stroke();
          }
          // labels fade in as you zoom
          let labelAlpha = 0;
          if (s.labels === 'always' || isHover || isCurrent || (s.hover && isNeighbor)) labelAlpha = 1;
          else if (s.focusIds && inFocus) labelAlpha = 1;
          else {
            const start = s.compact ? 0.9 : 1.15;
            labelAlpha = Math.max(0, Math.min(1, (scale - start) / 0.55));
          }
          if (labelAlpha > 0.02) {
            const size = Math.max(11 / scale, 1.5);
            ctx.font = `${isHover || isCurrent ? 600 : 500} ${size}px Inter, ui-sans-serif, system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.globalAlpha = alpha * labelAlpha;
            ctx.fillStyle = t.label;
            const text = node.label.length > 34 ? node.label.slice(0, 32) + '…' : node.label;
            ctx.fillText(text, x, y + node.r + 3 / scale);
          }
          ctx.globalAlpha = 1;
        })
        .nodePointerAreaPaint((node: GraphNode, color: string, ctx: CanvasRenderingContext2D) => {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(node.x ?? 0, node.y ?? 0, node.r + 3, 0, 2 * Math.PI);
          ctx.fill();
        })
        .onNodeHover((node: GraphNode | null) => {
          s.hover = node?.id ?? null;
          s.neighbors = node ? (s.adjacency.get(node.id) ?? new Set()) : new Set();
          host.style.cursor = node ? 'pointer' : '';
          if (s.onHover) {
            if (node && node.x !== undefined && node.y !== undefined) {
              const p = fg.graph2ScreenCoords(node.x, node.y);
              s.onHover(node, { x: p.x, y: p.y });
            } else s.onHover(null, null);
          }
        })
        .onNodeClick((node: GraphNode) => s.onOpen(node.id))
        .onNodeDragEnd((node: GraphNode) => {
          // keep dragged nodes where they were dropped, Obsidian-style
          (node as GraphNode & { fx?: number; fy?: number }).fx = node.x;
          (node as GraphNode & { fx?: number; fy?: number }).fy = node.y;
        })
        .onEngineStop(() => {
          // the local graph always re-fits; the big one only the first time
          if (!s.fitted || s.compact) {
            s.fitted = true;
            fg.zoomToFit(500, s.compact ? 22 : 70);
          }
        });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (fg.d3Force('charge') as any)?.strength(s.compact ? -55 : -95).distanceMax(420);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (fg.d3Force('link') as any)?.distance((l: GraphLink) => (l.generated ? 34 : 46));
      fgRef.current = fg;
      fitListener = () => fg.zoomToFit(400, s.compact ? 22 : 70);
      window.addEventListener('colony-graph-fit', fitListener);
      ro = new ResizeObserver(() => {
        if (host.clientWidth && host.clientHeight) fg.width(host.clientWidth).height(host.clientHeight);
      });
      ro.observe(host);
      setReady(true);
    });

    return () => {
      disposed = true;
      ro?.disconnect();
      if (fitListener) window.removeEventListener('colony-graph-fit', fitListener);
      mq.removeEventListener('change', refreshTheme);
      window.removeEventListener('colony-theme', refreshTheme);
      fgRef.current?._destructor?.();
      fgRef.current = null;
      host.innerHTML = '';
    };
  }, []);

  // feed data, keeping existing node positions
  useEffect(() => {
    const fg = fgRef.current;
    if (!fg || !ready) return;
    const map = nodeMap.current;
    const next = new Map<string, GraphNode>();
    const base = state.current.compact ? 2.6 : 3.2;
    for (const n of nodes) {
      const prev = map.get(n.id);
      const r = (base + Math.sqrt(n.degree) * (state.current.compact ? 1.1 : 1.45)) * (n.note.isIndex ? 1.12 : 1);
      if (prev) {
        prev.label = n.label;
        prev.note = n.note;
        prev.color = n.color;
        prev.r = r;
        next.set(n.id, prev);
      } else next.set(n.id, { id: n.id, label: n.label, note: n.note, color: n.color, r });
    }
    nodeMap.current = next;
    const adjacency = new Map<string, Set<string>>();
    const graphLinks: GraphLink[] = [];
    for (const l of links) {
      if (!next.has(l.source) || !next.has(l.target)) continue;
      graphLinks.push({ source: l.source, target: l.target, generated: l.generated });
      if (!adjacency.has(l.source)) adjacency.set(l.source, new Set());
      if (!adjacency.has(l.target)) adjacency.set(l.target, new Set());
      adjacency.get(l.source)!.add(l.target);
      adjacency.get(l.target)!.add(l.source);
    }
    state.current.adjacency = adjacency;
    const structureChanged =
      map.size !== next.size || [...next.keys()].some((k) => !map.has(k)) || fg.graphData().links.length !== graphLinks.length;
    if (structureChanged) {
      fg.graphData({ nodes: [...next.values()], links: graphLinks });
      if (map.size === 0) state.current.fitted = false;
      // the local graph lays itself out up front (warmupTicks), so fit right away
      if (state.current.compact) requestAnimationFrame(() => fg.zoomToFit(0, 22));
    }
  }, [nodes, links, ready]);

  // re-center the local graph on the current note
  useEffect(() => {
    if (!compact || !ready) return;
    const fg = fgRef.current;
    const t = setTimeout(() => fg?.zoomToFit(300, 22), 60);
    return () => clearTimeout(t);
  }, [currentId, compact, ready]);

  return <div ref={hostRef} style={{ position: 'absolute', inset: 0 }} />;
}

export function fitGraph() {
  window.dispatchEvent(new Event('colony-graph-fit'));
}
