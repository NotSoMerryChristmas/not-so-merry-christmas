import { constants, lstatSync, realpathSync, statSync } from 'node:fs';
import { lstat, open, realpath } from 'node:fs/promises';
import type {
  IncomingMessage,
  RequestListener,
  ServerResponse,
} from 'node:http';
import { extname, resolve, sep } from 'node:path';

const CONTENT_TYPES = new Map<string, string>([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.gif', 'image/gif'],
  ['.ico', 'image/x-icon'],
  ['.woff', 'font/woff'],
  ['.woff2', 'font/woff2'],
  ['.wasm', 'application/wasm'],
  ['.wav', 'audio/wav'],
]);

const HTML_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";

const MAX_URL_LENGTH = 2048;
const OPEN_FLAGS = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0);

/** Validates a decimal TCP port string in 1..65535 (or returns defaultPort when unset). */
export function parsePort(raw: string | undefined, defaultPort = 3001): number {
  if (raw === undefined) return defaultPort;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed))
    throw new Error('PORT must be an integer between 1 and 65535');
  const port = Number(trimmed);
  if (!Number.isSafeInteger(port) || port < 1 || port > 65535)
    throw new Error('PORT must be an integer between 1 and 65535');
  return port;
}

/** Parses a strict comma-separated allowlist of exact http(s) origins (no wildcards or paths). */
export function parseAllowedOrigins(
  raw: string | undefined,
): ReadonlySet<string> {
  if (raw === undefined || raw.trim().length === 0)
    throw new Error('ALLOWED_ORIGINS must specify at least one exact origin');
  const origins = new Set<string>();
  for (const part of raw.split(',')) {
    const entry = part.trim();
    if (!entry || entry.includes('*'))
      throw new Error(
        `Invalid origin entry: wildcards and empty values are not allowed`,
      );
    let parsed: URL;
    try {
      parsed = new URL(entry);
    } catch {
      throw new Error('ALLOWED_ORIGINS contains a malformed origin URL');
    }
    if (
      (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
      parsed.username !== '' ||
      parsed.password !== '' ||
      parsed.pathname !== '/' ||
      parsed.search !== '' ||
      parsed.hash !== ''
    ) {
      throw new Error(
        'ALLOWED_ORIGINS entries must be exact http(s) origins without paths, queries, hashes, or credentials',
      );
    }
    origins.add(parsed.origin);
  }
  if (origins.size === 0)
    throw new Error('ALLOWED_ORIGINS must specify at least one exact origin');
  return origins;
}

function setSecurityHeaders(res: ServerResponse, isHtml = false) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  if (isHtml) res.setHeader('Content-Security-Policy', HTML_CSP);
}

function sendText(
  res: ServerResponse,
  statusCode: number,
  body: string,
  extraHeaders: Record<string, string> = {},
  isHead = false,
) {
  const buffer = Buffer.from(body, 'utf8');
  res.statusCode = statusCode;
  setSecurityHeaders(res);
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Length', String(buffer.byteLength));
  for (const [name, value] of Object.entries(extraHeaders))
    res.setHeader(name, value);
  res.end(isHead ? undefined : buffer);
}

function isInsideRoot(realRoot: string, target: string): boolean {
  const prefix = realRoot.endsWith(sep) ? realRoot : realRoot + sep;
  return target.startsWith(prefix);
}

function resolveAssetPath(
  rawUrl: string,
):
  | { kind: 'healthz' }
  | { kind: 'asset'; relative: string; cacheImmutable: boolean }
  | { kind: 'error'; status: 400 | 404 } {
  if (
    rawUrl.length === 0 ||
    rawUrl.length > MAX_URL_LENGTH ||
    !rawUrl.startsWith('/') ||
    rawUrl.startsWith('//')
  )
    return { kind: 'error', status: 400 };
  const hashIndex = rawUrl.indexOf('#');
  if (hashIndex !== -1) return { kind: 'error', status: 400 };
  const queryIndex = rawUrl.indexOf('?');
  const rawPathname = queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex);
  // Reject encoded path/backslash separators and null bytes before decoding.
  if (/%2f|%5c|%00/i.test(rawPathname)) return { kind: 'error', status: 400 };
  let pathname: string;
  try {
    pathname = decodeURIComponent(rawPathname);
  } catch {
    return { kind: 'error', status: 400 };
  }
  if (pathname.includes('\0') || pathname.includes('\\'))
    return { kind: 'error', status: 400 };
  if (pathname === '/healthz') return { kind: 'healthz' };
  if (pathname === '/' || pathname === '/index.html')
    return { kind: 'asset', relative: 'index.html', cacheImmutable: false };
  const segments = pathname.slice(1).split('/');
  if (
    segments.length === 0 ||
    segments.some(
      (segment) =>
        segment.length === 0 ||
        segment === '.' ||
        segment === '..' ||
        segment.startsWith('.'),
    )
  )
    return { kind: 'error', status: 404 };
  const extension = extname(pathname).toLowerCase();
  if (!CONTENT_TYPES.has(extension)) return { kind: 'error', status: 404 };
  return {
    kind: 'asset',
    relative: segments.join('/'),
    cacheImmutable: segments[0] === 'assets',
  };
}

/**
 * Validates the built client directory synchronously at startup and returns a
 * safe HTTP handler serving only allowlisted static assets and `/healthz`.
 */
export function createStaticHandler(clientDistDir: string): RequestListener {
  let realRoot: string;
  try {
    const dirStat = statSync(clientDistDir);
    if (!dirStat.isDirectory())
      throw new Error('Client build output path is not a directory');
    // Match fs.promises.realpath (native OS resolution, e.g. Windows 8.3 short names).
    realRoot = realpathSync.native(clientDistDir);
    const indexPath = resolve(realRoot, 'index.html');
    const indexLinkStat = lstatSync(indexPath);
    if (indexLinkStat.isSymbolicLink() || !indexLinkStat.isFile())
      throw new Error('Client build output index.html must be a regular file');
    const realIndex = realpathSync.native(indexPath);
    if (!isInsideRoot(realRoot, realIndex))
      throw new Error('Client build output index.html escapes build directory');
  } catch (error) {
    throw new Error(
      `Missing or invalid client production build at ${clientDistDir}: ${error instanceof Error ? error.message : 'unavailable'}`,
      { cause: error },
    );
  }

  const serve = async (req: IncomingMessage, res: ServerResponse) => {
    const method = req.method ?? '';
    const isHead = method === 'HEAD';
    if (method !== 'GET' && !isHead) {
      sendText(res, 405, 'Method Not Allowed', { Allow: 'GET, HEAD' });
      return;
    }
    const target = resolveAssetPath(req.url ?? '');
    if (target.kind === 'error') {
      sendText(
        res,
        target.status,
        target.status === 400 ? 'Bad Request' : 'Not Found',
        {},
        isHead,
      );
      return;
    }
    if (target.kind === 'healthz') {
      const body = Buffer.from('{"ok":true}', 'utf8');
      res.statusCode = 200;
      setSecurityHeaders(res);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Length', String(body.byteLength));
      res.end(isHead ? undefined : body);
      return;
    }
    const candidate = resolve(realRoot, target.relative);
    if (!isInsideRoot(realRoot, candidate)) {
      sendText(res, 404, 'Not Found', {}, isHead);
      return;
    }
    let handle: Awaited<ReturnType<typeof open>> | undefined;
    try {
      const linkStat = await lstat(candidate);
      if (linkStat.isSymbolicLink() || !linkStat.isFile()) {
        sendText(res, 404, 'Not Found', {}, isHead);
        return;
      }
      const realTarget = await realpath(candidate);
      if (!isInsideRoot(realRoot, realTarget)) {
        sendText(res, 404, 'Not Found', {}, isHead);
        return;
      }
      const contentType = CONTENT_TYPES.get(extname(realTarget).toLowerCase());
      if (!contentType) {
        sendText(res, 404, 'Not Found', {}, isHead);
        return;
      }
      handle = await open(realTarget, OPEN_FLAGS);
      const fileStat = await handle.stat();
      if (!fileStat.isFile()) {
        await handle.close();
        sendText(res, 404, 'Not Found', {}, isHead);
        return;
      }
      res.statusCode = 200;
      setSecurityHeaders(
        res,
        contentType.toLowerCase().startsWith('text/html'),
      );
      res.setHeader('Content-Type', contentType);
      res.setHeader(
        'Cache-Control',
        target.cacheImmutable
          ? 'public, max-age=31536000, immutable'
          : 'no-cache',
      );
      res.setHeader('Content-Length', String(fileStat.size));
      if (isHead) {
        await handle.close();
        res.end();
        return;
      }
      const stream = handle.createReadStream();
      handle = undefined;
      stream.on('error', () => {
        if (!res.headersSent) sendText(res, 500, 'Internal Server Error');
        else res.destroy();
      });
      stream.pipe(res);
    } catch {
      await handle?.close().catch(() => {});
      if (!res.headersSent) sendText(res, 404, 'Not Found', {}, isHead);
      else res.destroy();
    }
  };

  return (req, res) => {
    void serve(req, res).catch(() => {
      if (!res.headersSent) sendText(res, 500, 'Internal Server Error');
      else res.destroy();
    });
  };
}
