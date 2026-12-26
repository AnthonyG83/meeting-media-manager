import type { JwconfConfig, JwconfDockState } from 'src/types';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { dock, FakeWindow, mainWindow, page, windows } = vi.hoisted(() => {
  const page = {
    scripts: [] as string[],
    state: null as unknown,
    url: 'https://admin.jwconf.com/video_obs.php',
  };
  const windows: InstanceType<typeof FakeWindow>[] = [];
  class FakeWindow {
    destroyed = false;
    webContents = {
      executeJavaScript: async (script: string) => {
        page.scripts.push(script);
        return script.includes('login(') ? undefined : page.state;
      },
      getURL: () => page.url,
      on: () => undefined,
      setAudioMuted: () => undefined,
      setWindowOpenHandler: () => undefined,
    };
    constructor(public options: { show: boolean }) {
      windows.push(this);
    }
    destroy() {
      this.destroyed = true;
    }
    isDestroyed() {
      return this.destroyed;
    }
    async loadURL() {
      await Promise.resolve();
    }
  }
  const dock = {
    shown: undefined as ((shown: boolean) => void) | undefined,
    states: [] as unknown[],
  };
  const mainWindow = {
    closed: undefined as (() => void) | undefined,
    once: (_event: string, listener: () => void) => {
      mainWindow.closed = listener;
    },
  };
  return { dock, FakeWindow, mainWindow, page, windows };
});

vi.mock('electron', () => ({
  BrowserWindow: FakeWindow,
  session: {
    fromPartition: () => ({ setPermissionRequestHandler: () => undefined }),
  },
}));
vi.mock('src-electron/main/utils', () => ({ captureElectronError: vi.fn() }));
vi.mock('src-electron/main/window/window-main', () => ({
  mainWindowInfo: { mainWindow },
}));
vi.mock('src-electron/main/obs-dock', () => ({
  setJwconfDockListener: (listener: typeof dock.shown) => {
    dock.shown = listener;
  },
  updateJwconfDock: (state: unknown) => dock.states.push(state),
}));

const { parseJwconfState, setJwconf } =
  await import('src-electron/main/jwconf');

const account: JwconfConfig = {
  password: 'pa"ss\\word',
  texts: {} as JwconfConfig['texts'],
  user: 'hall',
};
const signedIn = {
  count: 3,
  isLoggedIn: true,
  viewers: [
    { count: '2', device: 'iPad', name: 'Zoe', start: '7:02 PM' },
    { count: 1, device: 'Phone', name: 'Adam', start: '7:05 PM' },
  ],
};
const last = () => dock.states.at(-1) as JwconfDockState | null;
const logins = () => page.scripts.filter((script) => script.includes('login('));
const openWindows = () => windows.filter((window) => !window.destroyed);

describe('jwconf', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    page.state = signedIn;
    page.url = 'https://admin.jwconf.com/video_obs.php';
    page.scripts = [];
    windows.length = 0;
    dock.states = [];
  });

  afterEach(async () => {
    setJwconf(null);
    dock.shown?.(false);
    await vi.advanceTimersByTimeAsync(60_000);
    vi.useRealTimers();
  });

  it('keeps only what the dock shows, by name', () => {
    expect(parseJwconfState({ ...signedIn, secret: 1 })).toEqual({
      count: 3,
      status: 'connected',
      viewers: [
        { count: 1, device: 'Phone', name: 'Adam', start: '7:05 PM' },
        { count: 2, device: 'iPad', name: 'Zoe', start: '7:02 PM' },
      ],
    });
    expect(parseJwconfState(null).status).toBe('offline');
    expect(parseJwconfState({ isLoading: true }).status).toBe('connecting');
    expect(
      parseJwconfState({ isLoggedIn: true, viewers: [null] }).viewers,
    ).toEqual([{ count: 0, device: '', name: '', start: '' }]);
  });

  it('signs in only while the dock is shown', async () => {
    setJwconf(account);
    await vi.advanceTimersByTimeAsync(100);
    expect(windows).toHaveLength(0);

    dock.shown?.(true);
    await vi.advanceTimersByTimeAsync(100);
    expect(openWindows()).toHaveLength(1);
    expect(windows[0]?.options.show).toBe(false);
    expect(logins()).toEqual(['void login("hall","pa\\"ss\\\\word")']);
    expect(last()?.status).toBe('connected');

    page.state = { ...signedIn, count: 9 };
    await vi.advanceTimersByTimeAsync(2100);
    expect(last()?.count).toBe(9);
    expect(logins()).toHaveLength(1);

    dock.shown?.(false);
    await vi.advanceTimersByTimeAsync(31_000);
    expect(openWindows()).toHaveLength(0);
  });

  it('never gives the password to another page', async () => {
    page.url = 'https://example.com/video_obs.php';
    setJwconf(account);
    dock.shown?.(true);
    await vi.advanceTimersByTimeAsync(100);
    expect(page.scripts).toEqual([]);
    expect(last()?.status).toBe('offline');
  });

  it('does not try a refused password again', async () => {
    page.state = { isBadAccount: true };
    setJwconf(account);
    dock.shown?.(true);
    await vi.advanceTimersByTimeAsync(300_000);
    setJwconf({ ...account });
    await vi.advanceTimersByTimeAsync(300_000);
    expect(logins()).toHaveLength(1);
    expect(last()?.status).toBe('badAccount');

    page.state = signedIn;
    setJwconf({ ...account, password: 'other' });
    await vi.advanceTimersByTimeAsync(100);
    expect(last()?.status).toBe('connected');
  });

  it('opens the page again when JWConf fails for a while', async () => {
    page.state = { isServerFail: true };
    setJwconf(account);
    dock.shown?.(true);
    await vi.advanceTimersByTimeAsync(50_000);
    expect(windows).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(50_000);
    expect(windows).toHaveLength(2);
    page.state = signedIn;
    await vi.advanceTimersByTimeAsync(3000);
    expect(last()?.status).toBe('connected');
  });

  it('asks for an account, and closes with M3', async () => {
    setJwconf({ ...account, password: '' });
    dock.shown?.(true);
    await vi.advanceTimersByTimeAsync(100);
    expect(windows).toHaveLength(0);
    expect(last()?.status).toBe('noAccount');

    setJwconf(account);
    await vi.advanceTimersByTimeAsync(100);
    expect(openWindows()).toHaveLength(1);
    mainWindow.closed?.();
    expect(openWindows()).toHaveLength(0);
    expect(last()).toBeNull();
  });
});
