import { timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { extname, join } from 'node:path';
import { isPictureName, isVideoName } from '../core/media';
import type { PresenterCommand } from '../core/presenter';
import { resolveRange } from '../core/range';
import { parseRemoteCommand } from '../core/remote';
import type { OperatorView, ShareStatus, SlideView, StageView } from '../core/types';
import { DISPLAY_SHIM } from './displayShim';
import { REMOTE_PAGE } from './remotePage';

/** What the web display needs: the built pages, the media folder, and the live views. */
export interface DisplayOptions {
  readonly rendererDir: string;
  readonly mediaDir: () => string;
  readonly getProjectorView: () => SlideView;
  readonly getStageView: () => StageView;
  readonly getShareStatus: () => ShareStatus;
}

export interface RemoteServerOptions {
  readonly token: string;
  readonly preferredPort: number;
  readonly getView: () => OperatorView;
  readonly onCommand: (command: PresenterCommand) => void;
  readonly display?: DisplayOptions;
}

const MAX_BODY_BYTES = 1024;
const PORT_TRIES = 10;

const ASSET_TYPES: Record<string, string> = {
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  png: 'image/png',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
  woff: 'font/woff',
  ttf: 'font/ttf'
};
const MEDIA_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  mp4: 'video/mp4',
  webm: 'video/webm'
};
const DISPLAY_CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self'; connect-src 'self'";

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * A tiny HTTP server for the phone remote and the web display, using only Node's built-in http module.
 * Every request needs the secret token from the QR/address, so other devices on the
 * Wi-Fi cannot take over or watch the screen by guessing the port.
 */
export class RemoteServer {
  private server: Server | null = null;
  private readonly clients = new Set<ServerResponse>();
  private readonly displayClients = new Set<ServerResponse>();
  private lastDisplay = '';
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  port: number | null = null;

  constructor(private readonly options: RemoteServerOptions) {}

  async start(host = '0.0.0.0'): Promise<number> {
    for (let i = 0; i < PORT_TRIES; i++) {
      const port = this.options.preferredPort + i;
      try {
        await this.listen(port, host);
        this.port = port;
        this.heartbeat = setInterval(() => {
          this.write(': keep-alive\n\n');
          this.writeDisplay(': keep-alive\n\n');
        }, 15000);
        this.heartbeat.unref();
        return port;
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code !== 'EADDRINUSE' && code !== 'EACCES') throw error;
      }
    }
    throw new Error('No free port for the phone remote');
  }

  /** Sends the latest view to every connected phone and web display. */
  broadcast(): void {
    if (this.clients.size > 0) this.write(`data: ${JSON.stringify(this.options.getView())}\n\n`);
    if (this.displayClients.size > 0) {
      const payload = this.displayPayload();
      // Only send when something the display shows has changed.
      if (payload !== this.lastDisplay) {
        this.lastDisplay = payload;
        this.writeDisplay(`data: ${payload}\n\n`);
      }
    }
  }

  private displayPayload(): string {
    const d = this.options.display;
    if (!d) return '{}';
    return JSON.stringify({ projector: d.getProjectorView(), stage: d.getStageView(), share: d.getShareStatus() });
  }

  async stop(): Promise<void> {
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = null;
    for (const client of this.clients) client.end();
    this.clients.clear();
    for (const client of this.displayClients) client.end();
    this.displayClients.clear();
    const server = this.server;
    this.server = null;
    this.port = null;
    if (!server) return;
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
  }

  private listen(port: number, host: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const server = createServer((req, res) => this.handle(req, res));
      server.once('error', reject);
      server.listen(port, host, () => {
        server.off('error', reject);
        // A late network error must not crash the app during a service.
        server.on('error', (error) => console.error('Remote server error', error));
        this.server = server;
        resolve();
      });
    });
  }

  private write(chunk: string): void {
    for (const client of this.clients) {
      try {
        client.write(chunk);
      } catch {
        this.clients.delete(client);
      }
    }
  }

  private writeDisplay(chunk: string): void {
    for (const client of this.displayClients) {
      try {
        client.write(chunk);
      } catch {
        this.displayClients.delete(client);
      }
    }
  }

  private handle(req: IncomingMessage, res: ServerResponse): void {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const provided = url.searchParams.get('k') ?? '';
      const baseHeaders = {
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer'
      };
      const asset = /^\/assets\/([A-Za-z0-9._-]+)$/.exec(url.pathname);
      if (asset && req.method === 'GET' && this.options.display) {
        // The pages' own code and styles. They hold nothing private.
        void this.serveAsset(res, asset[1] ?? '', baseHeaders);
        return;
      }
      if (!safeEqual(provided, this.options.token)) {
        req.resume();
        res.writeHead(403, { ...baseHeaders, 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Forbidden. Scan the code or type the full address shown in X-Presenter.');
        return;
      }

      const display = this.options.display;
      if (req.method === 'GET' && url.pathname === '/') {
        res.writeHead(200, {
          ...baseHeaders,
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy':
            "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'"
        });
        res.end(REMOTE_PAGE);
      } else if (display && req.method === 'GET' && (url.pathname === '/display' || url.pathname === '/stagedisplay')) {
        void this.servePage(res, url.pathname === '/display' ? 'projector.html' : 'stage.html', provided, baseHeaders);
      } else if (display && req.method === 'GET' && url.pathname === '/xp-shim.js') {
        res.writeHead(200, { ...baseHeaders, 'Content-Type': ASSET_TYPES.js ?? 'text/javascript' });
        res.end(DISPLAY_SHIM);
      } else if (display && req.method === 'GET' && url.pathname === '/api/display-events') {
        res.writeHead(200, { ...baseHeaders, 'Content-Type': 'text/event-stream; charset=utf-8', Connection: 'keep-alive' });
        const payload = this.displayPayload();
        this.lastDisplay = payload;
        res.write(`data: ${payload}\n\n`);
        this.displayClients.add(res);
        req.on('close', () => this.displayClients.delete(res));
      } else if (display && req.method === 'GET' && url.pathname.startsWith('/media/')) {
        void this.serveMedia(req, res, safeDecode(url.pathname.slice(7)), baseHeaders);
      } else if (req.method === 'GET' && url.pathname === '/api/state') {
        this.json(res, 200, this.options.getView(), baseHeaders);
      } else if (req.method === 'GET' && url.pathname === '/api/events') {
        res.writeHead(200, {
          ...baseHeaders,
          'Content-Type': 'text/event-stream; charset=utf-8',
          Connection: 'keep-alive'
        });
        res.write(`data: ${JSON.stringify(this.options.getView())}\n\n`);
        this.clients.add(res);
        req.on('close', () => this.clients.delete(res));
      } else if (req.method === 'POST' && url.pathname === '/api/command') {
        this.readCommand(req, res, baseHeaders);
      } else {
        req.resume();
        res.writeHead(404, { ...baseHeaders, 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
      }
    } catch (error) {
      console.error('Remote request failed', error);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  }

  private async servePage(res: ServerResponse, file: string, token: string, headers: Record<string, string>): Promise<void> {
    const d = this.options.display;
    try {
      if (!d) throw new Error('no display');
      const html = await readFile(join(d.rendererDir, file), 'utf8');
      const tag = `<script src="/xp-shim.js?k=${encodeURIComponent(token)}"></script>`;
      const page = html
        .replace('<head>', '<head><meta name="viewport" content="width=device-width, initial-scale=1" />')
        .replace('</head>', `${tag}</head>`);
      res.writeHead(200, { ...headers, 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': DISPLAY_CSP });
      res.end(page);
    } catch {
      if (!res.headersSent) res.writeHead(404, { ...headers, 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
    }
  }

  private async serveAsset(res: ServerResponse, name: string, headers: Record<string, string>): Promise<void> {
    const d = this.options.display;
    const type = ASSET_TYPES[extname(name).slice(1)];
    try {
      if (!d || !type || name.startsWith('.')) throw new Error('no asset');
      const body = await readFile(join(d.rendererDir, 'assets', name));
      res.writeHead(200, { ...headers, 'Content-Type': type, 'Cache-Control': 'public, max-age=3600' });
      res.end(body);
    } catch {
      if (!res.headersSent) res.writeHead(404, { ...headers, 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
    }
  }

  /** Pictures and looping videos for the web display. Videos need "Range" so the player can loop and seek. */
  private async serveMedia(req: IncomingMessage, res: ServerResponse, name: string, headers: Record<string, string>): Promise<void> {
    const d = this.options.display;
    try {
      if (!d || !(isPictureName(name) || isVideoName(name))) throw new Error('no media');
      const path = join(d.mediaDir(), name);
      const size = (await stat(path)).size;
      const range = resolveRange(size, req.headers.range ?? null);
      if (!range.ok) {
        res.writeHead(416, { ...headers, 'Content-Range': `bytes */${size}` });
        res.end();
        return;
      }
      const out: Record<string, string> = {
        ...headers,
        'Content-Type': MEDIA_TYPES[extname(name).slice(1).toLowerCase()] ?? 'application/octet-stream',
        'Accept-Ranges': 'bytes',
        'Content-Length': String(size === 0 ? 0 : range.end - range.start + 1),
        'Cache-Control': 'private, max-age=3600'
      };
      if (range.partial) out['Content-Range'] = `bytes ${range.start}-${range.end}/${size}`;
      res.writeHead(range.partial ? 206 : 200, out);
      if (size === 0) {
        res.end();
        return;
      }
      const stream = createReadStream(path, { start: range.start, end: range.end });
      stream.on('error', () => res.destroy());
      res.on('close', () => stream.destroy());
      stream.pipe(res);
    } catch {
      if (!res.headersSent) res.writeHead(404, { ...headers, 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
    }
  }

  private readCommand(req: IncomingMessage, res: ServerResponse, headers: Record<string, string>): void {
    let body = '';
    let tooBig = false;
    req.on('data', (chunk: Buffer) => {
      body += chunk.toString('utf8');
      if (body.length > MAX_BODY_BYTES) {
        tooBig = true;
        req.destroy();
      }
    });
    req.on('end', () => {
      if (tooBig) return;
      const command = parseRemoteCommand(safeParse(body));
      if (!command) {
        this.json(res, 400, { error: 'Unknown command' }, headers);
        return;
      }
      this.options.onCommand(command);
      this.json(res, 200, this.options.getView(), headers);
    });
  }

  private json(res: ServerResponse, status: number, body: unknown, headers: Record<string, string>): void {
    res.writeHead(status, { ...headers, 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(body));
  }
}

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return '';
  }
}
