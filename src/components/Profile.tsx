'use client';

import { Camera, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { avatarJpeg, setAvatarVersion, useAvatarVersions } from '@/lib/avatars';
import { personLabel } from '@/lib/ui';
import { Avatar } from './common';

export function ProfileModal({ person, people, onClose }: { person: string; people: string[]; onClose: () => void }) {
  const versions = useAvatarVersions();
  const has = !!versions[person];
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, busy]);

  const upload = async (file: File) => {
    setBusy(true);
    setError('');
    try {
      const blob = await avatarJpeg(file);
      const res = await fetch('/api/avatar', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob });
      const data = (await res.json().catch(() => ({}))) as { version?: string; error?: string };
      if (!res.ok || !data.version) throw new Error(data.error ?? `Hata ${res.status}`);
      setAvatarVersion(person, data.version);
    } catch (e) {
      setError(`Yüklenemedi: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/avatar', { method: 'DELETE' });
      if (!res.ok) throw new Error(`Hata ${res.status}`);
      setAvatarVersion(person, null);
    } catch (e) {
      setError(`Kaldırılamadı: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="modal" style={{ maxWidth: 380 }}>
        <div className="modal-head">
          <div className="title">Profil</div>
          <button className="icon-btn" onClick={onClose} aria-label="Kapat" disabled={busy}>
            <X size={16} />
          </button>
        </div>
        <div className="modal-body profile-body">
          <button
            className="profile-photo"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            title="Fotoğraf seç"
            aria-label="Fotoğraf seç"
          >
            <Avatar name={person} people={people} px={112} />
            <span className="profile-photo-edit">
              <Camera size={18} />
            </span>
          </button>
          <div className="profile-name">{personLabel(person, people)}</div>
          <p className="hint" style={{ textAlign: 'center', margin: 0 }}>
            Fotoğrafın wiki&apos;de, geçmişte ve graph&apos;ta adının yanında görünür. Kare olarak kırpılır.
          </p>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/heic"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void upload(f);
            }}
          />
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
            <button className="btn primary" onClick={() => fileRef.current?.click()} disabled={busy}>
              <Camera size={15} />
              {busy ? 'Yükleniyor…' : has ? 'Değiştir' : 'Fotoğraf yükle'}
            </button>
            {has && (
              <button className="btn" onClick={() => void remove()} disabled={busy}>
                <Trash2 size={15} />
                Kaldır
              </button>
            )}
          </div>
          {error && <p className="error-text" style={{ textAlign: 'center', margin: 0 }}>{error}</p>}
        </div>
      </div>
    </div>
  );
}

/** The person chip in page headers; opens the profile dialog. */
export function ProfileChip({ person, people }: { person: string; people: string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="chip profile-chip" onClick={() => setOpen(true)} title="Profil fotoğrafı">
        <Avatar name={person} people={people} />
        {personLabel(person, people)}
      </button>
      {open && <ProfileModal person={person} people={people} onClose={() => setOpen(false)} />}
    </>
  );
}
