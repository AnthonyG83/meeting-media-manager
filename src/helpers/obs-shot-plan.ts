import type { ObsShotPlan, TimerPartCounts } from 'src/types';

import {
  getMeetingPartSequence,
  isStudentPart,
} from 'src/helpers/meeting-parts';

// The shot plan of the OBS dock: the OBS scenes for each part of the meeting,
// the chairman's, and the one for each change of parts. A plan is kept from week to week, by
// part, so only what changes has to be arranged again.

export interface ShotPlanPart {
  /** The chairman introduces it (the songs) or handles it. */
  chairman: boolean;
  /** The part, or the meeting's nth song ("mw-song-1"). */
  id: string;
  /** The part's name in i18n (see formatZoomPartName). */
  part: string;
  section: 'ayfm' | 'lac' | 'tgw' | null;
  /** For a song: which one. */
  song?: 'closing' | 'middle' | 'opening';
}

const SONG = 'song-and-optional-prayer';
const CHAIRMAN_PARTS = new Set(['concluding-comments', 'introduction']);
const TREASURES_PARTS = new Set(['bible-reading', 'gems', 'treasures']);

/** A plan with nothing in it. */
export const newShotPlan = (): ObsShotPlan => ({
  chairman: {},
  parts: {},
  transitions: {},
});

const getSection = (part: string): ShotPlanPart['section'] => {
  if (TREASURES_PARTS.has(part)) return 'tgw';
  if (part.startsWith('ayfm-')) return 'ayfm';
  return part.startsWith('lac-') || part === 'cbs' ? 'lac' : null;
};

/**
 * The parts of a day's meeting, songs included, in program order.
 * @param date The day
 * @param counts Its number of Apply Yourself and Living as Christians parts
 * @returns The parts, none on a day without a meeting
 */
export const getShotPlanParts = (
  date: Date | undefined,
  counts: TimerPartCounts,
): ShotPlanPart[] => {
  const sequence = getMeetingPartSequence(date);
  const meeting = sequence.some((part) => isStudentPart(part)) ? 'mw' : 'we';
  const lastSong = sequence.lastIndexOf(SONG);
  let songs = 0;
  return sequence.flatMap((part, index): ShotPlanPart[] => {
    if (part === SONG) {
      let song: ShotPlanPart['song'] = songs ? 'middle' : 'opening';
      if (index === lastSong) song = 'closing';
      const id = `${meeting}-song-${++songs}`;
      return [{ chairman: true, id, part, section: null, song }];
    }
    const [, section, number] = /^(ayfm|lac)-(\d+)$/.exec(part) ?? [];
    if (
      (section === 'ayfm' || section === 'lac') &&
      Number(number) > counts[section]
    ) {
      return [];
    }
    // The circuit overseer's week has a shorter study: the same shots.
    const id = part === 'abbreviated-wt' ? 'wt' : part;
    const chairman = CHAIRMAN_PARTS.has(id);
    return [{ chairman, id, part: id, section: getSection(id) }];
  });
};
