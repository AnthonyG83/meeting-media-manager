import { app } from 'electron';

/**
 * Has M³ start again once it has quit. Quit it right after this.
 *
 * The portable build has to start again from the file the user opened, not
 * from its running copy: that one is unpacked in a temporary folder, which is
 * deleted as soon as M³ quits, so nothing would come back.
 */
export function relaunchAfterQuit() {
  const portableFile = process.env.PORTABLE_EXECUTABLE_FILE;
  if (portableFile) {
    app.relaunch({ args: process.argv.slice(1), execPath: portableFile });
  } else {
    app.relaunch();
  }
}
