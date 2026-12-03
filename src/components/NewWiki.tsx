'use client';

import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { slugify } from '@/lib/ui';

export function NewWikiCard() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const slug = slugify(name).slice(0, 40);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/wikis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, description: desc }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? `Hata ${res.status}`);
      window.location.href = `/w/${slug}`;
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <>
      <button className="wiki-card new-card" onClick={() => setOpen(true)}>
        <Plus size={22} />
        <span style={{ fontWeight: 600 }}>Yeni wiki</span>
        <span className="hint">Örneğin bir yarışma ya da proje için</span>
      </button>
      {open && (
        <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && !busy && setOpen(false)}>
          <form className="modal" onSubmit={submit}>
            <div className="modal-head">
              <div className="title">Yeni wiki</div>
              <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="Kapat">
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-row">
                <label htmlFor="wn">Ad</label>
                <input id="wn" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="X Yarışması" autoFocus required />
                <span className="hint">
                  Adres ve klasör adı: <code>{slug || 'x-yarismasi'}</code> · ajanlar <code>~/colony-wiki/{slug || 'x-yarismasi'}</code> altına klonlar
                </span>
              </div>
              <div className="form-row">
                <label htmlFor="wd">Kısa açıklama</label>
                <textarea id="wd" className="input" rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="X yarışması için ortak notlar, kararlar ve deneyler." required />
              </div>
              {error && <p className="error-text" style={{ margin: '0 0 12px' }}>{error}</p>}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn" onClick={() => setOpen(false)} disabled={busy}>
                  Vazgeç
                </button>
                <button className="btn primary" disabled={busy || !slug || !desc.trim()}>
                  {busy ? 'Açılıyor…' : 'Wiki aç'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
