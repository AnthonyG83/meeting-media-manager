import type {
  ObsDockState,
  ObsSceneWindowCommand,
  ObsSceneWindowState,
} from 'src/types';

import { watchImmediate } from '@vueuse/core';
import { storeToRefs } from 'pinia';
import { MW_MEETING_SECTIONS, WE_MEETING_SECTIONS } from 'src/constants/media';
import { errorCatcher } from 'src/helpers/error-catcher';
import { createTemporaryNotification } from 'src/helpers/notifications';
import { getObsDockPort, newObsDockToken } from 'src/utils/obs-dock';
import { useAppSettingsStore } from 'stores/app-settings';
import { useCurrentStateStore } from 'stores/current-state';
import { computed, onBeforeUnmount, type Ref } from 'vue';
import { useI18n } from 'vue-i18n';

interface Options {
  onCommand: (command: ObsSceneWindowCommand) => void;
  /** What the scene window shows: the dock shows the same. */
  state: Ref<ObsSceneWindowState>;
}

/**
 * Serves the OBS dock (see src-electron/main/obs-dock.ts) while it's on,
 * sends it what to show, and carries out what's picked there. Keeps the
 * scenes chosen for each meeting section. Used once, by the main window's
 * OBS popup, which owns the scene switching.
 * @param options What to show, and what to do on a request
 */
export function useObsDock({ onCommand, state }: Options) {
  const { t } = useI18n();
  const { currentCongregation, currentSettings, selectedDayMeetingType } =
    storeToRefs(useCurrentStateStore());
  const { obsDockToken, obsSceneGroups } = storeToRefs(useAppSettingsStore());

  const port = computed(() => getObsDockPort(currentSettings.value));

  const groups = computed(
    () => obsSceneGroups.value[currentCongregation.value] ?? {},
  );

  // The selected day's sections; all of them on a day without a meeting, so
  // they can be set up ahead.
  const sectionIds = computed(() => {
    if (selectedDayMeetingType.value === 'we') return WE_MEETING_SECTIONS;
    if (selectedDayMeetingType.value === 'mw') return MW_MEETING_SECTIONS;
    return [...MW_MEETING_SECTIONS, ...WE_MEETING_SECTIONS];
  });

  const dockState = computed<ObsDockState>(() => {
    const { question, scenes } = state.value;
    const known = new Set(scenes.map(({ id }) => id));
    return {
      ...state.value,
      question: question && {
        scene: question.scene,
        text: t('obs-skip-stage-for-prayer-explain', { scene: question.scene }),
        use: t('obs-use-scene', { scene: question.scene }),
      },
      sections: sectionIds.value.map((id) => ({
        id,
        label: t(id),
        scenes: (groups.value[id] ?? []).filter((scene) => known.has(scene)),
      })),
      text: {
        all: t('obs-dock-all'),
        choose: t('obs-dock-choose'),
        done: t('obs-dock-done'),
        empty: t('obs-dock-empty'),
        keepStage: t('obs-keep-stage'),
        live: t('obs-live'),
        next: t('obs-after-media'),
        notConnected: t('obs-not-connected'),
        notConnectedExplain: t('obs-not-connected-explain'),
        offline: t('obs-dock-offline'),
        questionTitle: t('obs-skip-stage-for-prayer'),
        reconnect: t('obs-reconnect'),
        startRecording: t('start-recording'),
        stopRecording: t('stop-recording'),
      },
    };
  });

  const setSection = (section: string, scenes: string[]) => {
    const known = new Set(state.value.scenes.map(({ id }) => id));
    // Scenes OBS doesn't have right now (another scene collection) stay.
    const hidden = (groups.value[section] ?? []).filter(
      (scene) => !known.has(scene),
    );
    obsSceneGroups.value = {
      ...obsSceneGroups.value,
      [currentCongregation.value]: {
        ...groups.value,
        [section]: [
          ...new Set([...scenes.filter((s) => known.has(s)), ...hidden]),
        ],
      },
    };
  };

  const start = async (wantedPort: number) => {
    try {
      obsDockToken.value ||= newObsDockToken();
      const status = await globalThis.electronApi.startObsDock(
        wantedPort,
        obsDockToken.value,
      );
      if (status.running || port.value !== wantedPort) return;
      createTemporaryNotification({
        group: 'obs-dock',
        icon: 'mmm-error',
        message: t(
          status.error === 'port-in-use'
            ? 'obs-dock-port-in-use'
            : 'obs-dock-start-failed',
        ),
        type: 'negative',
      });
    } catch (error) {
      errorCatcher(error, { contexts: { fn: { name: 'startObsDock' } } });
    }
  };

  const removeListener = globalThis.electronApi.onObsDockCommand((command) => {
    if (command.type === 'set-section') {
      if (sectionIds.value.some((id) => id === command.section)) {
        setSection(command.section, command.scenes);
      }
      return;
    }
    onCommand(command);
  });
  onBeforeUnmount(() => {
    removeListener();
    if (port.value !== null) globalThis.electronApi.stopObsDock();
  });

  watchImmediate(port, (newPort, oldPort) => {
    if (newPort !== null) void start(newPort);
    else if (oldPort) globalThis.electronApi.stopObsDock();
  });

  watchImmediate(
    [dockState, port],
    () => {
      if (port.value === null) return;
      // IPC can't copy Vue's proxies.
      globalThis.electronApi.updateObsDock(
        JSON.parse(JSON.stringify(dockState.value)) as ObsDockState,
      );
    },
    { deep: true },
  );
}
