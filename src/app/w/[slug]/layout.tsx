import { notFound } from 'next/navigation';
import { PEOPLE, SLUG_RE } from '@/lib/config';
import { requirePerson } from '@/lib/session';
import { Workspace } from '@/components/workspace/Workspace';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return { title: `${slug} · Colony Wiki` };
}

export default async function WikiLayout({ params, children }: { params: Promise<{ slug: string }>; children: React.ReactNode }) {
  const { slug } = await params;
  if (!SLUG_RE.test(slug)) notFound();
  const person = await requirePerson(`/w/${slug}`);
  return (
    <>
      <Workspace slug={slug} person={person} people={PEOPLE} />
      {children}
    </>
  );
}
