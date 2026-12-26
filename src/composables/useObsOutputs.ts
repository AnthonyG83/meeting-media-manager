import type { ObsDockLevel, ObsOutput, ObsOutputState } from 'src/types';
import type { JsonObject } from 'type-fest';

import { watchImmediate } from '@vueuse/core';
import { storeToRefs } from 'pinia';
import { errorCatcher } from 'src/helpers/error-catcher';
import {
  isTransientObsError,
  obsStartRecording,
  obsStopRecording,
} from 'src/helpers/obs';
import { log } from 'src/shared/vanilla';
import { obsWebSocketInfo } from 'src/utils/obs';
import { useObsStateStore } from 'stores/obs-state';
import { reactive, type Ref } from 'vue';

// obs-websocket's EventSubscription values. The volume is left out of "all":
// OBS sends it 20 times a second.
const ALL_EVENTS = 2047;
const VOLUME_EVENTS = 65_536;

const LEVEL_INTERVAL_MS = 150;
/** Silence, for the meter: OBS's own starts here too. */
const MIN_DB = -60;

interface OutputEvent {
  outputActive: boolean;
  outputState: string;
}

/**
 * The loudest of OBS's audio sources that are on now, after their volume
 * sliders and mutes.
 * @param inputs The sources, from OBS's InputVolumeMeters event
 * @returns Its name and level in dB, or null without any source
 */
export const getLoudestInput = (inputs: JsonObject[]): null | ObsDockLevel => {
  let loudest: null | ObsDockLevel = null;
  for (const { inputLevelsMul, inputName } of inputs) {
    if (!Array.isArray(inputLevelsMul) || !inputLevelsMul.length) continue;
    // Each channel has its average, its peak, and its peak before the slider.
    const peaks = inputLevelsMul.map((channel) =>
      Array.isArray(channel) ? Number(channel[1]) || 0 : 0,
    );
    const db = Math.round(
      Math.max(MIN_DB, Math.min(0, 20 * Math.log10(Math.max(...peaks)))),
    );
    if (!loudest || db > loudest.db) loudest = { db, name: String(inputName) };
  }
  return loudest;
};

/**
 * Follows OBS's recording and stream, and how loud its sound is, for the dock.
 * @param enabled Whether the dock is on
 * @param onLevel Gets the volume, a few times a second
 * @returns The recording and the stream, and how to start or stop them
 */
export function useObsOutputs(
  enabled: Ref<boolean>,
  onLevel: (level: null | ObsDockLevel) => void,
) {
  const { obsConnectionState } = storeToRefs(useObsStateStore());

  const outputs = reactive<Record<ObsOutput, ObsOutputState>>({
    recording: { busy: false, startedAt: null },
    streaming: { busy: false, startedAt: null },
  });

  const follow = (output: ObsOutput, event: OutputEvent) => {
    log(`${output}: ${event.outputState}`, 'obs', 'log');
    const state = outputs[output];
    state.busy = /_(STARTING|STOPPING)$/.test(event.outputState);
    if (!event.outputActive && !state.busy) state.startedAt = null;
    else if (event.outputActive) state.startedAt ??= Date.now();
  };
  const onRecording = (event: OutputEvent) => follow('recording', event);
  const onStreaming = (event: OutputEvent) => follow('streaming', event);

  // The loudest since the last one sent, so short peaks show too.
  let loudest: null | ObsDockLevel = null;
  let sentAt = 0;
  const onVolume = ({ inputs }: { inputs: JsonObject[] }) => {
    const level = getLoudestInput(inputs);
    if (level && (!loudest || level.db > loudest.db)) loudest = level;
    const now = Date.now();
    if (now - sentAt < LEVEL_INTERVAL_MS) return;
    sentAt = now;
    onLevel(loudest);
    loudest = null;
  };

  const report = (error: unknown, name: string) => {
    if (isTransientObsError(error)) return;
    errorCatcher(error, { contexts: { fn: { name } } });
  };

  watchImmediate(
    () => enabled.value && obsConnectionState.value === 'connected',
    async (following, _, onCleanup) => {
      const obs = obsWebSocketInfo.obsWebSocket;
      if (!following || !obs) return;

      let stopped = false;
      obs.on('RecordStateChanged', onRecording);
      obs.on('StreamStateChanged', onStreaming);
      obs.on('InputVolumeMeters', onVolume);
      onCleanup(() => {
        stopped = true;
        obs.off('RecordStateChanged', onRecording);
        obs.off('StreamStateChanged', onStreaming);
        obs.off('InputVolumeMeters', onVolume);
        onLevel(null);
        if (obsConnectionState.value !== 'connected') return;
        obs
          .reidentify({ eventSubscriptions: ALL_EVENTS })
          .catch((error: unknown) => report(error, 'obsVolumeOff'));
      });

      try {
        await obs.reidentify({
          eventSubscriptions: ALL_EVENTS | VOLUME_EVENTS,
        });
        const [recording, streaming] = await Promise.all([
          obs.call('GetRecordStatus'),
          obs.call('GetStreamStatus'),
        ]);
        if (stopped) return;
        for (const [output, status] of [
          ['recording', recording],
          ['streaming', streaming],
        ] as const) {
          outputs[output].busy = false;
          outputs[output].startedAt = status.outputActive
            ? Date.now() - status.outputDuration
            : null;
        }
      } catch (error) {
        report(error, 'useObsOutputs');
      }
    },
  );

  /**
   * Starts or stops one. Asking for what it already does changes nothing.
   * @param output Which one
   * @param active Whether it has to run
   */
  const setOutput = async (output: ObsOutput, active: boolean) => {
    const state = outputs[output];
    if (state.busy || (state.startedAt !== null) === active) return;
    if (obsConnectionState.value !== 'connected') return;
    if (output === 'recording') {
      state.busy = true;
      await (active ? obsStartRecording() : obsStopRecording());
      state.busy = false;
      return;
    }
    try {
      // OBS says itself what's wrong when it can't start.
      await obsWebSocketInfo.obsWebSocket?.call(
        active ? 'StartStream' : 'StopStream',
      );
    } catch (error) {
      report(error, 'setObsStreaming');
    }
  };

  return { outputs, setOutput };
}
