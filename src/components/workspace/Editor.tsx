'use client';

import { ImagePlus } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { prepareImage } from '@/lib/images';
import { splitFrontmatter, type Note } from '@/lib/model';
import { cx } from '@/lib/ui';
import { Markdown } from '../Markdown';
import { getJson, useWs } from './context';

export function Editor({ note, onDone }: { note: Note; onDone: (saved: boolean) => void }) {
  const { slug, model, open, toast, refresh } = useWs();
  const [base, setBase] = useState<{ sha: string; content: string } | null>(null);
  const [text, setText] = useState('');
  const [message, setMessage] = useState('');
  const [mode, setMode] = useState<'write' | 'preview'>('write');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const dirty = base !== null && text !== base.content;

  // Upload images and put ![[ekler/...]] where the cursor was.
  const addImages = useCallback(
    async (files: File[]) => {
      const images = files.filter((f) => f.type.startsWith('image/'));
      if (!images.length) return;
      const el = areaRef.current;
      let at = el ? el.selectionStart : text.length;
      setError('');
      setMode('write');
      for (const file of images) {
        setUploading((n) => n + 1);
        try {
          const blob = await prepareImage(file);
          const res = await getJson<{ path: string }>(`/api/w/${slug}/upload?name=${encodeURIComponent(file.name || 'resim')}`, {
            method: 'POST',
            headers: { 'Content-Type': blob.type || file.type },
            body: blob,
          });
          const snippet = `![[${res.path}]]`;
          setText((cur) => {
            const pos = Math.min(at, cur.length);
            const before = cur.slice(0, pos);
            const after = cur.slice(pos);
            const pre = before && !before.endsWith('\n') ? '\n\n' : before.endsWith('\n\n') || !before ? '' : '\n';
            const post = after.startsWith('\n') ? '\n' : '\n\n';
            const insert = `${pre}${snippet}${post}`;
            at = pos + insert.length;
            requestAnimationFrame(() => {
              areaRef.current?.focus();
              areaRef.current?.setSelectionRange(at, at);
            });
            return before + insert + after;
          });
          void refresh();
        } catch (e) {
          setError(`Resim yüklenemedi: ${(e as Error).message}`);
        } finally {
          setUploading((n) => n - 1);
        }
      }
    },
    [slug, text.length, refresh],
  );

  useEffect(() => {
    let cancelled = false;
    getJson<{ sha: string; content: string }>(`/api/w/${slug}/file?path=${encodeURIComponent(note.path)}`)
      .then((d) => {
        if (cancelled) return;
        setBase(d);
        setText(d.content);
        setTimeout(() => areaRef.current?.focus(), 30);
      })
      .catch((e) => !cancelled && setError((e as Error).message));
    return () => {
      cancelled = true;
    };
  }, [slug, note.path]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const save = useCallback(async () => {
    if (!base || !dirty || busy) return;
    setBusy(true);
    setError('');
    try {
      await getJson(`/api/w/${slug}/file`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: note.path, content: text, sha: base.sha, message: message.trim() || undefined }),
      });
      toast('Kaydedildi');
      await refresh();
      onDone(true);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }, [base, dirty, busy, slug, note.path, text, message, toast, refresh, onDone]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void save();
      }
      if (e.key === 'Escape' && !dirty) onDone(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [save, dirty, onDone]);

  const cancel = () => {
    if (dirty && !window.confirm('Kaydedilmemiş değişiklikler silinsin mi?')) return;
    onDone(false);
  };

  return (
    <div className="editor">
      <div className="editor-bar">
        <span className="seg">
          <button className={cx(mode === 'write' && 'on')} onClick={() => setMode('write')}>
            Yaz
          </button>
          <button className={cx(mode === 'preview' && 'on')} onClick={() => setMode('preview')}>
            Önizle
          </button>
        </span>
        <input
          className="input"
          style={{ height: 30, maxWidth: 360, flex: 1 }}
          placeholder="Ne değişti? (isteğe bağlı)"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
        <button className="btn" onClick={() => fileRef.current?.click()} disabled={!base} title="Fotoğraf ekle (yapıştırabilir ya da sürükleyebilirsin)">
          <ImagePlus size={15} />
          <span className="desktop-only">{uploading ? 'Yükleniyor…' : 'Fotoğraf'}</span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp"
          multiple
          hidden
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = '';
            void addImages(files);
          }}
        />
        <span style={{ flex: 1 }} />
        {error && <span className="error-text" style={{ maxWidth: 380 }}>{error}</span>}
        <span className="faint desktop-only">{uploading ? 'Resim yükleniyor…' : dirty ? 'Kaydedilmedi' : 'Değişiklik yok'}</span>
        <button className="btn" onClick={cancel} disabled={busy}>
          Vazgeç
        </button>
        <button className="btn primary" onClick={() => void save()} disabled={!dirty || busy || uploading > 0}>
          {busy ? 'Kaydediliyor…' : 'Kaydet'}
          <span className="kbd desktop-only" style={{ color: 'inherit', borderColor: 'rgba(255,255,255,.35)', background: 'transparent' }}>
            ⌘S
          </span>
        </button>
      </div>
      {!base && !error && <div className="loading"><div className="spinner" /></div>}
      {base && mode === 'write' && (
        <textarea
          ref={areaRef}
          className={cx('editor-area scroll', dragOver && 'drag-over')}
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          onPaste={(e) => {
            const files = [...e.clipboardData.files].filter((f) => f.type.startsWith('image/'));
            if (files.length) {
              e.preventDefault();
              void addImages(files);
            }
          }}
          onDragOver={(e) => {
            if ([...e.dataTransfer.items].some((i) => i.kind === 'file')) {
              e.preventDefault();
              setDragOver(true);
            }
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'));
            setDragOver(false);
            if (!files.length) return;
            e.preventDefault();
            // put the image where it was dropped
            const el = e.currentTarget;
            const doc = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offset: number } | null };
            el.focus();
            const pos = doc.caretPositionFromPoint?.(e.clientX, e.clientY)?.offset;
            if (typeof pos === 'number') el.setSelectionRange(pos, pos);
            void addImages(files);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Tab') {
              e.preventDefault();
              const el = e.currentTarget;
              const s = el.selectionStart;
              const v = el.value;
              setText(v.slice(0, s) + '  ' + v.slice(el.selectionEnd));
              requestAnimationFrame(() => el.setSelectionRange(s + 2, s + 2));
            }
          }}
        />
      )}
      {base && mode === 'preview' && (
        <div className="scroll" style={{ flex: 1 }}>
          <div className="note">
            <Markdown source={splitFrontmatter(text).body.replace(/^\s*#\s+.+\n?/, '')} model={model} slug={slug} onOpen={open} />
          </div>
        </div>
      )}
    </div>
  );
}
