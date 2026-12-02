import { timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import type { PresenterCommand } from '../core/presenter';
import { parseRemoteCommand } from '../core/remote';
import type { OperatorView } from '../core/types';
import { REMOTE_PAGE } from './remotePage';

export interface RemoteServerOptions {
  readonly token: string;
  readonly preferredPort: number;
  readonly getView: () => OperatorView;
  readonly onCommand: (command: PresenterCommand) => void;
}

const MAX_BODY_BYTES = 1024;
const PORT_TRIES = 10;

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
 * A tiny HTTP server for the phone remote, using only Node's built-in http module.
 * Every request needs the secret token from the QR/address, so other devices on the
 * Wi-Fi cannot take over the screen by guessing the port.
 */
export class RemoteServer {
  private server: Server | null = null;
  private readonly clients = new Set<ServerResponse>();
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  port: number | null = null;

  constructor(private readonly options: RemoteServerOptions) {}

  async start(host = '0.0.0.0'): Promise<number> {
    for (let i = 0; i < PORT_TRIES; i++) {
      const port = this.options.preferredPort + i;
      try {
        await this.listen(port, host);
        this.port = port;
        this.heartbeat = setInterval(() => this.write(': keep-alive\n\n'), 15000);
        this.heartbeat.unref();
        return port;
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code !== 'EADDRINUSE' && code !== 'EACCES') throw error;
      }
    }
    throw new Error('No free port for the phone remote');
  }

  /** Sends the latest view to every connected phone. */
  broadcast(): void {
    if (this.clients.size === 0) return;
    this.write(`data: ${JSON.stringify(this.options.getView())}\n\n`);
  }

  async stop(): Promise<void> {
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = null;
    for (const client of this.clients) client.end();
    this.clients.clear();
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

  private handle(req: IncomingMessage, res: ServerResponse): void {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const provided = url.searchParams.get('k') ?? '';
      const baseHeaders = {
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer'
      };
      if (!safeEqual(provided, this.options.token)) {
        req.resume();
        res.writeHead(403, { ...baseHeaders, 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Forbidden. Scan the code or type the full address shown in X-Presenter.');
        return;
      }

      if (req.method === 'GET' && url.pathname === '/') {
        res.writeHead(200, {
          ...baseHeaders,
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy':
            "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'"
        });
        res.end(REMOTE_PAGE);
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
