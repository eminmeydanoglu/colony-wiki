'use client';

import { createContext, useContext } from 'react';
import type { FileAuthors, Model } from '@/lib/model';

export type WorkspaceCtx = {
  slug: string;
  person: string;
  people: string[];
  model: Model;
  authors: Record<string, FileAuthors> | null;
  open: (id: string) => void;
  openCommit: (sha: string, focusPath?: string) => void;
  toast: (text: string) => void;
  refresh: () => Promise<string | null>;
};

export const Ctx = createContext<WorkspaceCtx | null>(null);

export function useWs(): WorkspaceCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('workspace context missing');
  return v;
}

export async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: 'no-store', ...init });
  if (res.status === 401) {
    window.location.href = `/giris?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
    throw new Error('Oturum kapandı');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Hata ${res.status}`);
  return data as T;
}
