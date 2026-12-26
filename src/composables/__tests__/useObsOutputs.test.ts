import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { installQuasarPlugin } from 'app/test/vitest/helpers/install-quasar-plugin';
import { installPinia } from 'app/test/vitest/mocks/pinia';
import { getLoudestInput, useObsOutputs } from 'src/composables/useObsOutputs';
import { obsWebSocketInfo } from 'src/utils/obs';
import { useObsStateStore } from 'stores/obs-state';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, ref } from 'vue';

installQuasarPlugin();
installPinia({ stubActions: false });
enableAutoUnmount(afterEach);

const input = (inputName: string, ...peaks: number[]) => ({
  inputLevelsMul: peaks.map((peak) => [peak / 2, peak, 1]),
  inputName,
});

describe('getLoudestInput', () => {
  it('takes the loudest channel of the loudest source', () => {
    expect(
      getLoudestInput([input('Mic', 0.01, 0.1), input('Music', 0.05, 0.02)]),
    ).toEqual({ db: -20, name: 'Mic' });
  });

  it('keeps silence and clipping on the scale', () => {
    expect(getLoudestInput([input('Mic', 0)])).toEqual({
      db: -60,
      name: 'Mic',
    });
    expect(getLoudestInput([input('Mic', 3)])?.db).toBe(0);
  });

  it('has nothing without a source that is on', () => {
    expect(getLoudestInput([])).toBeNull();
    expect(getLoudestInput([input('Off')])).toBeNull();
  });
});

describe('useObsOutputs', () => {
  const listeners = new Map<string, (data: unknown) => void>();
  const call = vi.fn();
  const reidentify = vi.fn(async () => ({}));
  const onLevel = vi.fn();
  const enabled = ref(true);

  const mountOutputs = async () => {
    let result: ReturnType<typeof useObsOutputs> | undefined;
    mount(
      defineComponent({
        setup() {
          result = useObsOutputs(enabled, onLevel);
          return () => null;
        },
      }),
    );
    await flushPromises();
    if (!result) throw new Error('not mounted');
    return result;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    listeners.clear();
    enabled.value = true;
    call.mockImplementation(async (request: string) => ({
      outputActive: request === 'GetStreamStatus',
      outputDuration: 60_000,
    }));
    obsWebSocketInfo.obsWebSocket = {
      call,
      off: (event: string) => listeners.delete(event),
      on: (event: string, listener: (data: unknown) => void) =>
        listeners.set(event, listener),
      reidentify,
    } as never;
    useObsStateStore().obsConnectionState = 'connected';
  });

  afterEach(() => {
    obsWebSocketInfo.obsWebSocket = undefined;
  });

  it('knows what already runs, and follows it', async () => {
    const { outputs } = await mountOutputs();
    expect(outputs.recording.startedAt).toBeNull();
    expect(Date.now() - (outputs.streaming.startedAt ?? 0)).toBeLessThan(
      61_000,
    );

    listeners.get('StreamStateChanged')?.({
      outputActive: false,
      outputState: 'OBS_WEBSOCKET_OUTPUT_STOPPING',
    });
    expect(outputs.streaming.busy).toBe(true);
    listeners.get('StreamStateChanged')?.({
      outputActive: false,
      outputState: 'OBS_WEBSOCKET_OUTPUT_STOPPED',
    });
    expect(outputs.streaming).toEqual({ busy: false, startedAt: null });
  });

  it('only asks OBS for a change', async () => {
    const { setOutput } = await mountOutputs();
    call.mockClear();
    await setOutput('streaming', true);
    expect(call).not.toHaveBeenCalled();
    await setOutput('streaming', false);
    expect(call).toHaveBeenCalledExactlyOnceWith('StopStream');
  });

  it('asks for the volume only while the dock is on', async () => {
    await mountOutputs();
    expect(reidentify).toHaveBeenLastCalledWith({ eventSubscriptions: 67_583 });
    listeners.get('InputVolumeMeters')?.({ inputs: [input('Mic', 0.1)] });
    expect(onLevel).toHaveBeenLastCalledWith({ db: -20, name: 'Mic' });

    enabled.value = false;
    await flushPromises();
    expect(reidentify).toHaveBeenLastCalledWith({ eventSubscriptions: 2047 });
    expect(onLevel).toHaveBeenLastCalledWith(null);
    expect(listeners.size).toBe(0);
  });
});
