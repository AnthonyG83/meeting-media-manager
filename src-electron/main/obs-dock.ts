import type {
  JwconfDockState,
  ObsDockState,
  ObsDockStatus,
  ObsSceneWindowCommand,
} from 'src/types';

import { timingSafeEqual } from 'node:crypto';
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import {
  JWCONF_CSS,
  JWCONF_HTML,
  JWCONF_JS,
} from 'src-electron/main/jwconf-page';
import { DOCK_CSS, DOCK_HTML, DOCK_JS } from 'src-electron/main/obs-dock-page';
import { captureElectronError } from 'src-electron/main/utils';
import { log } from 'src/shared/vanilla';

// The OBS dock: M3's scene buttons as a page for OBS Studio's Custom Browser
// Docks, so they sit inside OBS's own window. Only this computer can reach
// it (it listens on the loopback address), and only at an address with a
// secret in it: other web pages open on this computer can reach loopback
// addresses too, and must not switch scenes.
//
// The renderer pushes what the dock shows (updateObsDock); picks go back to
// it as commands, so the renderer's scene logic does every switch.

const HOST = '127.0.0.1';
const MIN_PORT = 1024;
const MAX_PORT = 65_535;
const KEEPALIVE_MS = 20_000;
const MAX_BODY_BYTES = 64 * 1024;
const MAX_SCENES = 1000;
const TOKEN_PATTERN = /^[\w-]{16,128}$/;

let server: null | Server = null;
let serverPort = 0;
let serverToken = '';
let latestState: null | ObsDockState = null;
let keepaliveTimer: ReturnType<typeof setInterval> | undefined;
let onCommand: ((command: ObsSceneWindowCommand) => void) | undefined;
const clients = new Set<ServerResponse>();

// The JWConf dock, served by the same server (see jwconf.ts).
let latestJwconf: JwconfDockState | null = null;
let onJwconfShown: ((shown: boolean) => void) | undefined;
const jwconfClients = new Set<ServerResponse>();

const HEADERS = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

/** Where M3 gets what's picked in the dock. */
export const setObsDockCommandListener = (listener: typeof onCommand) => {
  onCommand = listener;
};

/** Where M3 hears whether OBS shows the JWConf dock. */
export const setJwconfDockListener = (listener: typeof onJwconfShown) => {
  onJwconfShown = listener;
};

const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 1000;

/**
 * A command from the dock, with only what it may hold.
 * @param value The parsed request body
 * @returns The command, or null if it isn't one
 */
export const parseObsDockCommand = (
  value: unknown,
): null | ObsSceneWindowCommand => {
  if (!value || typeof value !== 'object') return null;
  const { active, count, output, part, scene, scenes, section, type } =
    value as Record<string, unknown>;
  switch (type) {
    case 'keep-stage':
    case 'reconnect':
    case 'skip-stage':
      return { type };
    case 'pick':
      return isText(scene) ? { scene, type } : null;
    case 'set-chairman':
    case 'set-transition':
      return scene === '' || isText(scene) ? { scene, type } : null;
    case 'set-output':
      return typeof active === 'boolean' &&
        (output === 'recording' || output === 'streaming')
        ? { active, output, type }
        : null;
    case 'set-part':
      return isText(part) &&
        Array.isArray(scenes) &&
        scenes.length <= MAX_SCENES &&
        scenes.every(isText)
        ? { part, scenes, type }
        : null;
    case 'set-part-count':
      return (section === 'ayfm' || section === 'lac') &&
        typeof count === 'number' &&
        Number.isInteger(count)
        ? { count, section, type }
        : null;
    case 'set-part-transition':
      return isText(part) && (scene === null || scene === '' || isText(scene))
        ? { part, scene, type }
        : null;
    default:
      return null;
  }
};

const readBody = (req: IncomingMessage) =>
  new Promise<null | string>((resolve) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        resolve(null);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', () => resolve(null));
  });

const parseJson = (body: null | string): unknown => {
  try {
    return body ? JSON.parse(body) : null;
  } catch {
    return null;
  }
};

const end = (res: ServerResponse, status: number) => {
  res.writeHead(status, HEADERS).end();
};

const isServerToken = (token: string) => {
  const given = Buffer.from(token);
  const expected = Buffer.from(serverToken);
  return given.length === expected.length && timingSafeEqual(given, expected);
};

// Addressed as the dock is: a web page reaching this server through a domain
// name of its own (DNS rebinding) is turned away.
const isAllowedHost = (host: string | undefined) =>
  host === `${HOST}:${serverPort}` || host === `localhost:${serverPort}`;

const sendState = (
  client: ServerResponse,
  state: JwconfDockState | ObsDockState,
) => {
  client.write(`data: ${JSON.stringify(state)}\n\n`);
};

const handleCommand = async (req: IncomingMessage, res: ServerResponse) => {
  const { origin } = req.headers;
  if (origin && origin !== `http://${req.headers.host ?? ''}`) {
    end(res, 403);
    return;
  }
  const command = parseObsDockCommand(parseJson(await readBody(req)));
  if (!command) {
    end(res, 400);
    return;
  }
  onCommand?.(command);
  end(res, 204);
};

const openEvents = (res: ServerResponse) => {
  res.writeHead(200, {
    ...HEADERS,
    Connection: 'keep-alive',
    'Content-Type': 'text/event-stream',
  });
  res.write(': connected\n\n');
};

const handleJwconfEvents = (res: ServerResponse) => {
  openEvents(res);
  jwconfClients.add(res);
  if (latestJwconf) sendState(res, latestJwconf);
  onJwconfShown?.(true);
  res.on('close', () => {
    jwconfClients.delete(res);
    if (!jwconfClients.size) onJwconfShown?.(false);
  });
};

const handleEvents = (res: ServerResponse) => {
  openEvents(res);
  clients.add(res);
  if (latestState) sendState(res, latestState);
  res.on('close', () => {
    clients.delete(res);
  });
};

const handleRequest = async (req: IncomingMessage, res: ServerResponse) => {
  if (!isAllowedHost(req.headers.host)) {
    end(res, 421);
    return;
  }
  const path = (req.url ?? '/').split('?')[0] ?? '/';
  const [, token = '', file] = path.split('/');
  if (!isServerToken(token)) {
    end(res, 404);
    return;
  }
  if (file === undefined) {
    // The page's own files are next to it: it needs the final slash.
    res.writeHead(302, { ...HEADERS, Location: `/${serverToken}/` }).end();
    return;
  }
  if (file === 'command') {
    if (req.method === 'POST') await handleCommand(req, res);
    else end(res, 405);
    return;
  }
  if (req.method !== 'GET') {
    end(res, 405);
    return;
  }
  const sendFile = (type: string, body: string) => {
    res
      .writeHead(200, { ...HEADERS, 'Content-Type': `${type}; charset=utf-8` })
      .end(body);
  };
  switch (file) {
    case '':
      sendFile('text/html', DOCK_HTML);
      return;
    case 'dock.css':
      sendFile('text/css', DOCK_CSS);
      return;
    case 'dock.js':
      sendFile('text/javascript', DOCK_JS);
      return;
    case 'events':
      handleEvents(res);
      return;
    case 'jwconf':
      sendFile('text/html', JWCONF_HTML);
      return;
    case 'jwconf-events':
      handleJwconfEvents(res);
      return;
    case 'jwconf.css':
      sendFile('text/css', JWCONF_CSS);
      return;
    case 'jwconf.js':
      sendFile('text/javascript', JWCONF_JS);
      return;
    default:
      end(res, 404);
  }
};

const pingClients = () => {
  for (const client of [...clients, ...jwconfClients]) {
    client.write(': ping\n\n');
  }
};

/**
 * Sends the dock what to show.
 * @param state The state, from the renderer
 */
export const updateObsDock = (state: unknown) => {
  if (!state || typeof state !== 'object') return;
  latestState = state as ObsDockState;
  for (const client of clients) sendState(client, latestState);
};

/**
 * Sends the dock how loud OBS's sound is. Not kept: a new one follows soon.
 * @param level The loudest source, from the renderer
 */
export const updateObsDockLevel = (level: unknown) => {
  const message = `event: level\ndata: ${JSON.stringify(level ?? null)}\n\n`;
  for (const client of clients) client.write(message);
};

/**
 * Sends the JWConf dock who's connected.
 * @param state What to show, null when the dock is off
 */
export const updateJwconfDock = (state: JwconfDockState | null) => {
  latestJwconf = state;
  if (!state) return;
  for (const client of jwconfClients) sendState(client, state);
};

export const stopObsDock = () => {
  clearInterval(keepaliveTimer);
  keepaliveTimer = undefined;
  for (const client of [...clients, ...jwconfClients]) client.end();
  clients.clear();
  jwconfClients.clear();
  if (server) {
    server.close();
    log('[obsDock] Stopped', 'obs', 'log');
  }
  server = null;
  serverPort = 0;
  serverToken = '';
};

/**
 * Serves the dock, in place of any it served before.
 * @param port The port
 * @param token The secret in its address
 * @returns Whether it runs, or why not
 */
export const startObsDock = (
  port: unknown,
  token: unknown,
): Promise<ObsDockStatus> => {
  stopObsDock();
  if (
    typeof port !== 'number' ||
    !Number.isInteger(port) ||
    port < MIN_PORT ||
    port > MAX_PORT ||
    typeof token !== 'string' ||
    !TOKEN_PATTERN.test(token)
  ) {
    return Promise.resolve({ error: 'start-failed', running: false });
  }

  return new Promise((resolve) => {
    const httpServer = createServer((req, res) => {
      handleRequest(req, res).catch((error: unknown) => {
        captureElectronError(error, {
          contexts: { fn: { name: 'obsDockRequest' } },
        });
        if (!res.headersSent) res.writeHead(500);
        res.end();
      });
    });
    server = httpServer;
    serverPort = port;
    serverToken = token;
    httpServer.once('error', (error: NodeJS.ErrnoException) => {
      log('[obsDock] Could not start', 'obs', 'error', error);
      if (server === httpServer) stopObsDock();
      resolve({
        error: error.code === 'EADDRINUSE' ? 'port-in-use' : 'start-failed',
        running: false,
      });
    });
    httpServer.listen(port, HOST, () => {
      if (server !== httpServer) {
        httpServer.close();
        resolve({ error: 'start-failed', running: false });
        return;
      }
      keepaliveTimer = setInterval(pingClients, KEEPALIVE_MS);
      log('[obsDock] Listening', 'obs', 'log', { port });
      resolve({ running: true });
    });
  });
};
