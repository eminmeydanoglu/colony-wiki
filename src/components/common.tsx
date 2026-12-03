'use client';

import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { avatarUrl, useAvatarVersions } from '@/lib/avatars';
import { personColor, personKey, personLabel } from '@/lib/ui';

/** A person's photo, or their initial on their colour when they have none. */
export function Avatar({ name, people, size, px }: { name: string; people: string[]; size?: 'lg'; px?: number }) {
  const versions = useAvatarVersions();
  const key = personKey(name, people);
  const version = key ? versions[key] : undefined;
  const [broken, setBroken] = useState<string | null>(null);
  const label = personLabel(name, people);
  const style: React.CSSProperties = { background: personColor(name, people) };
  if (px) Object.assign(style, { width: px, height: px, fontSize: Math.max(9, Math.round(px * 0.5)) });
  return (
    <span className={`avatar${size === 'lg' ? ' lg' : ''}`} style={style} title={label}>
      {key && version && broken !== version ? (
        <img src={avatarUrl(key, version)} alt="" draggable={false} onError={() => setBroken(version)} />
      ) : (
        label.charAt(0)
      )}
    </span>
  );
}

export function ThemeToggle({ className = 'icon-btn' }: { className?: string }) {
  const [dark, setDark] = useState<boolean | null>(null);
  useEffect(() => {
    const t = document.documentElement.dataset.theme;
    setDark(t ? t === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches);
  }, []);
  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.dataset.theme = next ? 'dark' : 'light';
    try {
      localStorage.setItem('colony-theme', next ? 'dark' : 'light');
    } catch {}
    window.dispatchEvent(new Event('colony-theme'));
  };
  return (
    <button className={className} onClick={toggle} title={dark ? 'Açık tema' : 'Koyu tema'} aria-label="Temayı değiştir">
      {dark ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  );
}

export function CopyButton({ text, label = 'Kopyala', className = 'btn' }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          const ta = document.createElement('textarea');
          ta.value = text;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
        }
        setDone(true);
        setTimeout(() => setDone(false), 1600);
      }}
    >
      {done ? 'Kopyalandı' : label}
    </button>
  );
}

const WIKI_COLORS = ['#8b7cf6', '#2dd4bf', '#f59e0b', '#f43f5e', '#3b82f6', '#84cc16', '#ec4899', '#06b6d4', '#a855f7', '#10b981'];

export function wikiColor(slug: string): string {
  let h = 0;
  for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return WIKI_COLORS[h % WIKI_COLORS.length];
}

export function WikiDot({ slug, className = 'wiki-dot' }: { slug: string; className?: string }) {
  return (
    <span className={className} style={{ background: wikiColor(slug) }}>
      {slug.charAt(0).toUpperCase()}
    </span>
  );
}
