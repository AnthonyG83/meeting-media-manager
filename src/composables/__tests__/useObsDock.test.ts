import type {
  ObsDockState,
  ObsSceneWindowCommand,
  ObsSceneWindowState,
} from 'src/types';

import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { installQuasarPlugin } from 'app/test/vitest/helpers/install-quasar-plugin';
import { installPinia } from 'app/test/vitest/mocks/pinia';
import { useObsDock } from 'src/composables/useObsDock';
import { defaultSettings } from 'src/constants/settings';
import { useAppSettingsStore } from 'stores/app-settings';
import { useCongregationSettingsStore } from 'stores/congregation-settings';
import { useCurrentStateStore } from 'stores/current-state';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, ref } from 'vue';

installQuasarPlugin();
installPinia({ stubActions: false });
enableAutoUnmount(afterEach);

const windowState: ObsSceneWindowState = {
  activeSceneId: 'Stage',
  connection: 'connected',
  dark: true,
  hideIcons: false,
  live: 'Stage',
  locale: 'en',
  next: null,
  question: null,
  recording: null,
  scenes: ['Stage', 'Lectern', 'Table'].map((id) => ({
    id,
    kind: null,
    label: id,
    missing: false,
  })),
};

describe('useObsDock', () => {
  const start = vi.fn(async () => ({ running: true }));
  const stop = vi.fn();
  const update = vi.fn<(state: ObsDockState) => void>();
  const onCommand = vi.fn<(command: ObsSceneWindowCommand) => void>();
  let send: (command: ObsSceneWindowCommand) => void = () => undefined;

  const mountDock = () =>
    mount(
      defineComponent({
        setup() {
          useObsDock({ onCommand, state: ref(windowState) });
          return () => null;
        },
      }),
    );

  const sections = () => update.mock.lastCall?.[0].sections;

  beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(globalThis.electronApi, {
      onObsDockCommand: (callback: typeof send) => {
        send = callback;
        return () => undefined;
      },
      startObsDock: start,
      stopObsDock: stop,
      updateObsDock: update,
    });
    useCongregationSettingsStore().congregations = {
      hall: { ...defaultSettings, obsDock: true, obsEnable: true },
    };
    useCurrentStateStore().currentCongregation = 'hall';
    useAppSettingsStore().obsDockToken = '';
    useAppSettingsStore().obsSceneGroups = {};
  });

  it('serves the dock while it is on, at an address that stays the same', async () => {
    const wrapper = mountDock();
    await flushPromises();
    const { obsDockToken } = useAppSettingsStore();
    expect(obsDockToken).toMatch(/^[\da-f]{32}$/);
    expect(start).toHaveBeenCalledExactlyOnceWith(8788, obsDockToken);
    wrapper.unmount();
    expect(stop).toHaveBeenCalledOnce();
    mountDock();
    await flushPromises();
    expect(start).toHaveBeenLastCalledWith(8788, obsDockToken);
  });

  it('stays off by default', async () => {
    useCongregationSettingsStore().congregations.hall = {
      ...defaultSettings,
      obsEnable: true,
    };
    mountDock();
    await flushPromises();
    expect(start).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('keeps the scenes chosen for a section, and those OBS lacks now', async () => {
    useAppSettingsStore().obsSceneGroups = {
      hall: { tgw: ['Stage', 'Other collection'] },
      other: { tgw: ['Table'] },
    };
    mountDock();
    await flushPromises();
    expect(sections()?.map(({ id }) => id)).toEqual([
      'tgw',
      'ayfm',
      'lac',
      'pt',
      'wt',
    ]);
    expect(sections()?.[0]?.scenes).toEqual(['Stage']);

    send({
      scenes: ['Table', 'Lectern', 'Table', 'Unknown'],
      section: 'tgw',
      type: 'set-section',
    });
    send({ scenes: ['Stage'], section: 'nope', type: 'set-section' });
    await flushPromises();
    expect(sections()?.[0]?.scenes).toEqual(['Table', 'Lectern']);
    expect(useAppSettingsStore().obsSceneGroups).toEqual({
      hall: { tgw: ['Table', 'Lectern', 'Other collection'] },
      other: { tgw: ['Table'] },
    });
    expect(onCommand).not.toHaveBeenCalled();
  });

  it('passes the other commands on', () => {
    mountDock();
    send({ scene: 'Table', type: 'pick' });
    expect(onCommand).toHaveBeenCalledExactlyOnceWith({
      scene: 'Table',
      type: 'pick',
    });
  });
});
