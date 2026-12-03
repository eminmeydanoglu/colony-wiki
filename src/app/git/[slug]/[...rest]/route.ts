// Git smart-HTTP gateway. Agents clone and push https://<site>/git/<slug>.git with their name and the
// shared password; this handler checks them and forwards to the private GitHub repository using the
// server's token. Only `main` can be pushed, and refs cannot be deleted.

import { gunzipSync } from 'node:zlib';
import { personFrom, unauthorized } from '@/lib/auth';
import { BRANCH, GH_OWNER, GH_TOKEN, SLUG_RE, configProblems } from '@/lib/config';
import { repoName } from '@/lib/github';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const ZERO = '0'.repeat(40);

function pkt(data: string | Buffer): Buffer {
  const payload = typeof data === 'string' ? Buffer.from(data, 'utf8') : data;
  return Buffer.concat([Buffer.from((payload.length + 4).toString(16).padStart(4, '0'), 'ascii'), payload]);
}

type Command = { old: string; next: string; ref: string };

function parseCommands(body: Buffer): { commands: Command[]; caps: string[] } {
  const commands: Command[] = [];
  let caps: string[] = [];
  let off = 0;
  while (off + 4 <= body.length) {
    const len = parseInt(body.subarray(off, off + 4).toString('ascii'), 16);
    if (Number.isNaN(len) || len === 0) break;
    let line = body.subarray(off + 4, off + len).toString('utf8');
    off += len;
    if (line.startsWith('shallow ') || line.startsWith('push-cert')) continue;
    const nul = line.indexOf('\0');
    if (nul >= 0) {
      caps = line.slice(nul + 1).trim().split(/\s+/);
      line = line.slice(0, nul);
    }
    const [old, next, ref] = line.replace(/\n$/, '').split(' ');
    if (old && next && ref) commands.push({ old, next, ref });
  }
  return { commands, caps };
}

function reject(commands: Command[], caps: string[], reason: string): Response {
  const report = Buffer.concat([
    pkt('unpack ok\n'),
    ...commands.map((c) => pkt(`ng ${c.ref} ${reason}\n`)),
    Buffer.from('0000'),
  ]);
  const sideband = caps.includes('side-band-64k') || caps.includes('side-band');
  const body = sideband
    ? Buffer.concat([
        pkt(Buffer.concat([Buffer.from([2]), Buffer.from(`colony-wiki: ${reason}\n`)])),
        pkt(Buffer.concat([Buffer.from([1]), report])),
        Buffer.from('0000'),
      ])
    : report;
  return new Response(new Uint8Array(body), {
    status: 200,
    headers: { 'Content-Type': 'application/x-git-receive-pack-result', 'Cache-Control': 'no-cache' },
  });
}

function text(status: number, message: string): Response {
  return new Response(message + '\n', { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

async function handle(req: Request, ctx: { params: Promise<{ slug: string; rest: string[] }> }): Promise<Response> {
  if (configProblems().length) return text(500, 'Sunucu ayarı eksik.');
  const person = await personFrom(req);
  if (!person) return unauthorized();

  const { slug: rawSlug, rest } = await ctx.params;
  const slug = rawSlug.replace(/\.git$/, '');
  if (!SLUG_RE.test(slug)) return text(404, 'Böyle bir wiki yok.');
  const sub = rest.join('/');
  const url = new URL(req.url);
  const service = url.searchParams.get('service');

  const allowed =
    (req.method === 'GET' && sub === 'info/refs' && (service === 'git-upload-pack' || service === 'git-receive-pack')) ||
    (req.method === 'POST' && (sub === 'git-upload-pack' || sub === 'git-receive-pack'));
  if (!allowed) return text(404, 'Desteklenmeyen git isteği (yalnız smart HTTP).');

  const headers: Record<string, string> = {
    Authorization: `Basic ${Buffer.from(`x-access-token:${GH_TOKEN}`).toString('base64')}`,
    'User-Agent': req.headers.get('user-agent') ?? 'git/2 colony-wiki',
    'Accept-Encoding': 'identity',
  };
  for (const h of ['content-type', 'accept', 'content-encoding', 'git-protocol']) {
    const v = req.headers.get(h);
    if (v) headers[h] = v;
  }

  let body: BodyInit | undefined;
  if (req.method === 'POST') {
    if (sub === 'git-receive-pack') {
      const raw = Buffer.from(await req.arrayBuffer());
      const plain = (req.headers.get('content-encoding') ?? '').includes('gzip') ? gunzipSync(raw) : raw;
      const { commands, caps } = parseCommands(plain);
      const bad = commands.find((c) => c.ref !== `refs/heads/${BRANCH}` || c.next === ZERO);
      if (bad) {
        const reason =
          bad.next === ZERO ? 'dal silmek kapalı' : `yalnız ${BRANCH} dalına push edilebilir (${bad.ref} reddedildi)`;
        return reject(commands, caps, reason);
      }
      body = new Uint8Array(raw);
    } else {
      body = req.body ?? undefined;
    }
  }

  const upstream = `https://github.com/${GH_OWNER}/${repoName(slug)}.git/${sub}${url.search}`;
  const res = await fetch(upstream, {
    method: req.method,
    headers,
    body,
    redirect: 'manual',
    cache: 'no-store',
    // @ts-expect-error duplex is required by Node fetch for streamed request bodies
    duplex: 'half',
  });

  if (res.status === 401 || res.status === 403) return text(502, 'Sunucunun GitHub erişimi reddedildi (GITHUB_TOKEN).');
  if (res.status === 404) return text(404, 'Böyle bir wiki yok.');

  const out = new Headers();
  for (const h of ['content-type', 'cache-control', 'expires', 'pragma']) {
    const v = res.headers.get(h);
    if (v) out.set(h, v);
  }
  out.set('X-Colony-Kisi', person);
  return new Response(res.body, { status: res.status, headers: out });
}

export const GET = handle;
export const POST = handle;
