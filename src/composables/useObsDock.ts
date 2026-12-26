import type {
  JwconfConfig,
  ObsDockState,
  ObsSceneWindowCommand,
  ObsSceneWindowState,
  ObsShotPlan,
} from 'src/types';

import { watchImmediate } from '@vueuse/core';
import { storeToRefs } from 'pinia';
import { useObsOutputs } from 'src/composables/useObsOutputs';
import useTimer from 'src/composables/useTimer';
import { isMwMeetingDay, isWeMeetingDay } from 'src/helpers/date';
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
import {
  getWorkbookParts,
  type WorkbookParts,
} from 'src/helpers/workbook-parts';
import {
  formatZoomPartName,
  getZoomPartNumber,
} from 'src/helpers/zoom-part-steps';
import { getMeetingSong } from 'src/utils/media';
import { getObsDockPort, newObsDockToken } from 'src/utils/obs-dock';
import { useAppSettingsStore } from 'stores/app-settings';
import { useCurrentStateStore } from 'stores/current-state';
import { computed, onBeforeUnmount, ref, type Ref } from 'vue';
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
 * @returns What the scene switching needs from the plan
 */
export function useObsDock({ onCommand, state }: Options) {
  const { t } = useI18n();
  const {
    currentCongregation,
    currentSettings,
    mediaPlaying,
    online,
    selectedDateObject,
  } = storeToRefs(useCurrentStateStore());
  const { obsDockToken, obsShotPlans } = storeToRefs(useAppSettingsStore());

  const port = computed(() => getObsDockPort(currentSettings.value));

  const { outputs, setOutput } = useObsOutputs(
    computed(() => port.value !== null),
    (level) => globalThis.electronApi.updateObsDockLevel(level),
  );

  const plan = computed<ObsShotPlan>(
    () => obsShotPlans.value[currentCongregation.value] ?? newShotPlan(),
  );

  // The week's own parts, while the dock is on.
  const workbook = ref<null | WorkbookParts>(null);
  watchImmediate(
    () => {
      const date = selectedDateObject.value?.date;
      const wanted = port.value !== null && !!date && isMwMeetingDay(date);
      return [
        wanted ? +date : null,
        currentSettings.value?.lang,
        currentSettings.value?.langFallback,
        online.value,
      ] as const;
    },
    async ([day, lang, langFallback], _old, onCleanup) => {
      let stale = false;
      onCleanup(() => {
        stale = true;
      });
      workbook.value = null;
      if (day === null) return;
      const found = await getWorkbookParts(new Date(day), [lang, langFallback]);
      if (!stale) workbook.value = found;
    },
  );

  // The day's number of parts: as set in the meeting timer or the dock, else
  // as in the workbook.
  const counts = computed(
    () =>
      selectedDateObject.value?.timerPartCounts ??
      workbook.value?.counts ??
      defaultPartCounts,
  );

  const parts = computed(() =>
    getShotPlanParts(selectedDateObject.value?.date, counts.value),
  );

  const meeting = computed(() => {
    const date = selectedDateObject.value?.date;
    return date && isWeMeetingDay(date) ? 'we' : 'mw';
  });

  const nameOf = ({ part, song }: ShotPlanPart) => {
    if (song === 'middle') return t('obs-dock-song');
    if (song === 'opening') return t('obs-dock-song-opening');
    if (song === 'closing') return t('obs-dock-song-closing');
    const name = workbook.value?.titles[part];
    const number = getZoomPartNumber(part, counts.value);
    if (name && number) return t('zoom-part-numbered', { name, number });
    return formatZoomPartName(t, { part }, counts.value);
  };

  // The part of the plan a media item is, if it's one of the meeting's songs.
  const findSong = (uniqueId: string | undefined) => {
    const song = getMeetingSong(selectedDateObject.value, uniqueId);
    return song ? parts.value.find((item) => item.song === song) : undefined;
  };

  const chairman = computed(() => plan.value.chairman[meeting.value] ?? '');

  // Where the brothers change places: a wide shot unless another was chosen.
  const transition = computed(
    () => plan.value.transition ?? currentSettings.value?.obsCameraScene ?? '',
  );

  const getFollowing = (item: ShotPlanPart) =>
    parts.value[parts.value.indexOf(item) + 1];

  // None after the opening prayer: the stage is wide already, and the
  // chairman comes next.
  const getTransition = (item: ShotPlanPart) => {
    if (!getFollowing(item) || item.song === 'opening') return null;
    return plan.value.transitions[item.id] ?? transition.value;
  };

  // The first and last song are followed by a prayer: the stage. After the
  // middle one it's the chairman again.
  const getAfter = ({ song }: ShotPlanPart) => {
    if (!song) return '';
    if (song === 'middle') return chairman.value;
    return currentSettings.value?.obsCameraScene ?? '';
  };

  // The chairman introduces the next part, unless already on: after the
  // middle song, or at the start of the next part itself.
  const getChairmanBetween = (item: ShotPlanPart) => {
    const following = getFollowing(item);
    if (!following || following.chairman || item.song === 'middle') return '';
    return chairman.value;
  };

  /**
   * The scene the plan has after a song, while the dock is on.
   * @param uniqueId The media item
   * @returns The scene, null if there is none or it isn't a meeting song
   */
  const getSceneAfterSong = (uniqueId: string | undefined) => {
    const song = port.value === null ? undefined : findSong(uniqueId);
    if (!song) return null;
    return getAfter(song) || null; // NOSONAR: '' means none
  };

  const dockState = computed<ObsDockState>(() => {
    const { question } = state.value;
    return {
      ...state.value,
      chairman: chairman.value,
      outputs: { ...outputs },
      parts: parts.value.map((item) => ({
        after: getAfter(item),
        chairman: getChairmanBetween(item),
        id: item.id,
        label: nameOf(item),
        lead: item.chairman ? chairman.value : '',
        section: item.section,
        shots: plan.value.parts[item.id] ?? [],
        transition: getTransition(item),
      })),
      question: question && {
        scene: question.scene,
        text: t('obs-skip-stage-for-prayer-explain', { scene: question.scene }),
        use: t('obs-use-scene', { scene: question.scene }),
      },
      // The scene window's: the dock has its own, with the stream.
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
      song: state.value.next
        ? (findSong(mediaPlaying.value.uniqueId)?.id ?? null)
        : null,
      text: {
        addPart: t('obs-dock-add-part'),
        addShot: t('obs-dock-add-shot'),
        all: t('obs-dock-all'),
        arrange: t('obs-dock-arrange'),
        automatic: t('obs-dock-automatic'),
        cancel: t('cancel'),
        chairman:
          meeting.value === 'we'
            ? t('obs-dock-chairman-weekend')
            : t('obs-dock-chairman-midweek'),
        close: t('close'),
        confirm: t('obs-dock-confirm'),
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
        recording: t('obs-dock-record'),
        recordingStart: t('start-recording'),
        recordingStop: t('stop-recording'),
        remove: t('obs-dock-remove-shot'),
        removePart: t('obs-dock-remove-part'),
        streaming: t('obs-dock-stream'),
        streamingStart: t('obs-dock-start-streaming'),
        streamingStop: t('obs-dock-stop-streaming'),
        transition: t('obs-dock-transition'),
        volume: t('obs-dock-volume'),
      },
      transition: transition.value,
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
      case 'set-chairman':
        savePlan({
          chairman: { ...plan.value.chairman, [meeting.value]: command.scene },
        });
        return true;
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
        // Both, since the day then has its own numbers for both.
        const { ayfm, lac } = {
          ...counts.value,
          ...(command.section === 'ayfm'
            ? { ayfm: command.count }
            : { lac: command.count }),
        };
        if (ayfmPartsCount.value !== ayfm) ayfmPartsCount.value = ayfm;
        if (lacPartsCount.value !== lac) lacPartsCount.value = lac;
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
    if (command.type === 'set-output') {
      void setOutput(command.output, command.active);
    } else if (!arrange(command)) {
      onCommand(command);
    }
  });
  onBeforeUnmount(() => {
    removeListener();
    if (jwconf.value) globalThis.electronApi.setJwconf(null);
    if (port.value !== null) globalThis.electronApi.stopObsDock();
  });

  watchImmediate(port, (newPort, oldPort) => {
    if (newPort !== null) void start(newPort);
    else if (oldPort) globalThis.electronApi.stopObsDock();
  });

  // The JWConf dock, on the same server.
  const jwconf = computed<JwconfConfig | null>(() => {
    if (port.value === null || !currentSettings.value?.jwconfDock) return null;
    return {
      password: currentSettings.value.jwconfPassword ?? '',
      texts: {
        attending: t('jwconf-dock-attending'),
        badAccount: t('jwconf-dock-bad-account'),
        callers: t('jwconf-dock-callers'),
        connecting: t('jwconf-dock-connecting'),
        count: t('jwconf-dock-count'),
        device: t('jwconf-dock-device'),
        empty: t('jwconf-dock-empty'),
        name: t('jwconf-dock-name'),
        noAccount: t('jwconf-dock-no-account'),
        offline: t('jwconf-dock-offline'),
        start: t('jwconf-dock-start'),
        waiting: t('jwconf-dock-waiting'),
      },
      user: currentSettings.value.jwconfUser?.trim() ?? '',
    };
  });
  watchImmediate(
    () => JSON.stringify(jwconf.value),
    (_new, old) => {
      if (jwconf.value || old) globalThis.electronApi.setJwconf(jwconf.value);
    },
  );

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

  return { getSceneAfterSong };
}
