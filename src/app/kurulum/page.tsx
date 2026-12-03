import { headers } from 'next/headers';
import { agentPrompt } from '@/lib/client-files';
import { PEOPLE, displayName } from '@/lib/config';
import { requirePerson } from '@/lib/session';
import { PageHeader } from '@/components/PageHeader';
import { CopyButton } from '@/components/common';

export const dynamic = 'force-dynamic';

export default async function Setup() {
  const person = await requirePerson('/kurulum');
  const h = await headers();
  const base = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('x-forwarded-host') ?? h.get('host')}`;
  const mine = agentPrompt(base, person);
  const generic = agentPrompt(base, null);
  return (
    <div className="page">
      <div className="page-inner" style={{ maxWidth: 860 }}>
        <PageHeader person={person} />
        <h1 className="hero-title">Ajan kurulumu</h1>
        <p className="hero-sub">
          Aşağıdaki metni Claude Code ya da Codex ajanına yapıştır. Ajan wiki aracını ve skill'i kurar, şifreyi kaydeder ve wikileri klonlar.
          Skill gizli kurulur: ajan wikiye kendiliğinden dokunmaz, yalnız sen çağırınca çalışır.
        </p>
        <ol className="steps">
          <li>
            <strong>Metni kopyala</strong> ve ajanına yapıştır. İçinde adın ({displayName(person)}) ve ortak şifre var.
          </li>
          <li>
            <strong>Ajan kurulumu bitirince</strong> yeni bir oturum aç; skill o zaman yüklenir.
          </li>
          <li>
            <strong>Kullan:</strong> Claude Code&apos;da <code>/colony-wiki bu kararı ortak wikiye yaz</code>, Codex&apos;te <code>$colony-wiki X wikisinde ne var?</code>. Kim neyi değiştirdi burada, wikinin geçmişinde görünür.
          </li>
        </ol>
        <section className="box" style={{ marginBottom: 22 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 650 }}>Senin için ({displayName(person)})</div>
              <div className="hint">Şifre içerir; yalnız kendi ajanına ver.</div>
            </div>
            <CopyButton text={mine} label="Metni kopyala" className="btn primary" />
          </div>
          <pre className="prompt-box">{mine}</pre>
        </section>
        <section className="box">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 650 }}>Arkadaşlar için (isim boş)</div>
              <div className="hint">
                {PEOPLE.map(displayName).join(', ')}: her biri <code>&lt;İSMİN&gt;</code> yerine kendi adını yazar (küçük harf).
              </div>
            </div>
            <CopyButton text={generic} label="Kopyala" />
          </div>
          <pre className="prompt-box">{generic}</pre>
        </section>
      </div>
    </div>
  );
}
