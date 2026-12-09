/**
 * The slice of a request/response the handlers use. Both Vercel's (VercelRequest/VercelResponse)
 * and Express's objects satisfy it, so the same handler runs as a Vercel function and inside
 * server.ts (local SSR, `ng serve`).
 */
export interface ApiRequest {
  method?: string;
  query: Record<string, unknown>;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
}

export interface ApiResponse {
  status(code: number): ApiResponse;
  json(body: unknown): unknown;
  send(body: string): unknown;
  setHeader(name: string, value: string): unknown;
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function str(value: unknown, max = 200): string | undefined {
  const v = Array.isArray(value) ? value[0] : value;
  return typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined;
}

export function pageParam(value: unknown): number {
  const n = Number(str(value));
  return Number.isInteger(n) && n > 0 ? Math.min(n, 1000) : 1;
}

function header(req: ApiRequest, name: string): string | undefined {
  const v = req.headers[name];
  return Array.isArray(v) ? v[0] : v;
}

/** Public origin for absolute URLs (sitemap, RSS). SITE_URL wins once there's a custom domain. */
export function siteOrigin(req: ApiRequest): string {
  const configured = process.env['SITE_URL'];
  if (configured) return configured.replace(/\/+$/, '');
  const host = header(req, 'x-forwarded-host') ?? header(req, 'host') ?? 'localhost:4200';
  const proto = header(req, 'x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');
  return `${proto.split(',')[0]}://${host.split(',')[0]}`;
}
