// Helpers shared by API route handlers.

import { personFrom, unauthorized } from './auth';
import { configProblems } from './config';
import { GitHubError } from './github';

export function json(data: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...init.headers },
  });
}

export function fail(status: number, message: string): Response {
  return json({ error: message }, { status });
}

type Handler<P> = (req: Request, person: string, params: P) => Promise<Response>;

/** Wrap a handler so it only runs for a logged-in person, and turns errors into JSON. */
export function guarded<P>(handler: Handler<P>) {
  return async (req: Request, ctx: { params: Promise<P> }): Promise<Response> => {
    const problems = configProblems();
    if (problems.length) return fail(500, `Sunucu ayarı eksik: ${problems.join(', ')}`);
    const person = await personFrom(req);
    if (!person) return unauthorized();
    try {
      return await handler(req, person, await ctx.params);
    } catch (err) {
      if (err instanceof GitHubError) return fail(err.status >= 400 && err.status < 600 ? err.status : 502, err.message);
      console.error(err);
      return fail(500, 'Beklenmeyen bir hata oldu');
    }
  };
}

export function baseUrl(req: Request): string {
  const url = new URL(req.url);
  const proto = req.headers.get('x-forwarded-proto') ?? url.protocol.replace(':', '');
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? url.host;
  return `${proto}://${host}`;
}
