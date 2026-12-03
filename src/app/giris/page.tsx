import { redirect } from 'next/navigation';
import { PEOPLE, SITE_NAME, configProblems, displayName } from '@/lib/config';
import { currentPerson } from '@/lib/session';
import { PERSON_COLORS } from '@/lib/ui';
import { Logo } from '@/components/Logo';

export const dynamic = 'force-dynamic';

const ERRORS: Record<string, string> = {
  sifre: 'Şifre yanlış.',
  isim: 'Önce kim olduğunu seç.',
  ayar: 'Sunucu ayarları eksik (COLONY_PASSWORD, COLONY_SECRET, GITHUB_TOKEN).',
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const next = sp.next && sp.next.startsWith('/') && !sp.next.startsWith('//') ? sp.next : '/';
  if (await currentPerson()) redirect(next);
  const selected = (sp.isim ?? '').toLowerCase();
  const error = sp.hata ? ERRORS[sp.hata] : configProblems().length ? ERRORS.ayar : null;
  return (
    <main className="login">
      <form className="login-card" method="post" action="/api/giris">
        <div className="brand">
          <Logo size={34} />
        </div>
        <h1>{SITE_NAME}</h1>
        <p className="muted" style={{ margin: '0 0 22px' }}>
          Ortak wiki. Kim olduğunu seç, ortak şifreyi gir.
        </p>
        <input type="hidden" name="next" value={next} />
        <div className="form-row">
          <label>Sen kimsin?</label>
          <div className="people" role="radiogroup">
            {PEOPLE.map((p, i) => (
              <div className="person" key={p}>
                <input type="radio" name="isim" id={`p-${p}`} value={p} defaultChecked={selected === p} required />
                <label htmlFor={`p-${p}`}>
                  <span className="avatar lg" style={{ background: PERSON_COLORS[i % PERSON_COLORS.length] }}>
                    {displayName(p).charAt(0)}
                  </span>
                  {displayName(p)}
                </label>
              </div>
            ))}
          </div>
        </div>
        <div className="form-row">
          <label htmlFor="sifre">Şifre</label>
          <input className="input" id="sifre" name="sifre" type="password" autoComplete="current-password" required autoFocus={!!selected} />
        </div>
        {error && (
          <p className="error-text" style={{ margin: '0 0 12px', fontSize: 13 }}>
            {error}
          </p>
        )}
        <button className="btn primary" type="submit" style={{ width: '100%', height: 40, marginTop: 4 }}>
          Gir
        </button>
      </form>
    </main>
  );
}
