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
  return `Bu makineye Colony Wiki'yi kur (arkadaşlarımla ortak wiki). Adım: ${name}

curl -fsSL -u '${name}:${PASSWORD}' ${base}/kurulum.sh -o /tmp/colony-kurulum.sh && bash /tmp/colony-kurulum.sh; rm -f /tmp/colony-kurulum.sh

Şifreyi başka hiçbir yere yazma (betik onu ~/.config/colony-wiki/config dosyasına kaydediyor). Bitince colony-wiki whoami ve colony-wiki list çıktısını kısaca özetle, yeni oturum açmamı hatırlat. Wiki'yi yalnız ben /colony-wiki (Codex'te $colony-wiki) yazınca kullan.`;
}
