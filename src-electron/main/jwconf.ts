import type {
  JwconfConfig,
  JwconfDockState,
  JwconfStatus,
  JwconfViewer,
} from 'src/types';

import { BrowserWindow, session } from 'electron';
import {
  setJwconfDockListener,
  updateJwconfDock,
} from 'src-electron/main/obs-dock';
import { captureElectronError } from 'src-electron/main/utils';
import { mainWindowInfo } from 'src-electron/main/window/window-main';
import { log } from 'src/shared/vanilla';

// Who's connected to the meeting through JWConf, for the JWConf dock.
//
// JWConf has a page made for OBS, which its own streaming program shows after
// signing in with the page's login() function. M3 does the same in a hidden
// window, and reads the list the page keeps in its `state` variable. The page
// itself keeps the list up to date. Nothing is changed at JWConf.
//
// The window is only open while OBS shows the dock. It has a session of its
// own, kept in memory: no sign-in is left on the computer.

const PAGE_URL = 'https://admin.jwconf.com/video_obs.php';
const PARTITION = 'jwconf';
const READ_MS = 2000;
// How long the page gets to load or to get over a failure by itself.
const PATIENCE_MS = 60_000;
const RETRY_MS = 30_000;
// OBS reloads a dock now and then: that's no reason to sign in again.
const LINGER_MS = 30_000;
const MAX_VIEWERS = 1000;
const MAX_TEXT = 200;

const READ_STATE = `(() => {
  const s = globalThis.state;
  if (!s || typeof s !== 'object') return null;
  return {
    count: s.count,
    isBadAccount: s.isBadAccount,
    isLoggedIn: s.isLoggedIn,
    isNoAccount: s.isNoAccount,
    isServerFail: s.isServerFail,
    viewers: Array.from(s.viewers ?? [], (v) => ({
      count: v?.count, device: v?.device, name: v?.name, start: v?.start,
    })),
  };
})()`;

let config: JwconfConfig | null = null;
let isShown = false;
let win: BrowserWindow | null = null;
let watchedWindow: BrowserWindow | null = null;
let troubleSince = 0;
let readTimer: ReturnType<typeof setTimeout> | undefined;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let lingerTimer: ReturnType<typeof setTimeout> | undefined;

const toText = (value: unknown) =>
  typeof value === 'string' || typeof value === 'number'
    ? String(value).trim().slice(0, MAX_TEXT)
    : '';

const toCount = (value: unknown) => {
  const count = Number(value);
  return Number.isFinite(count) && count > 0 ? Math.round(count) : 0;
};

/**
 * What JWConf's page knows, with only what the dock shows.
 * @param value The page's state
 * @returns The status, and who's connected
 */
export const parseJwconfState = (
  value: unknown,
): Pick<JwconfDockState, 'count' | 'status' | 'viewers'> => {
  const none = (status: JwconfStatus) => ({ count: 0, status, viewers: [] });
  if (!value || typeof value !== 'object') return none('offline');
  const page = value as Record<string, unknown>;
  if (page['isBadAccount'] || page['isNoAccount']) return none('badAccount');
  if (page['isServerFail']) return none('offline');
  if (!page['isLoggedIn']) return none('connecting');
  const viewers = (Array.isArray(page['viewers']) ? page['viewers'] : [])
    .slice(0, MAX_VIEWERS)
    .map((viewer: Partial<Record<keyof JwconfViewer, unknown>>) => ({
      count: toCount(viewer?.count),
      device: toText(viewer?.device),
      name: toText(viewer?.name),
      start: toText(viewer?.start),
    }))
    .toSorted((a, b) => a.name.localeCompare(b.name));
  return { count: toCount(page['count']), status: 'connected', viewers };
};

const show = (state: Pick<JwconfDockState, 'count' | 'status' | 'viewers'>) => {
  updateJwconfDock(config && { ...state, texts: config.texts });
};

const showStatus = (status: JwconfStatus) =>
  show({ count: 0, status, viewers: [] });

const close = () => {
  clearTimeout(readTimer);
  clearTimeout(retryTimer);
  const closing = win;
  win = null;
  if (closing && !closing.isDestroyed()) closing.destroy();
};

const retryLater = () => {
  close();
  showStatus('offline');
  retryTimer = setTimeout(open, RETRY_MS);
};

const isJwconfPage = (window: BrowserWindow) => {
  const at = URL.parse(window.webContents.getURL());
  const wanted = new URL(PAGE_URL);
  return at?.origin === wanted.origin && at.pathname === wanted.pathname;
};

const read = async (window: BrowserWindow) => {
  const state = parseJwconfState(
    await window.webContents.executeJavaScript(READ_STATE),
  );
  if (window !== win) return;
  if (state.status === 'badAccount') {
    // Not tried again with the same details: that could block the account.
    close();
    show(state);
    return;
  }
  if (state.status === 'connected') {
    troubleSince = 0;
  } else {
    troubleSince ||= Date.now();
    if (Date.now() - troubleSince > PATIENCE_MS) {
      retryLater();
      return;
    }
  }
  show(state);
  readTimer = setTimeout(() => {
    read(window).catch(() => {
      if (window === win) retryLater();
    });
  }, READ_MS);
};

const signIn = async (window: BrowserWindow) => {
  await window.loadURL(PAGE_URL);
  if (window !== win || !config) return;
  // The password only ever goes to JWConf's own page.
  if (!isJwconfPage(window)) throw new Error('Not the JWConf page');
  const details = [config.user, config.password]
    .map((text) => JSON.stringify(text))
    .join(',');
  await window.webContents.executeJavaScript(`void login(${details})`);
  if (window === win) await read(window);
};

/**
 * Turns the JWConf dock on, off, or to another account.
 * @param value The account and the dock's texts, null to turn it off
 */
export function setJwconf(value: JwconfConfig | null) {
  const sameAccount =
    !!config &&
    !!value &&
    config.user === value.user &&
    config.password === value.password;
  config = value;
  // New texts show with the next list.
  if (sameAccount) return;
  // M3 only quits once all its windows are closed.
  const { mainWindow } = mainWindowInfo;
  if (value && mainWindow && mainWindow !== watchedWindow) {
    watchedWindow = mainWindow;
    mainWindow.once('closed', () => {
      watchedWindow = null;
      setJwconf(null);
    });
  }
  try {
    open();
    if (!value) updateJwconfDock(null);
  } catch (error) {
    captureElectronError(error, { contexts: { fn: { name: 'setJwconf' } } });
  }
}

function open() {
  close();
  if (!config || !isShown) return;
  if (!config.user || !config.password) {
    showStatus('noAccount');
    return;
  }
  showStatus('connecting');
  troubleSince = Date.now();
  session
    .fromPartition(PARTITION)
    .setPermissionRequestHandler((_contents, _permission, callback) =>
      callback(false),
    );
  const window = new BrowserWindow({
    height: 600,
    show: false,
    webPreferences: {
      // A hidden window's timers are slowed down by default, and the page
      // uses one to get the list.
      backgroundThrottling: false,
      contextIsolation: true,
      nodeIntegration: false,
      partition: PARTITION,
      sandbox: true,
    },
    width: 800,
  });
  win = window;
  window.webContents.setAudioMuted(true);
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('render-process-gone', () => {
    if (window === win) retryLater();
  });
  signIn(window).catch((error: unknown) => {
    if (window !== win) return;
    // Only the kind of error: the text of one can quote what was run.
    log('JWConf could not be opened', 'obs', 'warn', {
      code: (error as undefined | { code?: unknown })?.code,
    });
    retryLater();
  });
}

setJwconfDockListener((shown) => {
  clearTimeout(lingerTimer);
  if (shown) {
    if (isShown) return;
    isShown = true;
    open();
    return;
  }
  lingerTimer = setTimeout(() => {
    isShown = false;
    close();
  }, LINGER_MS);
});
