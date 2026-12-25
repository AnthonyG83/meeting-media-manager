export type ObsConnectionState =
  'connected' | 'connecting' | 'disconnected' | 'notConnected';
/** What the OBS dock shows: the scene window's state, with its texts. */
export type ObsDockState = Omit<ObsSceneWindowState, 'question'> & {
  question: null | { scene: string; text: string; use: string };
  /** The selected meeting's sections, with the scenes chosen for each. */
  sections: { id: string; label: string; scenes: string[] }[];
  text: Record<string, string>;
};
export interface ObsDockStatus {
  error?: 'port-in-use' | 'start-failed';
  running: boolean;
}

/** The transition M³ uses to show or hide media (obsMediaTransitions). */
export type ObsMediaTransition = 'cut' | 'fade';

export type ObsSceneType = 'camera' | 'media';

/** A request from the scene window or the OBS dock, for the main window. */
export type ObsSceneWindowCommand =
  | { scene: string; type: 'pick' }
  | { scenes: string[]; section: string; type: 'set-section' }
  | { type: 'collapse' }
  | { type: 'keep-stage' }
  | { type: 'ready' }
  | { type: 'reconnect' }
  | { type: 'skip-stage' }
  | { type: 'toggle-recording' };

/**
 * The scene window (obsSceneWindow): closed (setting off), hidden (collapsed
 * to the action island) or shown.
 */
export type ObsSceneWindowMode = 'closed' | 'hidden' | 'shown';

export interface ObsSceneWindowScene {
  /** The scene's name or UUID, as M³'s settings refer to it. */
  id: string;
  /** Which of M³'s scenes it is, for its icon; null for the others. */
  kind: 'camera' | 'image' | 'media' | null;
  label: string;
  /** Configured in M³ but not found in OBS Studio. */
  missing: boolean;
}

/** What the scene window shows, sent by the main window. */
export interface ObsSceneWindowState {
  /** The scene button shown as active (OBS's scene, or the one coming up). */
  activeSceneId: null | string;
  connection: ObsConnectionState;
  /** M³'s dark mode, so both windows look alike. */
  dark: boolean;
  hideIcons: boolean;
  /** The scene OBS shows now, media included, as M³ names it. */
  live: null | string;
  /** M³'s language, for the window's own texts. */
  locale: string;
  /** While media is showing: the scene that comes up when it ends. */
  next: null | {
    label: string;
    sceneId: string;
  };
  /**
   * A scene picked here during the meeting's first or last song would replace
   * the camera scene for the prayer: asks first.
   */
  question: null | { scene: string };
  /** Null when M³'s recording controls are off. */
  recording: null | { active: boolean; pending: boolean };
  scenes: ObsSceneWindowScene[];
}
