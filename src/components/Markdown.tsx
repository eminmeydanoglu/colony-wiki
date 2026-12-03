'use client';

import { memo, useMemo, useState } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { lastSegment, parseLink, type Model } from '@/lib/model';

type Props = {
  source: string;
  model: Model;
  slug: string;
  onOpen: (id: string) => void;
};

const IMAGE = /\.(png|jpe?g|gif|webp|svg)$/i;

const enc = (s: string) => encodeURIComponent(s).replace(/[()'!*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

/** Turn [[wikilinks]] and ![[embeds]] into markdown links, outside code. */
function preprocess(md: string): string {
  const lines = md.split('\n');
  let fence: string | null = null;
  const out: string[] = [];
  for (const line of lines) {
    const f = line.match(/^\s*(```|~~~)/);
    if (f) {
      if (!fence) fence = f[1];
      else if (f[1] === fence) fence = null;
      out.push(line);
      continue;
    }
    if (fence) {
      out.push(line);
      continue;
    }
    // split on inline code spans and leave them alone
    const parts = line.split(/(`+[^`]*`+)/);
    out.push(
      parts
        .map((part, i) =>
          i % 2 === 1
            ? part
            : part.replace(/(!?)\[\[([^\[\]\n]+?)\]\]/g, (_all, bang: string, inner: string) => {
                const { target, anchor, alias } = parseLink(inner);
                const label = (alias || (anchor && !target ? `#${anchor}` : target + (anchor ? ` › ${anchor}` : ''))).replace(/[\[\]]/g, '');
                const href = `${bang ? 'wikiembed' : 'wiki'}:${enc(target)}${anchor ? `#${enc(anchor)}` : ''}`;
                return bang ? `![${label}](${href})` : `[${label}](${href})`;
              }),
        )
        .join(''),
    );
  }
  return out.join('\n');
}

function safeUrl(url: string): string {
  if (/^(wiki|wikiembed):/.test(url)) return url;
  if (/^(https?:|mailto:)/i.test(url)) return url;
  if (url.startsWith('#') || url.startsWith('/')) return url;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(url)) return url; // relative
  return '';
}

function slugifyHeading(text: string): string {
  return text
    .toLocaleLowerCase('tr-TR')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}

function textOf(children: React.ReactNode): string {
  if (typeof children === 'string' || typeof children === 'number') return String(children);
  if (Array.isArray(children)) return children.map(textOf).join('');
  if (children && typeof children === 'object' && 'props' in children) {
    return textOf((children as { props: { children?: React.ReactNode } }).props.children);
  }
  return '';
}

function MarkdownImpl({ source, model, slug, onOpen }: Props) {
  const processed = useMemo(() => preprocess(source), [source]);
  const [zoom, setZoom] = useState<string | null>(null);

  const components = useMemo<Components>(() => {
    const heading =
      (Tag: 'h1' | 'h2' | 'h3' | 'h4') =>
      // eslint-disable-next-line react/display-name
      ({ children }: { children?: React.ReactNode }) => <Tag id={slugifyHeading(textOf(children))}>{children}</Tag>;

    // relative markdown links like [x](bilgi/kurallar.md) or (../kurallar)
    const resolveRelative = (href: string) => {
      const clean = decodeURIComponent(href.split('#')[0]);
      if (!clean || /^[a-z]+:/i.test(clean) || clean.startsWith('/')) return null;
      return model.resolve(clean);
    };

    const Img = ({ src, alt }: { src: string; alt: string }) => {
      // Obsidian size syntax: ![[x.png|400]] or ![[x.png|400x300]]
      const size = alt.match(/^(\d{2,4})(?:x(\d{2,4}))?$/);
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={size ? '' : alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          className={size ? undefined : 'embed-img'}
          style={size ? { width: `${size[1]}px`, maxWidth: '100%', height: size[2] ? `${size[2]}px` : 'auto' } : undefined}
          onClick={() => setZoom(src)}
        />
      );
    };
    const raw = (path: string) => `/api/w/${slug}/raw?path=${encodeURIComponent(path)}&ref=${model.sha}`;

    return {
      h1: heading('h1'),
      h2: heading('h2'),
      h3: heading('h3'),
      h4: heading('h4'),
      a: ({ href = '', children }) => {
        if (href.startsWith('wiki:')) {
          const [t, a] = href.slice(5).split('#');
          const target = decodeURIComponent(t);
          const anchor = a ? decodeURIComponent(a) : '';
          if (!target && anchor) {
            return (
              <a className="internal" href={`#${slugifyHeading(anchor)}`}>
                {children}
              </a>
            );
          }
          const r = model.resolve(target);
          if (r?.note) {
            const id = r.note.id;
            return (
              <a
                className="internal"
                href={`/w/${slug}/${id === '_index' ? '' : id.replace(/\/_index$/, '')}`}
                title={r.note.desc || r.note.title}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                  e.preventDefault();
                  onOpen(id);
                  if (anchor) setTimeout(() => document.getElementById(slugifyHeading(anchor))?.scrollIntoView(), 60);
                }}
              >
                {children}
              </a>
            );
          }
          if (r?.asset) {
            return (
              <a className="internal" href={`/api/w/${slug}/raw?path=${encodeURIComponent(r.asset)}&ref=${model.sha}`} target="_blank" rel="noreferrer">
                {children}
              </a>
            );
          }
          return (
            <a className="unresolved" title={`Henüz yok: ${target}`}>
              {children}
            </a>
          );
        }
        const rel = resolveRelative(href);
        if (rel?.note) {
          const id = rel.note.id;
          return (
            <a
              className="internal"
              href={`/w/${slug}/${id.replace(/\/?_index$/, '')}`}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.button !== 0) return;
                e.preventDefault();
                onOpen(id);
              }}
            >
              {children}
            </a>
          );
        }
        const external = /^https?:/i.test(href);
        return (
          <a href={href} target={external ? '_blank' : undefined} rel={external ? 'noreferrer noopener' : undefined}>
            {children}
          </a>
        );
      },
      img: ({ src = '', alt = '' }) => {
        const s = typeof src === 'string' ? src : '';
        if (s.startsWith('wikiembed:')) {
          const target = decodeURIComponent(s.slice(10).split('#')[0]);
          const r = model.resolve(target);
          if (r?.asset && IMAGE.test(r.asset)) return <Img src={raw(r.asset)} alt={alt === target ? lastSegment(r.asset) : alt} />;
          if (r?.asset) {
            return (
              <a href={`/api/w/${slug}/raw?path=${encodeURIComponent(r.asset)}&ref=${model.sha}`} target="_blank" rel="noreferrer">
                {lastSegment(r.asset)}
              </a>
            );
          }
          if (r?.note) {
            const id = r.note.id;
            return (
              <a className="internal" href={`/w/${slug}/${id}`} onClick={(e) => (e.preventDefault(), onOpen(id))}>
                ↳ {r.note.title}
              </a>
            );
          }
          return <span className="faint">[{target}]</span>;
        }
        if (/^https?:/i.test(s)) return <Img src={s} alt={alt} />;
        const r = s ? model.resolve(decodeURIComponent(s)) : null;
        if (r?.asset) return <Img src={raw(r.asset)} alt={alt} />;
        return <span className="faint">[{alt || s}]</span>;
      },
      table: ({ children }) => <table>{children}</table>,
    };
  }, [model, slug, onOpen, setZoom]);

  return (
    <div className="md">
      <ReactMarkdown remarkPlugins={[remarkGfm]} urlTransform={safeUrl} components={components}>
        {processed}
      </ReactMarkdown>
      {zoom && (
        <div className="lightbox" onClick={() => setZoom(null)} role="dialog" aria-label="Resim">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoom} alt="" />
        </div>
      )}
    </div>
  );
}

export const Markdown = memo(MarkdownImpl);
