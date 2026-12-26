import type {
  JwconfDockState,
  ObsDockState,
  ObsSceneWindowCommand,
} from 'src/types';

import { getHttpServer } from 'app/test/vitest/mocks/http';
import { http, passthrough } from 'msw';
import { createServer, request as httpRequest } from 'node:http';
import {
  parseObsDockCommand,
  setJwconfDockListener,
  setObsDockCommandListener,
  startObsDock,
  stopObsDock,
  updateJwconfDock,
  updateObsDock,
} from 'src-electron/main/obs-dock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('src-electron/main/utils', () => ({ captureElectronError: vi.fn() }));

const TOKEN = 'a'.repeat(32);

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      probe.close(() => resolve(port));
    });
  });

/** A raw request, for the headers fetch won't let a test set. */
const raw = (
  port: number,
  path: string,
  headers: Record<string, string> = {},
  body?: string,
) =>
  new Promise<{ body: string; status: number }>((resolve, reject) => {
    const req = httpRequest(
      { headers, host: '127.0.0.1', method: body ? 'POST' : 'GET', path, port },
      (res) => {
        let text = '';
        res.on('data', (chunk) => (text += String(chunk)));
        res.on('end', () =>
          resolve({ body: text, status: res.statusCode ?? 0 }),
        );
      },
    );
    req.on('error', reject);
    req.end(body);
  });

describe('parseObsDockCommand', () => {
  it('keeps only what a command may hold', () => {
    expect(
      parseObsDockCommand({ extra: 1, scene: 'Lectern', type: 'pick' }),
    ).toEqual({ scene: 'Lectern', type: 'pick' });
    expect(
      parseObsDockCommand({ part: 'gems', scenes: ['A'], type: 'set-part' }),
    ).toEqual({ part: 'gems', scenes: ['A'], type: 'set-part' });
    expect(
      parseObsDockCommand({
        part: 'gems',
        scene: '',
        type: 'set-part-transition',
      }),
    ).toEqual({ part: 'gems', scene: '', type: 'set-part-transition' });
    expect(
      parseObsDockCommand({
        active: false,
        output: 'streaming',
        type: 'set-output',
      }),
    ).toEqual({ active: false, output: 'streaming', type: 'set-output' });
  });

  it.each([
    null,
    'pick',
    {},
    { type: 'pick' },
    { scene: 4, type: 'pick' },
    { type: 'collapse' },
    { part: 'gems', scenes: 'A', type: 'set-part' },
    { part: 'gems', scenes: [1], type: 'set-part' },
    { count: 1.5, section: 'ayfm', type: 'set-part-count' },
    { count: 2, section: 'tgw', type: 'set-part-count' },
    { type: 'set-chairman' },
    { active: true, output: 'virtualcam', type: 'set-output' },
    { output: 'recording', type: 'set-output' },
    { type: 'set-transition' },
    { type: 'toggle-recording' },
  ])('refuses %j', (value) => {
    expect(parseObsDockCommand(value)).toBeNull();
  });
});

describe('OBS dock server', () => {
  const onCommand = vi.fn<(command: ObsSceneWindowCommand) => void>();
  let port = 0;

  beforeEach(async () => {
    getHttpServer()?.use(http.all('http://127.0.0.1:*', () => passthrough()));
    onCommand.mockClear();
    setObsDockCommandListener(onCommand);
    port = await freePort();
    await startObsDock(port, TOKEN);
  });

  afterEach(() => {
    stopObsDock();
  });

  it('serves the page only at the address with the secret', async () => {
    expect((await raw(port, `/${TOKEN}/`)).body).toContain('dock.js');
    expect((await raw(port, `/${TOKEN}/dock.js`)).status).toBe(200);
    expect((await raw(port, `/${TOKEN}`)).status).toBe(302);
    expect((await raw(port, '/')).status).toBe(404);
    expect((await raw(port, `/${'b'.repeat(32)}/`)).status).toBe(404);
  });

  it('turns away another host name', async () => {
    const { status } = await raw(port, `/${TOKEN}/`, { Host: 'evil.test' });
    expect(status).toBe(421);
  });

  it('passes a pick on, but not from another website', async () => {
    const pick = JSON.stringify({ scene: 'Lectern', type: 'pick' });
    const path = `/${TOKEN}/command`;
    expect(
      (await raw(port, path, { Origin: 'https://evil.test' }, pick)).status,
    ).toBe(403);
    expect((await raw(port, '/nope/command', {}, pick)).status).toBe(404);
    expect((await raw(port, path, {}, 'not json')).status).toBe(400);
    expect(onCommand).not.toHaveBeenCalled();

    const Origin = `http://127.0.0.1:${port}`;
    expect((await raw(port, path, { Origin }, pick)).status).toBe(204);
    expect(onCommand).toHaveBeenCalledExactlyOnceWith({
      scene: 'Lectern',
      type: 'pick',
    });
  });

  it('sends the state at once, and again when it changes', async () => {
    updateObsDock({ live: 'One' } as ObsDockState);
    const text = await new Promise<string>((resolve, reject) => {
      let received = '';
      const req = httpRequest(
        { host: '127.0.0.1', path: `/${TOKEN}/events`, port },
        (res) => {
          res.on('data', (chunk) => {
            received += String(chunk);
            if (received.includes('One') && !received.includes('Two')) {
              updateObsDock({ live: 'Two' } as ObsDockState);
            }
            if (received.includes('Two')) {
              resolve(received);
              req.destroy();
            }
          });
        },
      );
      req.on('error', reject);
      req.end();
    });
    expect(text).toContain('data: {"live":"One"}\n\n');
  });

  it('serves the JWConf dock, and says when OBS shows it', async () => {
    const shown = vi.fn();
    setJwconfDockListener(shown);
    updateJwconfDock({ status: 'connecting' } as JwconfDockState);
    expect((await raw(port, `/${TOKEN}/jwconf`)).body).toContain('jwconf.js');
    expect((await raw(port, `/${TOKEN}/jwconf.js`)).status).toBe(200);
    expect((await raw(port, `/${TOKEN}/jwconf.css`)).status).toBe(200);
    expect((await raw(port, '/wrong/jwconf')).status).toBe(404);
    expect(shown).not.toHaveBeenCalled();
    await new Promise<void>((resolve, reject) => {
      const req = httpRequest(
        { host: '127.0.0.1', path: `/${TOKEN}/jwconf-events`, port },
        (res) => {
          res.on('data', (chunk) => {
            if (!String(chunk).includes('connecting')) return;
            expect(shown).toHaveBeenLastCalledWith(true);
            req.destroy();
            resolve();
          });
        },
      );
      req.on('error', reject);
      req.end();
    });
    await vi.waitFor(() => expect(shown).toHaveBeenLastCalledWith(false));
    updateJwconfDock(null);
    setJwconfDockListener(undefined);
  });

  it('says when the port is in use or an option is not valid', async () => {
    stopObsDock();
    const other = createServer();
    await new Promise<void>((resolve) => {
      other.listen(port, '127.0.0.1', () => resolve());
    });
    expect(await startObsDock(port, TOKEN)).toEqual({
      error: 'port-in-use',
      running: false,
    });
    other.close();
    expect((await startObsDock(80, TOKEN)).running).toBe(false);
    expect((await startObsDock(port, 'short')).running).toBe(false);
  });
});
