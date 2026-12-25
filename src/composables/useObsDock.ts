import type {
  ObsDockState,
  ObsSceneWindowCommand,
  ObsSceneWindowState,
  ObsShotPlan,
} from 'src/types';

import { watchImmediate } from '@vueuse/core';
import { storeToRefs } from 'pinia';
import useTimer from 'src/composables/useTimer';
import { errorCatcher } from 'src/helpers/error-catcher';
import {
  defaultPartCounts,
  MAX_AYFM_PARTS,
  MAX_LAC_PARTS,
} from 'src/helpers/meeting-parts';
import { createTemporaryNotification } from 'src/helpers/notifications';
import {
  getShotPlanParts,
  newShotPlan,
  type ShotPlanPart,
} from 'src/helpers/obs-shot-plan';
import { formatZoomPartName } from 'src/helpers/zoom-part-steps';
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
 * scenes planned for each part of the meeting. Used once, by the main window's
 * OBS popup, which owns the scene switching.
 * @param options What to show, and what to do on a request
 */
export function useObsDock({ onCommand, state }: Options) {
  const { t } = useI18n();
  const { currentCongregation, currentSettings, selectedDateObject } =
    storeToRefs(useCurrentStateStore());
  const { obsDockToken, obsShotPlans } = storeToRefs(useAppSettingsStore());

  const port = computed(() => getObsDockPort(currentSettings.value));

  const plan = computed<ObsShotPlan>(
    () => obsShotPlans.value[currentCongregation.value] ?? newShotPlan(),
  );

  // The day's number of parts, as the meeting timer has it.
  const counts = computed(
    () => selectedDateObject.value?.timerPartCounts ?? defaultPartCounts,
  );

  const parts = computed(() =>
    getShotPlanParts(selectedDateObject.value?.date, counts.value),
  );

  const nameOf = ({ part, song }: ShotPlanPart) => {
    if (song === 'middle') return t('obs-dock-song');
    if (song === 'opening') return t('obs-dock-song-opening');
    if (song === 'closing') return t('obs-dock-song-closing');
    return formatZoomPartName(t, { part }, counts.value);
  };

  const dockState = computed<ObsDockState>(() => {
    const { question } = state.value;
    const { transition, transitions } = plan.value;
    return {
      ...state.value,
      parts: parts.value.map((item, index) => ({
        id: item.id,
        label: nameOf(item),
        section: item.section,
        shots: plan.value.parts[item.id] ?? [],
        transition:
          index === parts.value.length - 1
            ? null
            : (transitions[item.id] ?? transition),
      })),
      question: question && {
        scene: question.scene,
        text: t('obs-skip-stage-for-prayer-explain', { scene: question.scene }),
        use: t('obs-use-scene', { scene: question.scene }),
      },
      // The recording controls stay in M3.
      recording: null,
      sections: {
        ayfm: {
          count: counts.value.ayfm,
          label: t('ayfm'),
          max: MAX_AYFM_PARTS,
        },
        lac: { count: counts.value.lac, label: t('lac'), max: MAX_LAC_PARTS },
        tgw: { label: t('tgw') },
      },
      text: {
        addPart: t('obs-dock-add-part'),
        addShot: t('obs-dock-add-shot'),
        all: t('obs-dock-all'),
        arrange: t('obs-dock-arrange'),
        between: t('obs-dock-between'),
        close: t('close'),
        done: t('obs-dock-done'),
        howTo: t('obs-dock-arrange-explain'),
        keepStage: t('obs-keep-stage'),
        live: t('obs-live'),
        meeting: t('obs-dock-meeting'),
        next: t('obs-after-media'),
        nextShot: t('obs-dock-next-shot'),
        noMeeting: t('obs-dock-no-meeting'),
        notConnected: t('obs-not-connected'),
        notConnectedExplain: t('obs-not-connected-explain'),
        noTransition: t('obs-dock-no-transition'),
        offline: t('obs-dock-offline'),
        questionTitle: t('obs-skip-stage-for-prayer'),
        reconnect: t('obs-reconnect'),
        remove: t('obs-dock-remove-shot'),
        removePart: t('obs-dock-remove-part'),
        transition: t('obs-dock-transition'),
      },
      transition,
    };
  });

  const savePlan = (changes: Partial<ObsShotPlan>) => {
    obsShotPlans.value = {
      ...obsShotPlans.value,
      [currentCongregation.value]: { ...plan.value, ...changes },
    };
  };

  const isPart = (id: string) => parts.value.some((part) => part.id === id);

  /**
   * Carries out what's arranged in the dock.
   * @param command The command
   * @returns Whether it was such a command
   */
  const arrange = (command: ObsSceneWindowCommand) => {
    switch (command.type) {
      case 'set-part':
        if (isPart(command.part)) {
          savePlan({
            parts: { ...plan.value.parts, [command.part]: command.scenes },
          });
        }
        return true;
      case 'set-part-count': {
        // Kept with the day: the meeting timer lists the same parts.
        if (!selectedDateObject.value) return true;
        const { ayfmPartsCount, lacPartsCount } = useTimer();
        if (command.section === 'ayfm') ayfmPartsCount.value = command.count;
        else lacPartsCount.value = command.count;
        return true;
      }
      case 'set-part-transition': {
        if (!isPart(command.part)) return true;
        const transitions = Object.fromEntries(
          Object.entries(plan.value.transitions).filter(
            ([part]) => part !== command.part,
          ),
        );
        savePlan({
          transitions:
            command.scene === null
              ? transitions
              : { ...transitions, [command.part]: command.scene },
        });
        return true;
      }
      case 'set-transition':
        savePlan({ transition: command.scene });
        return true;
      default:
        return false;
    }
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
    if (!arrange(command)) onCommand(command);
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
