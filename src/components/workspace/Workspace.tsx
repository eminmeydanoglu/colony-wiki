'use client';

import {
  Activity,
  ChevronDown,
  ChevronsDownUp,
  FilePlus2,
  Files,
  Home,
  LogOut,
  Menu,
  Network,
  PanelLeft,
  PanelRight,
  Pencil,
  RefreshCw,
  Search,
  TerminalSquare,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildModel, noteFromRoute, noteRoute, type FileAuthors, type Model, type RawSnapshot } from '@/lib/model';
import { cx, personLabel } from '@/lib/ui';
import { Avatar, ThemeToggle, WikiDot } from '../common';
import { Logo } from '../Logo';
import { ProfileModal } from '../Profile';
import { loadAvatars } from '@/lib/avatars';
import { Ctx, getJson, type WorkspaceCtx } from './context';
import { Editor } from './Editor';
import { Explorer } from './Explorer';
import { GraphView } from './GraphView';
import { CommitModal, NewPageModal, QuickSwitcher } from './Modals';
import { NoteView } from './NoteView';
import { ActivityPanel, RightPanel, SearchPanel } from './Panels';

type Props = { slug: string; person: string; people: string[] };
type Route = { path: string; graph: boolean; edit: boolean; commit: string | null };

function readRoute(slug: string): Route {
  const { pathname, search } = window.location;
  const prefix = `/w/${slug}`;
  const rest = pathname.startsWith(prefix) ? pathname.slice(prefix.length) : '';
  const q = new URLSearchParams(search);
  return {
    path: decodeURIComponent(rest.replace(/^\/+|\/+$/g, '')),
    graph: q.get('view') === 'graph',
    edit: q.get('edit') === '1',
    commit: q.get('commit'),
  };
}

function routeUrl(slug: string, r: Route): string {
  const q = new URLSearchParams();
  if (r.graph) q.set('view', 'graph');
  if (r.edit) q.set('edit', '1');
  if (r.commit) q.set('commit', r.commit);
  const qs = q.toString();
  return `/w/${slug}${r.path ? `/${r.path.split('/').map(encodeURIComponent).join('/')}` : ''}${qs ? `?${qs}` : ''}`;
}

function usePersisted<T>(key: string, initial: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(initial);
  useEffect(() => {
    try {
      const s = localStorage.getItem(key);
      if (s !== null) setV(JSON.parse(s) as T);
    } catch {}
  }, [key]);
  const set = useCallback(
    (next: T) => {
      setV(next);
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {}
    },
    [key],
  );
  return [v, set];
}

export function Workspace({ slug, person, people }: Props) {
  const [route, setRoute] = useState<Route>({ path: '', graph: false, edit: false, commit: null });
  const [model, setModel] = useState<Model | null>(null);
  const [authors, setAuthors] = useState<Record<string, FileAuthors> | null>(null);
  const [error, setError] = useState('');
  const [empty, setEmpty] = useState(false);
  const [mode, setMode] = useState<'files' | 'search' | 'activity'>('files');
  const [sidebarPref, setSidebarPref] = usePersisted('colony-sidebar', true);
  const [rightPref, setRightPref] = usePersisted('colony-rightbar', true);
  const [isNarrow, setIsNarrow] = useState(false);
  const [mobileSidebar, setMobileSidebar] = useState(false);
  const [narrowRight, setNarrowRight] = useState(false);
  const [commitModal, setCommitModal] = useState<{ sha: string; focusPath?: string } | null>(null);
  const [rightTab, setRightTab] = useState<'links' | 'history'>('links');
  const [switcher, setSwitcher] = useState(false);
  const [profile, setProfile] = useState(false);
  const [newPage, setNewPage] = useState(false);
  const [wikiMenu, setWikiMenu] = useState(false);
  const [wikis, setWikis] = useState<{ slug: string; description: string }[]>([]);
  const [collapse, setCollapse] = useState(0);
  const [toasts, setToasts] = useState<{ id: number; text: string }[]>([]);
  const [isMobile, setIsMobile] = useState(false);
  const sidebarOpen = isMobile ? mobileSidebar : sidebarPref;
  const setSidebarOpen = useCallback((v: boolean) => (isMobile ? setMobileSidebar(v) : setSidebarPref(v)), [isMobile, setSidebarPref]);
  const rightOpen = isNarrow ? narrowRight : rightPref;
  const setRightOpen = useCallback((v: boolean) => (isNarrow ? setNarrowRight(v) : setRightPref(v)), [isNarrow, setRightPref]);
  const shaRef = useRef<string | null>(null);
  const savingRef = useRef(false);

  const toast = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  // ------------------------------------------------------------ routing

  useEffect(() => {
    setRoute(readRoute(slug));
    const onPop = () => setRoute(readRoute(slug));
    window.addEventListener('popstate', onPop);
    const mq = window.matchMedia('(max-width: 760px)');
    const mqNarrow = window.matchMedia('(max-width: 1100px)');
    const onMq = () => {
      setIsMobile(mq.matches);
      setIsNarrow(mqNarrow.matches);
    };
    onMq();
    mq.addEventListener('change', onMq);
    mqNarrow.addEventListener('change', onMq);
    return () => {
      window.removeEventListener('popstate', onPop);
      mq.removeEventListener('change', onMq);
      mqNarrow.removeEventListener('change', onMq);
    };
  }, [slug]);

  const navigate = useCallback(
    (next: Partial<Route>, replace = false) => {
      setRoute((cur) => {
        const r = { ...cur, ...next };
        const url = routeUrl(slug, r);
        if (replace) window.history.replaceState(null, '', url);
        else window.history.pushState(null, '', url);
        return r;
      });
    },
    [slug],
  );

  const open = useCallback(
    (id: string) => {
      navigate({ path: noteRoute(id), graph: false, edit: false });
      setMobileSidebar(false);
      setNarrowRight(false);
      document.querySelector('.note-wrap')?.scrollTo({ top: 0 });
    },
    [navigate],
  );

  const openCommit = useCallback((sha: string, focusPath?: string) => {
    setCommitModal({ sha, focusPath });
  }, []);

  useEffect(() => {
    if (route.commit) {
      setCommitModal({ sha: route.commit });
      navigate({ commit: null }, true);
    }
  }, [route.commit, navigate]);

  // ------------------------------------------------------------ data

  const loadSha = useCallback(
    async (sha: string, announce: boolean) => {
      const snap = await getJson<RawSnapshot>(`/api/w/${slug}/snapshot?sha=${sha}`);
      const m = buildModel(snap, slug);
      shaRef.current = sha;
      setModel(m);
      getJson<Record<string, FileAuthors>>(`/api/w/${slug}/authors?sha=${sha}`)
        .then((a) => shaRef.current === sha && setAuthors(a))
        .catch(() => {});
      if (announce) {
        getJson<{ commits: { author: string; message: string }[] }>(`/api/w/${slug}/history?n=1`)
          .then(({ commits }) => {
            const c = commits[0];
            if (c && !savingRef.current) toast(`${personLabel(c.author, people)}: ${c.message.split('\n')[0]}`);
          })
          .catch(() => {});
      }
    },
    [slug, toast, people],
  );

  const refresh = useCallback(async (): Promise<string | null> => {
    savingRef.current = true;
    try {
      const { sha } = await getJson<{ sha: string | null }>(`/api/w/${slug}/head`);
      if (sha && sha !== shaRef.current) await loadSha(sha, false);
      return sha;
    } finally {
      setTimeout(() => (savingRef.current = false), 500);
    }
  }, [slug, loadSha]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { sha } = await getJson<{ sha: string | null }>(`/api/w/${slug}/head`);
        if (cancelled) return;
        if (!sha) {
          setEmpty(true);
          return;
        }
        await loadSha(sha, false);
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      }
    })();
    getJson<{ wikis: { slug: string; description: string }[] }>('/api/wikis')
      .then((d) => !cancelled && setWikis(d.wikis))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [slug, loadSha]);

  // live updates: poll the head while the tab is visible
  useEffect(() => {
    const tick = async () => {
      if (document.visibilityState !== 'visible' || !shaRef.current) return;
      loadAvatars(60000);
      try {
        const { sha } = await getJson<{ sha: string | null }>(`/api/w/${slug}/head`);
        if (sha && sha !== shaRef.current) await loadSha(sha, true);
      } catch {}
    };
    const t = setInterval(tick, 25000);
    const onVis = () => document.visibilityState === 'visible' && void tick();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [slug, loadSha]);

  // ------------------------------------------------------------ keys

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();
      if (mod && k === 'k') {
        e.preventDefault();
        setSwitcher(true);
      } else if (mod && e.shiftKey && k === 'f') {
        e.preventDefault();
        setSidebarOpen(true);
        setMode('search');
      } else if (mod && k === 'g') {
        e.preventDefault();
        navigate({ graph: !route.graph, edit: false });
      } else if (mod && k === 'e' && !route.graph) {
        e.preventDefault();
        navigate({ edit: !route.edit });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate, route.graph, route.edit, setSidebarOpen]);

  // ------------------------------------------------------------ derived

  const note = useMemo(() => (model ? noteFromRoute(model, route.path) : null), [model, route.path]);

  useEffect(() => {
    if (!note) return;
    document.title = `${note.title} · ${slug} · Colony Wiki`;
  }, [note, slug]);

  const ctx: WorkspaceCtx | null = useMemo(
    () => (model ? { slug, person, people, model, authors, open, openCommit, toast, refresh } : null),
    [slug, person, people, model, authors, open, openCommit, toast, refresh],
  );

  const crumbs = useMemo(() => {
    if (!note || note.id === '_index') return [];
    const parts = (note.isIndex ? note.folder : note.id).split('/');
    return parts.map((p, i) => ({ label: p, id: i === parts.length - 1 && !note.isIndex ? note.id : `${parts.slice(0, i + 1).join('/')}/_index` }));
  }, [note]);

  // ------------------------------------------------------------ render

  const sidebarBody = !ctx ? null : mode === 'files' ? (
    <>
      <div className="sidebar-tools">
        <span className="sidebar-title">Dosyalar</span>
        <button className="icon-btn" onClick={() => setNewPage(true)} title="Yeni sayfa">
          <FilePlus2 size={16} />
        </button>
        <button className="icon-btn" onClick={() => setCollapse((n) => n + 1)} title="Hepsini daralt">
          <ChevronsDownUp size={16} />
        </button>
        <button
          className="icon-btn"
          onClick={async () => {
            const before = shaRef.current;
            const sha = await refresh().catch(() => null);
            toast(sha && sha !== before ? 'Güncellendi' : 'Zaten güncel');
          }}
          title="Yenile"
        >
          <RefreshCw size={15} />
        </button>
      </div>
      <Explorer currentId={note?.id ?? null} collapseSignal={collapse} />
    </>
  ) : mode === 'search' ? (
    <>
      <div className="sidebar-tools">
        <span className="sidebar-title">Ara</span>
      </div>
      <SearchPanel autoFocus />
    </>
  ) : (
    <>
      <div className="sidebar-tools">
        <span className="sidebar-title">Son değişiklikler</span>
      </div>
      <ActivityPanel />
    </>
  );

  const ribbonBtn = (m: typeof mode, icon: React.ReactNode, label: string) => (
    <button
      className={cx('icon-btn', sidebarOpen && mode === m && 'active')}
      onClick={() => {
        if (sidebarOpen && mode === m) setSidebarOpen(false);
        else {
          setMode(m);
          setSidebarOpen(true);
        }
      }}
      title={label}
      aria-label={label}
    >
      {icon}
    </button>
  );

  return (
    <div className={cx('app', !sidebarOpen && 'no-sidebar', (!rightOpen || route.graph) && 'no-rightbar')}>
      <aside className="ribbon">
        <a href="/" className="logo-link" title="Tüm wikiler" style={{ marginBottom: 8 }}>
          <Logo size={28} />
        </a>
        {ribbonBtn('files', <Files size={18} />, 'Dosyalar')}
        {ribbonBtn('search', <Search size={18} />, 'Ara (Ctrl+Shift+F)')}
        <button className={cx('icon-btn', route.graph && 'active')} onClick={() => navigate({ graph: !route.graph, edit: false })} title="Graph (Ctrl+G)" aria-label="Graph">
          <Network size={18} />
        </button>
        {ribbonBtn('activity', <Activity size={18} />, 'Son değişiklikler')}
        <div className="spacer" />
        <a className="icon-btn" href="/kurulum" title="Ajan kurulumu" aria-label="Ajan kurulumu">
          <TerminalSquare size={18} />
        </a>
        <ThemeToggle />
        <a className="icon-btn" href="/api/cikis" title={`Çıkış (${personLabel(person, people)})`} aria-label="Çıkış">
          <LogOut size={17} />
        </a>
        <button className="ribbon-avatar" onClick={() => setProfile(true)} title={`${personLabel(person, people)} · profil fotoğrafı`} aria-label="Profil">
          <Avatar name={person} people={people} size="lg" />
        </button>
      </aside>

      <aside className="sidebar">
        <div className="sidebar-head">
          <div className="wiki-switch">
            <button onClick={() => setWikiMenu((v) => !v)} aria-haspopup="menu" aria-expanded={wikiMenu}>
              <WikiDot slug={slug} />
              <span className="name">{slug}</span>
              <ChevronDown size={14} className="faint" />
            </button>
            {wikiMenu && (
              <>
                <div style={{ position: 'fixed', inset: 0, zIndex: 39 }} onClick={() => setWikiMenu(false)} />
                <div className="menu" role="menu">
                  {wikis.map((w) => (
                    <a key={w.slug} className={cx('menu-item', w.slug === slug && 'active')} href={`/w/${w.slug}`} role="menuitem">
                      <WikiDot slug={w.slug} />
                      <span style={{ minWidth: 0 }}>
                        <span style={{ display: 'block', fontWeight: 550 }}>{w.slug}</span>
                        <span className="faint" style={{ display: 'block', fontSize: 11.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 180 }}>
                          {w.description}
                        </span>
                      </span>
                    </a>
                  ))}
                  <div className="menu-sep" />
                  <a className="menu-item" href="/" role="menuitem">
                    <Home size={15} className="faint" /> Tüm wikiler · yeni wiki
                  </a>
                </div>
              </>
            )}
          </div>
          <button className="icon-btn mobile-only" onClick={() => setSidebarOpen(false)} aria-label="Kapat">
            <PanelLeft size={17} />
          </button>
        </div>
        {isMobile && (
          <div className="sidebar-tools" style={{ gap: 4 }}>
            <button className={cx('btn small', mode === 'files' ? 'primary' : 'ghost')} onClick={() => setMode('files')}>
              Dosyalar
            </button>
            <button className={cx('btn small', mode === 'search' ? 'primary' : 'ghost')} onClick={() => setMode('search')}>
              Ara
            </button>
            <button className={cx('btn small', mode === 'activity' ? 'primary' : 'ghost')} onClick={() => setMode('activity')}>
              Değişiklikler
            </button>
          </div>
        )}
        {ctx && <Ctx.Provider value={ctx}>{sidebarBody}</Ctx.Provider>}
      </aside>

      <main className="main">
        <header className="topbar">
          <button className="icon-btn" onClick={() => setSidebarOpen(!sidebarOpen)} title="Kenar çubuğu" aria-label="Kenar çubuğu">
            {isMobile ? <Menu size={18} /> : <PanelLeft size={17} />}
          </button>
          <nav className="crumbs" aria-label="Konum">
            {route.graph ? (
              <span className="current">Graph · {slug}</span>
            ) : (
              <>
                <button onClick={() => open('_index')}>{slug}</button>
                {crumbs.map((c, i) => (
                  <span key={c.id} style={{ display: 'contents' }}>
                    <span>/</span>
                    {i === crumbs.length - 1 ? <span className="current">{note?.title ?? c.label}</span> : <button onClick={() => open(c.id)}>{c.label}</button>}
                  </span>
                ))}
              </>
            )}
          </nav>
          <button className="searchbox" onClick={() => setSwitcher(true)}>
            <Search size={14} />
            <span>Sayfaya git</span>
            <span className="kbd">Ctrl K</span>
          </button>
          <button className={cx('icon-btn', route.graph && 'active')} onClick={() => navigate({ graph: !route.graph, edit: false })} title="Graph (Ctrl+G)" aria-label="Graph">
            <Network size={17} />
          </button>
          {!route.graph && note && (
            <button className={cx('icon-btn', route.edit && 'active')} onClick={() => navigate({ edit: !route.edit })} title="Düzenle (Ctrl+E)" aria-label="Düzenle">
              <Pencil size={16} />
            </button>
          )}
          {!route.graph && (
            <button className={cx('icon-btn', rightOpen && 'active')} onClick={() => setRightOpen(!rightOpen)} title="Bağlantılar ve geçmiş" aria-label="Sağ panel">
              <PanelRight size={17} />
            </button>
          )}
        </header>
        <div className="content">
          {error && (
            <div className="loading">
              <div style={{ textAlign: 'center', maxWidth: 420, padding: 20 }}>
                <p className="error-text" style={{ fontWeight: 600 }}>Wiki açılamadı</p>
                <p className="muted">{error}</p>
                <a className="btn" href="/">
                  Tüm wikiler
                </a>
              </div>
            </div>
          )}
          {empty && (
            <div className="loading">
              <p className="muted">Bu wiki boş görünüyor.</p>
            </div>
          )}
          {!model && !error && !empty && (
            <div className="loading">
              <div className="spinner" />
            </div>
          )}
          {ctx && (
            <Ctx.Provider value={ctx}>
              {route.graph ? (
                <GraphView currentId={note?.id ?? null} />
              ) : !note ? (
                <div className="loading">
                  <div style={{ textAlign: 'center' }}>
                    <p style={{ fontWeight: 600 }}>Sayfa bulunamadı</p>
                    <p className="muted">
                      <code>{route.path}</code> bu wikide yok (silinmiş ya da taşınmış olabilir).
                    </p>
                    <button className="btn" onClick={() => open('_index')}>
                      Ana sayfa
                    </button>
                  </div>
                </div>
              ) : route.edit ? (
                <Editor key={note.path} note={note} onDone={() => navigate({ edit: false }, true)} />
              ) : (
                <div className="note-wrap scroll">
                  <NoteView
                    note={note}
                    onShowHistory={() => {
                      setRightOpen(true);
                      setRightTab('history');
                    }}
                  />
                </div>
              )}
            </Ctx.Provider>
          )}
        </div>
      </main>

      <aside className="rightbar">{ctx && !route.graph && <Ctx.Provider value={ctx}>{rightOpen && <RightPanel note={note} tab={rightTab} setTab={setRightTab} />}</Ctx.Provider>}</aside>

      {ctx && (
        <Ctx.Provider value={ctx}>
          {switcher && <QuickSwitcher onClose={() => setSwitcher(false)} />}
          {commitModal && <CommitModal sha={commitModal.sha} focusPath={commitModal.focusPath} onClose={() => setCommitModal(null)} />}
          {newPage && (
            <NewPageModal
              defaultFolder={note ? note.folder : ''}
              onClose={() => setNewPage(false)}
              onCreated={(id) => {
                setNewPage(false);
                navigate({ path: noteRoute(id), graph: false, edit: true });
              }}
            />
          )}
        </Ctx.Provider>
      )}
      {profile && <ProfileModal person={person} people={people} onClose={() => setProfile(false)} />}
      {isMobile && mobileSidebar && <div style={{ position: 'fixed', inset: 0, zIndex: 34, background: 'rgba(0,0,0,.35)' }} onClick={() => setMobileSidebar(false)} />}
      {isNarrow && narrowRight && !route.graph && (
        <div style={{ position: 'fixed', inset: '48px 0 0 0', zIndex: 29 }} onClick={() => setNarrowRight(false)} />
      )}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="toast">
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
