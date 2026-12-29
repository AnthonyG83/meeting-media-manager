import type { WorkbookParts } from 'src/helpers/workbook-parts';
import type {
  ObsDockState,
  ObsSceneWindowCommand,
  ObsSceneWindowState,
} from 'src/types';

import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { installQuasarPlugin } from 'app/test/vitest/helpers/install-quasar-plugin';
import { installPinia } from 'app/test/vitest/mocks/pinia';
import { date as quasarDate } from 'quasar';
import { useObsDock } from 'src/composables/useObsDock';
import { defaultSettings } from 'src/constants/settings';
import { useAppSettingsStore } from 'stores/app-settings';
import { useCongregationSettingsStore } from 'stores/congregation-settings';
import { useCurrentStateStore } from 'stores/current-state';
import { useJwStore } from 'stores/jw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, ref } from 'vue';

const getWorkbookPartsMock = vi.hoisted(() =>
  vi.fn<() => Promise<null | WorkbookParts>>(async () => null),
);
vi.mock('src/helpers/workbook-parts', () => ({
  getWorkbookParts: getWorkbookPartsMock,
}));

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

  // 2026-12-01 is a Tuesday: midweek meetings on Tuesdays, weekend on Sundays.
  const selectDay = (weekday: 0 | 1 | 2) => {
    const date = new Date(2026, 11, [6, 7, 1][weekday]);
    useJwStore().lookupPeriod = {
      hall: [{ date, mediaSections: [], status: null }],
    };
    useCurrentStateStore().selectedDate = quasarDate.formatDate(
      date,
      'YYYY/MM/DD',
    );
  };

  const mountDock = () =>
    mount(
      defineComponent({
        setup() {
          useObsDock({ onCommand, state: ref(windowState) });
          return () => null;
        },
      }),
    );

  const lastState = () => update.mock.lastCall?.[0];
  const part = (id: string) =>
    lastState()?.parts.find((item) => item.id === id);

  beforeEach(() => {
    vi.clearAllMocks();
    getWorkbookPartsMock.mockResolvedValue(null);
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
      hall: {
        ...defaultSettings,
        mwDay: '1',
        obsCameraScene: 'Stage',
        obsDock: true,
        obsEnable: true,
        weDay: '6',
      },
    };
    useCurrentStateStore().currentCongregation = 'hall';
    useAppSettingsStore().obsDockToken = '';
    useAppSettingsStore().obsShotPlans = {};
    selectDay(2);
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

  it("lists the selected meeting's parts, and none without a meeting", async () => {
    mountDock();
    await flushPromises();
    expect(lastState()?.parts.map(({ label }) => label)).toEqual([
      'Opening song and prayer',
      'Introduction',
      '1. Treasures Talk',
      '2. Gems',
      '3. Bible Reading',
      '4. Student part',
      '5. Student part',
      '6. Student part',
      'Song',
      '7. Living as Christians',
      '8. Living as Christians',
      '9. Congregation Bible Study',
      'Concluding comments',
      'Closing song and prayer',
    ]);
    expect(lastState()?.recording).toBeNull();

    selectDay(0);
    await flushPromises();
    expect(lastState()?.parts.map(({ id }) => id)).toEqual([
      'we-song-1',
      'public-talk',
      'we-song-2',
      'wt',
      'we-song-3',
    ]);

    selectDay(1);
    await flushPromises();
    expect(lastState()?.parts).toEqual([]);
  });

  it("numbers and names the parts as the meeting timer's workbook does", async () => {
    const day = useJwStore().lookupPeriod.hall?.[0];
    if (!day) throw new Error('No day');
    const midweek = (
      [
        ['treasures', 10],
        ['gems', 10],
        ['bible-reading', 4],
        ['ayfm-1', 5],
        ['ayfm-2', 5],
        ['lac-1', 15],
        ['cbs', 30],
      ] as const
    ).map(([id, minutes], index) => ({
      begin: index,
      end: index,
      minutes,
      part: id,
      title: `${index + 1}. Title of ${id}`,
    }));
    day.program = { lang: 'E', meeting: 'mw', parts: midweek };
    mountDock();
    await flushPromises();
    expect(lastState()?.parts.map(({ label }) => label)).toEqual([
      'Opening song and prayer',
      'Introduction',
      '1. Title of treasures',
      '2. Title of gems',
      '3. Title of bible-reading',
      '4. Title of ayfm-1',
      '5. Title of ayfm-2',
      'Song',
      '6. Title of lac-1',
      '7. Title of cbs',
      'Concluding comments',
      'Closing song and prayer',
    ]);
  });

  it('has a transition at every change of parts but after the opening prayer', async () => {
    mountDock();
    await flushPromises();
    const transitions = () => lastState()?.parts.map((item) => item.transition);
    const last = (lastState()?.parts.length ?? 0) - 1;
    expect(last).toBe(13);
    expect(transitions()).toEqual([
      null,
      ...Array(last - 1).fill('Stage'),
      null,
    ]);

    send({ scene: 'Hall', type: 'set-transition' });
    send({ part: 'gems', scene: 'Table', type: 'set-part-transition' });
    send({ part: 'treasures', scene: '', type: 'set-part-transition' });
    await flushPromises();
    expect(part('introduction')?.transition).toBe('Hall');
    expect(part('gems')?.transition).toBe('Table');
    expect(part('treasures')?.transition).toBe('');

    send({ part: 'gems', scene: null, type: 'set-part-transition' });
    await flushPromises();
    expect(part('gems')?.transition).toBe('Hall');

    send({ scene: '', type: 'set-transition' });
    await flushPromises();
    expect(part('gems')?.transition).toBe('');
  });

  it('puts the chairman in its places, for each meeting', async () => {
    mountDock();
    send({ scene: 'Lectern', type: 'set-chairman' });
    await flushPromises();
    const having = (key: 'after' | 'chairman' | 'lead', scene: string) =>
      lastState()
        ?.parts.filter((item) => item[key] === scene)
        .map(({ id }) => id);
    expect(having('lead', 'Lectern')).toEqual([
      'mw-song-1',
      'introduction',
      'mw-song-2',
      'concluding-comments',
      'mw-song-3',
    ]);
    expect(having('after', 'Stage')).toEqual(['mw-song-1', 'mw-song-3']);
    expect(having('after', 'Lectern')).toEqual(['mw-song-2']);
    // Once at each change: not before a part that opens with it, or after that song.
    expect(having('chairman', 'Lectern')).toEqual([
      'introduction',
      'treasures',
      'gems',
      'bible-reading',
      'ayfm-1',
      'ayfm-2',
      'lac-1',
      'lac-2',
    ]);

    selectDay(0);
    await flushPromises();
    expect(having('lead', 'Lectern')).toEqual([]);
    send({ scene: 'Table', type: 'set-chairman' });
    await flushPromises();
    expect(having('lead', 'Table')).toEqual([
      'we-song-1',
      'we-song-2',
      'we-song-3',
    ]);
    expect(part('we-song-1')).toMatchObject({
      after: 'Stage',
      chairman: 'Table',
      transition: null,
    });
    selectDay(2);
    await flushPromises();
    expect(lastState()?.chairman).toBe('Lectern');
  });

  it("takes the parts from the week's workbook when it has them", async () => {
    getWorkbookPartsMock.mockResolvedValue({
      counts: { ayfm: 4, lac: 1 },
      titles: { 'ayfm-4': 'Explaining Your Beliefs', cbs: 'Bible Study' },
    });
    mountDock();
    await flushPromises();
    expect(part('ayfm-4')?.label).toBe('7. Explaining Your Beliefs');
    expect(part('lac-2')).toBeUndefined();
    expect(part('cbs')?.label).toBe('9. Bible Study');

    // Changing one number keeps the other as the workbook has it.
    send({ count: 3, section: 'ayfm', type: 'set-part-count' });
    await flushPromises();
    expect(part('ayfm-4')).toBeUndefined();
    expect(part('lac-2')).toBeUndefined();
    expect(part('cbs')?.label).toBe('8. Bible Study');
  });

  it("keeps each profile's shots, and the number of parts with the day", async () => {
    const other = { chairman: { mw: 'Table' }, parts: {}, transitions: {} };
    useAppSettingsStore().obsShotPlans = { other };
    mountDock();
    send({
      part: 'gems',
      scenes: ['Table', 'Stage', 'Table'],
      type: 'set-part',
    });
    send({ part: 'nope', scenes: ['Stage'], type: 'set-part' });
    send({ count: 4, section: 'ayfm', type: 'set-part-count' });
    await flushPromises();
    expect(part('gems')?.shots).toEqual(['Table', 'Stage', 'Table']);
    expect(part('ayfm-4')?.label).toBe('7. Student part');
    expect(part('lac-1')?.label).toBe('8. Living as Christians');
    expect(useAppSettingsStore().obsShotPlans).toEqual({
      hall: {
        chairman: {},
        parts: { gems: ['Table', 'Stage', 'Table'] },
        transitions: {},
      },
      other,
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
