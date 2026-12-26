import { relaunchAfterQuit } from 'src-electron/main/relaunch';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { relaunch } = vi.hoisted(() => ({ relaunch: vi.fn() }));
vi.mock('electron', () => ({ app: { relaunch } }));

afterEach(() => {
  vi.unstubAllEnvs();
  relaunch.mockClear();
});

describe('relaunchAfterQuit', () => {
  it('starts the installed app again as it is', () => {
    vi.stubEnv('PORTABLE_EXECUTABLE_FILE', undefined);
    relaunchAfterQuit();
    expect(relaunch).toHaveBeenCalledExactlyOnceWith();
  });

  it('starts the portable build from the file the user opened', () => {
    vi.stubEnv('PORTABLE_EXECUTABLE_FILE', String.raw`D:\M3\portable.exe`);
    relaunchAfterQuit();
    expect(relaunch).toHaveBeenCalledExactlyOnceWith({
      args: process.argv.slice(1),
      execPath: String.raw`D:\M3\portable.exe`,
    });
  });
});
