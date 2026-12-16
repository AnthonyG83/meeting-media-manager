import type { OBSWebSocketError } from 'obs-websocket-js';
import type {
  ObsConnectionState,
  ObsMediaTransition,
  ObsSceneType,
} from 'src/types';
import type { JsonObject } from 'type-fest';

import { defineStore } from 'pinia';
import { errorCatcher } from 'src/helpers/error-catcher';
import { isUUID } from 'src/utils/general';

interface Store {
  currentScene: string;
  currentSceneType: ObsSceneType;
  /** The transition the media now showing came up with, to hide it too. */
  mediaTransition: null | ObsMediaTransition;
  obsConnectionState: ObsConnectionState;
  obsMessage: string;
  obsSceneListError: boolean;
  previousScene: string;
  /**
   * The program scene live before the media now showing came up. Going back
   * to that same shot uses the media's quick transition, since the camera
   * hasn't moved; any other shot uses OBS's own.
   */
  sceneBeforeMedia: string;
  scenes: JsonObject[];
  /**
   * The media showing is the meeting's first or last song: when it ends,
   * M³ goes back to the camera scene for the prayer (obsStageAfterFirstLastSong).
   */
  stageForPrayer: boolean;
  /** The operator picked another scene for after that song, when warned. */
  stageForPrayerSkipped: boolean;
}

export const useObsStateStore = defineStore('obs-state', {
  actions: {
    obsCloseHandler() {
      this.obsConnectionState = 'disconnected';
      this.obsMessage = 'obs.disconnected';
    },
    obsErrorHandler(err: OBSWebSocketError) {
      this.obsMessage = 'obs.error';
      if (err?.code && ![-1, 1001, 1006, 4009].includes(err.code))
        errorCatcher(err);
    },
    sceneExists(sceneToCheck?: string) {
      if (!this.scenes || !sceneToCheck) return false;
      const matchScene = isUUID(sceneToCheck)
        ? (scene: JsonObject) => scene.sceneUuid === sceneToCheck
        : (scene: JsonObject) => scene.sceneName === sceneToCheck;
      return this.scenes.some((element) => matchScene(element));
    },
  },
  getters: {},
  state: (): Store => {
    return {
      currentScene: '',
      currentSceneType: 'camera',
      mediaTransition: null,
      obsConnectionState: 'notConnected',
      obsMessage: '',
      obsSceneListError: false,
      previousScene: '',
      sceneBeforeMedia: '',
      scenes: [],
      stageForPrayer: false,
      stageForPrayerSkipped: false,
    };
  },
});
