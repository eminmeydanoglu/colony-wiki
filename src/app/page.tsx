import Link from 'next/link';
import { PEOPLE, displayName } from '@/lib/config';
import { history, listWikis, type CommitSummary, type WikiInfo } from '@/lib/github';
import { requirePerson } from '@/lib/session';
import { personColor, personLabel, timeAgo } from '@/lib/ui';
import { PageHeader } from '@/components/PageHeader';
import { NewWikiCard } from '@/components/NewWiki';
import { Avatar, WikiDot } from '@/components/common';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const person = await requirePerson('/');
  let wikis: WikiInfo[] = [];
  let error = '';
  try {
    wikis = await listWikis();
  } catch (e) {
    error = (e as Error).message;
  }
  const activity: (CommitSummary & { slug: string })[] = [];
  const histories = await Promise.allSettled(wikis.slice(0, 8).map((w) => history(w.slug, undefined, 12)));
  histories.forEach((h, i) => {
    if (h.status === 'fulfilled') for (const c of h.value) activity.push({ ...c, slug: wikis[i].slug });
  });
  activity.sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="page">
      <div className="page-inner">
        <PageHeader person={person} />
        <h1 className="hero-title">Merhaba, {displayName(person)}</h1>
        <p className="hero-sub">
          {PEOPLE.map(displayName).join(', ')} ve ajanlarının ortak wikileri. Ajanın henüz bağlı değilse{' '}
          <Link href="/kurulum">kurulum sayfasındaki</Link> metni ona ver.
        </p>
        {error && <p className="error-text">Wikiler okunamadı: {error}</p>}
        <div className="wiki-grid">
          {wikis.map((w) => (
            <Link key={w.slug} href={`/w/${w.slug}`} className="wiki-card">
              <div className="top">
                <WikiDot slug={w.slug} />
                <span className="nm">{w.slug}</span>
              </div>
              <div className="ds">{w.description || 'Açıklama yok.'}</div>
              <div className="ft">Son değişiklik {timeAgo(w.pushedAt)}</div>
            </Link>
          ))}
          <NewWikiCard />
        </div>

        {activity.length > 0 && (
          <section style={{ marginTop: 44 }}>
            <h2 className="section-label">Son değişiklikler</h2>
            <div className="box" style={{ padding: 6 }}>
              {activity.slice(0, 14).map((c) => (
                <Link key={c.slug + c.sha} href={`/w/${c.slug}?commit=${c.sha}`} className="commit">
                  <Avatar name={c.author} people={PEOPLE} />
                  <span className="body">
                    <span className="msg">{c.message.split('\n')[0]}</span>
                    <span className="sub" style={{ display: 'block' }}>
                      {personLabel(c.author, PEOPLE)} · {c.slug} · {timeAgo(c.date)}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
