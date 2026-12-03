import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE, readSession } from './auth';

export async function currentPerson(): Promise<string | null> {
  const store = await cookies();
  return readSession(store.get(COOKIE)?.value);
}

export async function requirePerson(next = '/'): Promise<string> {
  const person = await currentPerson();
  if (!person) redirect(`/giris?next=${encodeURIComponent(next)}`);
  return person;
}
