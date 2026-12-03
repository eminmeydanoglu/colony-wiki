// Small client helpers: people colors, time formatting, names.

export const PERSON_COLORS = ['#a78bfa', '#2dd4bf', '#f5b14c', '#fb7185', '#60a5fa', '#a3e635', '#f472b6', '#38bdf8'];

export function personKey(author: string, people: string[]): string | null {
  const a = author.trim().toLocaleLowerCase('tr-TR');
  if (people.includes(a)) return a;
  const first = a.split(/[\s@._-]+/)[0];
  if (people.includes(first)) return first;
  return null;
}

export function personColor(author: string, people: string[]): string {
  const key = personKey(author, people);
  if (!key) return '#8a8a93';
  return PERSON_COLORS[people.indexOf(key) % PERSON_COLORS.length];
}

export function personLabel(author: string, people: string[]): string {
  const key = personKey(author, people);
  const s = key ?? author;
  return s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1);
}

const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

export function shortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() !== now.getFullYear() ? ` ${d.getFullYear()}` : ''}`;
}

export function timeAgo(iso: string, now = Date.now()): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return 'az önce';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} dk önce`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} sa önce`;
  const d = Math.round(h / 24);
  if (d === 1) return 'dün';
  if (d < 7) return `${d} gün önce`;
  return shortDate(iso);
}

export function fullDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' });
}

export function dayKey(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const y = new Date(Date.now() - 86400000);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (same(d, today)) return 'Bugün';
  if (same(d, y)) return 'Dün';
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
}

/** "Yeni Sayfa Adı" -> "yeni-sayfa-adi" */
export function slugify(s: string): string {
  return s
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function plural(n: number, word: string): string {
  return `${n} ${word}`;
}

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}
