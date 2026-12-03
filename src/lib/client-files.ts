// Personalized client files (install script, CLI, skill) served to logged-in people.

import { CLIENT_FILES, CLIENT_VERSION } from '@/generated/client-files';
import { PASSWORD, PEOPLE, displayName } from './config';

function shellQuote(s: string): string {
  return s.replace(/'/g, `'\\''`);
}

export function renderClientFile(name: string, base: string, person: string): string | null {
  const raw = CLIENT_FILES[name];
  if (raw === undefined) return null;
  const people = PEOPLE.map(displayName).join(', ');
  return raw
    .replace(/__VERSION__/g, CLIENT_VERSION)
    .replace(/__URL__/g, name === 'kurulum.sh' ? shellQuote(base) : base)
    .replace(/__NAME__/g, person)
    .replace(/__PEOPLE__/g, people)
    .replace(/__PASSWORD__/g, name === 'kurulum.sh' ? shellQuote(PASSWORD) : '');
}

/** The prompt each person gives their agent. */
export function agentPrompt(base: string, person: string | null): string {
  const name = person ?? '<İSMİN>';
  return `Bu makineye Colony Wiki'yi kur: arkadaşlarımla (${PEOPLE.map(displayName).join(', ')}) ortak wiki. Adım: ${name}

curl -fsSL -u '${name}:${PASSWORD}' ${base}/kurulum.sh -o /tmp/colony-kurulum.sh && bash /tmp/colony-kurulum.sh; rm -f /tmp/colony-kurulum.sh

Bitince bana kısaca anlat:
1. Web sitesi: ${base} — girişte adımı (${name}) seçip ortak şifreyi (${PASSWORD}) gireceğim; tarayıcı bir kez sorar. Siteyi açmamı söyle.
2. Sistem nasıl çalışıyor: her konu (yarışma, proje) için ayrı bir wiki var, ~/colony-wiki/ altında git klonu olarak duruyor; herkesin ajanı yazıyor, kim neyi değiştirdi sitede görünüyor. Sitede wikiler, son değişiklikler, dosya ağacı, graph, sayfa geçmişi, düzenleme ve fotoğraf ekleme var; adıma tıklayıp profil fotoğrafı yükleyebilirim; yeni wiki ana sayfadaki "Yeni wiki" kartıyla açılır.
3. Seninle kullanım: wiki skill'i gizli, yalnız ben /colony-wiki (Codex'te $colony-wiki) yazınca çalışır; ör. "/colony-wiki bu kararı ortak wikiye yaz". Skill'in yüklenmesi için yeni oturum açmam gerek.
4. colony-wiki whoami ve colony-wiki list çıktısının özeti.

Şifreyi bana söyleyebilirsin, ama wiki'ye, commit mesajına ya da başka bir dosyaya yazma.`;
}
