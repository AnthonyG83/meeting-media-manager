import type { SettingsValues } from 'src/types';

const MIN_PORT = 1024;
const MAX_PORT = 65_535;

/**
 * The port the OBS dock is served on.
 * @param settings The profile's settings
 * @returns The port, or null when the dock is off or its port isn't valid
 */
export const getObsDockPort = (
  settings: null | SettingsValues | undefined,
): null | number => {
  if (!settings?.obsEnable || !settings.obsDock) return null;
  const port = Number(settings.obsDockPort);
  const valid = Number.isInteger(port) && port >= MIN_PORT && port <= MAX_PORT;
  return valid ? port : null;
};

/**
 * The secret in the dock's address (see src-electron/main/obs-dock.ts).
 * @returns A new one
 */
export const newObsDockToken = () =>
  globalThis.crypto.randomUUID().replaceAll('-', '');

/** The dock's address, for OBS Studio's Custom Browser Docks. */
export const getObsDockUrl = (port: number, token: string) =>
  `http://127.0.0.1:${port}/${token}/`;
