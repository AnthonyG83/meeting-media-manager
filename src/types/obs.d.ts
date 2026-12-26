/** The loudest audio source in OBS now, for the dock's volume meter. */
/** The JWConf account, and what the JWConf dock says. */
export interface JwconfConfig {
  password: string;
  texts: JwconfTexts;
  user: string;
}
/** What the JWConf dock shows. */
export interface JwconfDockState {
  /** How many are attending, on all connections together. */
  count: number;
  status: JwconfStatus;
  texts: JwconfTexts;
  viewers: JwconfViewer[];
}

export type JwconfStatus =
  'badAccount' | 'connected' | 'connecting' | 'noAccount' | 'offline';

export type JwconfTexts = Record<
  | 'attending'
  | 'callers'
  | 'empty'
  | 'waiting'
  | Exclude<JwconfStatus, 'connected'>
  | keyof JwconfViewer,
  string
>;

/** A connection to the meeting. */
export interface JwconfViewer {
  /** How many are attending there. */
  count: number;
  device: string;
  name: string;
  /** Since when, as JWConf writes it. */
  start: string;
}

export type ObsConnectionState =
  'connected' | 'connecting' | 'disconnected' | 'notConnected';

export interface ObsDockLevel {
  /** From -60 to 0. */
  db: number;
  name: string;
}

/** One part of the meeting in the OBS dock's shot plan. */
export interface ObsDockPart {
  /**
   * The scene after a song: the stage after the first and last one, the
   * chairman after the middle one. '' for the other parts.
   */
  after: string;
  /** The chairman's scene after the transition, '' for none. */
  chairman: string;
  id: string;
  label: string;
  /** The chairman's scene it opens with, '' for none. */
  lead: string;
  /** The section it's in, for the heading over its first part. */
  section: null | string;
  /** The scenes chosen for it, in order, those OBS lacks now included. */
  shots: string[];
  /**
   * The scene between this part and the next one: '' for none, null where
   * there never is one: after the opening song and prayer, and the last part.
   */
  transition: null | string;
}

/** What the OBS dock shows: the scene window's state, with its texts. */
export type ObsDockState = Omit<ObsSceneWindowState, 'question'> & {
  /** The selected meeting's chairman, '' for none. */
  chairman: string;
  /** Whether OBS records and streams. */
  outputs: Record<ObsOutput, ObsOutputState>;
  /** The selected meeting's parts, none on a day without a meeting. */
  parts: ObsDockPart[];
  question: null | { scene: string; text: string; use: string };
  /** The sections whose number of parts changes from week to week. */
  sections: Record<string, { count?: number; label: string; max?: number }>;
  /** The song playing now, as a part's id. */
  song: null | string;
  text: Record<string, string>;
  /** The usual scene between parts, '' for none. */
  transition: string;
};

export interface ObsDockStatus {
  error?: 'port-in-use' | 'start-failed';
  running: boolean;
}

/** The transition M³ uses to show or hide media (obsMediaTransitions). */
export type ObsMediaTransition = 'cut' | 'fade';

export type ObsOutput = 'recording' | 'streaming';

export interface ObsOutputState {
  /** Starting or stopping. */
  busy: boolean;
  /** When it started, null while it's off. */
  startedAt: null | number;
}

export type ObsSceneType = 'camera' | 'media';

/** A request from the scene window or the OBS dock, for the main window. */
export type ObsSceneWindowCommand =
  | { active: boolean; output: ObsOutput; type: 'set-output' }
  | { count: number; section: 'ayfm' | 'lac'; type: 'set-part-count' }
  | { part: string; scene: null | string; type: 'set-part-transition' }
  | { part: string; scenes: string[]; type: 'set-part' }
  | { scene: string; type: 'pick' }
  | { scene: string; type: 'set-chairman' }
  | { scene: string; type: 'set-transition' }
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

/** The scenes planned for the parts of a profile's meetings. */
export interface ObsShotPlan {
  /** The chairman's scene, for each meeting. */
  chairman: { mw?: string; we?: string };
  parts: Record<string, string[]>;
  /** The usual scene between parts, '' for none. The stage if not chosen. */
  transition?: string;
  /** The parts followed by another scene than that one, '' for none. */
  transitions: Record<string, string>;
}
