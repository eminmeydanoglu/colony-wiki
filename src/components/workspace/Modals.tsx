'use client';

import { FileText, Folder, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { fuzzyNotes } from '@/lib/model';
import { cx, fullDate, slugify } from '@/lib/ui';
import { Avatar } from '../common';
import { getJson, useWs } from './context';

function Overlay({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------- commit / diff

type Detail = {
  sha: string;
  message: string;
  author: string;
  date: string;
  files: { path: string; status: string; additions: number; deletions: number; patch: string | null }[];
};

const STATUS: Record<string, string> = { added: 'eklendi', removed: 'silindi', modified: 'değişti', renamed: 'taşındı' };

function Patch({ patch }: { patch: string }) {
  return (
    <div className="diff">
      {patch.split('\n').map((line, i) => (
        <div key={i} className={line.startsWith('@@') ? 'h' : line.startsWith('+') ? 'a' : line.startsWith('-') ? 'd' : undefined}>
          {line || ' '}
        </div>
      ))}
    </div>
  );
}

export function CommitModal({ sha, focusPath, onClose }: { sha: string; focusPath?: string; onClose: () => void }) {
  const { slug, people, model, open } = useWs();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    getJson<Detail>(`/api/w/${slug}/commit/${sha}`)
      .then(setDetail)
      .catch((e) => setError((e as Error).message));
  }, [slug, sha]);
  const files = useMemo(() => {
    if (!detail) return [];
    const list = [...detail.files];
    if (focusPath) list.sort((a, b) => (a.path === focusPath ? -1 : b.path === focusPath ? 1 : 0));
    return list;
  }, [detail, focusPath]);
  return (
    <Overlay onClose={onClose}>
      <div className="modal wide">
        <div className="modal-head">
          {detail && <Avatar name={detail.author} people={people} size="lg" />}
          <div className="title">
            {detail ? detail.message.split('\n')[0] : 'Yükleniyor…'}
            {detail && (
              <div className="faint" style={{ fontWeight: 400, fontSize: 12.5 }}>
                {detail.author} · {fullDate(detail.date)} · <code>{detail.sha.slice(0, 7)}</code>
              </div>
            )}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Kapat">
            <X size={16} />
          </button>
        </div>
        <div className="modal-body scroll">
          {error && <p className="error-text">{error}</p>}
          {detail && detail.message.includes('\n') && (
            <pre className="muted" style={{ whiteSpace: 'pre-wrap', margin: '0 0 14px', fontFamily: 'inherit' }}>
              {detail.message.split('\n').slice(1).join('\n').trim()}
            </pre>
          )}
          {files.map((f) => {
            const id = f.path.replace(/\.md$/i, '');
            const exists = f.path.endsWith('.md') && model.notes.has(id);
            return (
              <div key={f.path} className="diff-file">
                <div className="diff-file-head">
                  {exists ? (
                    <button
                      onClick={() => {
                        onClose();
                        open(id);
                      }}
                    >
                      {f.path}
                    </button>
                  ) : (
                    <span style={{ fontWeight: 550 }}>{f.path}</span>
                  )}
                  <span className="faint">{STATUS[f.status] ?? f.status}</span>
                  <span style={{ flex: 1 }} />
                  <span className="add">+{f.additions}</span>
                  <span className="del">−{f.deletions}</span>
                </div>
                {f.patch ? <Patch patch={f.patch} /> : <div className="empty">İkili dosya ya da çok büyük fark.</div>}
              </div>
            );
          })}
        </div>
      </div>
    </Overlay>
  );
}

// ---------------------------------------------------------------- quick switcher

export function QuickSwitcher({ onClose }: { onClose: () => void }) {
  const { model, open } = useWs();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const list = useMemo(() => fuzzyNotes(model, q, 40), [model, q]);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => setSel(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
  }, [sel]);
  const choose = (i: number) => {
    const n = list[i];
    if (!n) return;
    onClose();
    open(n.id);
  };
  return (
    <Overlay onClose={onClose}>
      <div className="modal">
        <input
          className="switcher-input"
          autoFocus
          placeholder="Sayfaya git…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') (e.preventDefault(), setSel((s) => Math.min(s + 1, list.length - 1)));
            else if (e.key === 'ArrowUp') (e.preventDefault(), setSel((s) => Math.max(s - 1, 0)));
            else if (e.key === 'Enter') (e.preventDefault(), choose(sel));
          }}
        />
        <div className="switcher-list scroll" ref={listRef} style={{ maxHeight: '50vh' }}>
          {list.length === 0 && <div className="empty">Eşleşen sayfa yok.</div>}
          {list.map((n, i) => (
            <button key={n.id} className={cx('search-hit', i === sel && 'active')} onMouseEnter={() => setSel(i)} onClick={() => choose(i)}>
              <div className="t" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {n.isIndex ? <Folder size={14} className="faint" /> : <FileText size={14} className="faint" />}
                {n.title}
                <span className="p" style={{ marginLeft: 'auto' }}>
                  {n.id === '_index' ? '/' : n.id.replace(/\/_index$/, '/')}
                </span>
              </div>
              {n.desc && <div className="s" style={{ marginLeft: 22 }}>{n.desc}</div>}
            </button>
          ))}
        </div>
        <div className="switcher-foot">
          <span>
            <span className="kbd">↑↓</span> seç
          </span>
          <span>
            <span className="kbd">↵</span> aç
          </span>
          <span>
            <span className="kbd">esc</span> kapat
          </span>
        </div>
      </div>
    </Overlay>
  );
}

// ---------------------------------------------------------------- new page

function yamlDesc(s: string): string {
  const t = s.trim().replace(/\s+/g, ' ');
  const d = /[.!?]$/.test(t) ? t : `${t}.`;
  return /: |^[\s'"&*!|>%@`#{}\[\],?-]|#/.test(d) ? `'${d.replace(/'/g, "''")}'` : d;
}

export function NewPageModal({ defaultFolder, onClose, onCreated }: { defaultFolder: string; onClose: () => void; onCreated: (id: string) => void }) {
  const { model, slug, refresh } = useWs();
  const folders = useMemo(() => ['', ...model.ordered.filter((n) => n.isIndex && n.id !== '_index').map((n) => n.folder)], [model]);
  const [folder, setFolder] = useState(folders.includes(defaultFolder) ? defaultFolder : '');
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const file = slugify(name);
  const id = folder ? `${folder}/${file}` : file;
  const exists = !!file && model.notes.has(id);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || exists) return;
    setBusy(true);
    setError('');
    try {
      const content = `---\ndesc: ${yamlDesc(desc)}\n${name.trim() && name.trim() !== file ? `title: ${JSON.stringify(name.trim())}\n` : ''}---\n\n`;
      await getJson(`/api/w/${slug}/file`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: `${id}.md`, content, message: `web: ${id} sayfası açıldı` }),
      });
      await refresh();
      onCreated(id);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <Overlay onClose={() => !busy && onClose()}>
      <form className="modal" onSubmit={submit}>
        <div className="modal-head">
          <div className="title">Yeni sayfa</div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Kapat">
            <X size={16} />
          </button>
        </div>
        <div className="modal-body">
          <div className="form-row">
            <label htmlFor="np-folder">Klasör</label>
            <select id="np-folder" className="input" value={folder} onChange={(e) => setFolder(e.target.value)}>
              {folders.map((f) => (
                <option key={f} value={f}>
                  {f ? `${f}/` : '(kök)'}
                </option>
              ))}
            </select>
          </div>
          <div className="form-row">
            <label htmlFor="np-name">Başlık</label>
            <input id="np-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Veri seti" autoFocus required />
            <span className={cx('hint', exists && 'error-text')}>{exists ? 'Bu adda bir sayfa zaten var.' : `Dosya: ${id || '…'}.md`}</span>
          </div>
          <div className="form-row">
            <label htmlFor="np-desc">Tek cümle açıklama</label>
            <input id="np-desc" className="input" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Yarışmanın veri seti: boyut, biçim ve bölünmeler." required />
          </div>
          {error && <p className="error-text">{error}</p>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={onClose} disabled={busy}>
              Vazgeç
            </button>
            <button className="btn primary" disabled={busy || !file || exists || !desc.trim()}>
              {busy ? 'Açılıyor…' : 'Sayfayı aç'}
            </button>
          </div>
        </div>
      </form>
    </Overlay>
  );
}
