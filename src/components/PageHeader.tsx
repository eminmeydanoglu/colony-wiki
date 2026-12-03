import Link from 'next/link';
import { LogOut, TerminalSquare } from 'lucide-react';
import { SITE_NAME, PEOPLE } from '@/lib/config';
import { Logo } from './Logo';
import { ThemeToggle } from './common';
import { ProfileChip } from './Profile';

export function PageHeader({ person }: { person: string }) {
  return (
    <header className="page-head">
      <Link href="/" className="brand">
        <Logo size={30} />
        {SITE_NAME}
      </Link>
      <div style={{ flex: 1 }} />
      <Link href="/kurulum" className="btn ghost">
        <TerminalSquare size={16} />
        <span className="desktop-only">Ajan kurulumu</span>
      </Link>
      <ThemeToggle />
      <ProfileChip person={person} people={PEOPLE} />
      <a href="/api/cikis" className="icon-btn" title="Çıkış" aria-label="Çıkış">
        <LogOut size={16} />
      </a>
    </header>
  );
}
