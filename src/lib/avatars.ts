'use client';

// Profile photo versions (person -> version), fetched once and shared by every <Avatar>.

import { useEffect, useSyncExternalStore } from 'react';

let versions: Record<string, string> | null = null;
let loading = false;
let lastLoad = 0;
const subs = new Set<() => void>();
const EMPTY: Record<string, string> = {};

function emit() {
  subs.forEach((f) => f());
}

/** Fetch versions; `maxAge` ms skips the request when the last one is recent enough. */
export function loadAvatars(maxAge = Infinity): void {
  if (loading || (versions && Date.now() - lastLoad < maxAge)) return;
  loading = true;
  fetch('/api/profiles', { cache: 'no-store' })
    .then((r) => (r.ok ? (r.json() as Promise<{ versions: Record<string, string> }>) : null))
    .then((d) => {
      lastLoad = Date.now();
      if (!d) return;
      const next = d.versions ?? {};
      const same = versions && Object.keys(next).length === Object.keys(versions).length && Object.entries(next).every(([k, v]) => versions![k] === v);
      if (!same) {
        versions = next;
        emit();
      }
    })
    .catch(() => {})
    .finally(() => {
      loading = false;
    });
}

export function setAvatarVersion(person: string, version: string | null): void {
  const next = { ...(versions ?? {}) };
  if (version) next[person] = version;
  else delete next[person];
  versions = next;
  emit();
}

export function avatarUrl(person: string, version: string): string {
  return `/api/avatar/${encodeURIComponent(person)}?v=${version}`;
}

export function useAvatarVersions(): Record<string, string> {
  const v = useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => versions ?? EMPTY,
    () => EMPTY,
  );
  useEffect(() => loadAvatars(), []);
  return v;
}

/** Square-crop and shrink an image file to a small JPEG in the browser. */
export async function avatarJpeg(file: File, size = 320): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  let src: CanvasImageSource & { width: number; height: number };
  if (bitmap) src = bitmap;
  else {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      src = img;
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
  const side = Math.min(src.width, src.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.min(size, side);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, (src.width - side) / 2, (src.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  bitmap?.close();
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.88));
  if (!blob) throw new Error('Resim işlenemedi');
  return blob;
}
