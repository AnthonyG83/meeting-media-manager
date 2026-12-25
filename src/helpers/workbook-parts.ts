import type {
  JwLangCode,
  MediaLink,
  PublicationFetcher,
  TimerPartCounts,
} from 'src/types';

import { errorCatcher } from 'src/helpers/error-catcher';
import { downloadFileIfNeeded, getPubMediaLinks } from 'src/helpers/jw-media';
import { MAX_AYFM_PARTS, MAX_LAC_PARTS } from 'src/helpers/meeting-parts';
import {
  dateFromString,
  formatDate,
  getSpecificWeekday,
  subtractFromDate,
} from 'src/utils/date';
import { getPublicationDirectory, getTempPath } from 'src/utils/fs';

// The titles of a week's midweek parts, from the meeting workbook's EPUB: the
// text of the JWPUB that M³ gets the media from can't be read. The EPUB is
// kept with the workbook's JWPUB, so it's downloaded once.

/** What the workbook says about a week's midweek meeting. */
export interface WorkbookParts {
  counts: TimerPartCounts;
  /** The parts' titles, without their number, by part ("ayfm-1"). */
  titles: Record<string, string>;
}

interface WorkbookPage {
  /** The page's title: the week's days, in the workbook's language. */
  heading: string;
  parts: WorkbookParts;
}

const PAGE = /(?:^|\/)(\d+)\.xhtml$/;
const NUMBERED = /^(\d+)\.\s+(.+)$/;
const TREASURES_IDS = ['treasures', 'gems', 'bible-reading'];
// Enough to tell the sections from any other heading, in English.
const ENGLISH_SECTIONS = /^(?:treasures from|apply yourself|living as)/i;
const ENGLISH_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const textOf = (element: Element) =>
  (element.textContent ?? '')
    .replaceAll(/[\u200B\uFEFF]/g, '')
    .replaceAll(/\s+/g, ' ')
    .trim();

/** The titles of the numbered parts, by section. */
const readSections = (headings: Element[]): null | string[][] => {
  const isEnglish =
    headings.filter(
      (heading) =>
        heading.tagName === 'H2' && ENGLISH_SECTIONS.test(textOf(heading)),
    ).length === 3;
  const sections: string[][] = [[]];
  let count = 0;
  for (const heading of headings) {
    const text = textOf(heading);
    if (heading.tagName === 'H2') {
      if (!isEnglish || ENGLISH_SECTIONS.test(text)) sections.push([]);
      continue;
    }
    const [, number, title] = NUMBERED.exec(text) ?? [];
    if (!title) continue;
    count++;
    if (Number(number) !== count) return null;
    sections.at(-1)?.push(title);
  }
  return sections.filter((section) => section.length);
};

/**
 * Reads a page of the workbook.
 * @param html The page
 * @returns Its parts, or null if it isn't a week's midweek meeting as M³
 * knows it
 */
export const parseWorkbookPage = (html: string): null | WorkbookPage => {
  const page = new DOMParser().parseFromString(html, 'text/html');
  const h1 = page.querySelector('h1');
  const [treasures, ayfm, lac, ...others] =
    readSections([...page.querySelectorAll('h2, h3')]) ?? [];
  if (!h1 || !treasures || !ayfm || !lac || others.length) return null;
  // The Congregation Bible Study closes the last section.
  const study = lac.at(-1) ?? '';
  const lacParts = lac.slice(0, -1);
  if (
    treasures.length !== TREASURES_IDS.length ||
    ayfm.length > MAX_AYFM_PARTS ||
    !lacParts.length ||
    lacParts.length > MAX_LAC_PARTS
  ) {
    return null;
  }
  return {
    heading: textOf(h1),
    parts: {
      counts: { ayfm: ayfm.length, lac: lacParts.length },
      titles: Object.fromEntries([
        ...treasures.map((title, i) => [TREASURES_IDS[i], title]),
        ...ayfm.map((title, i) => [`ayfm-${i + 1}`, title]),
        ...lacParts.map((title, i) => [`lac-${i + 1}`, title]),
        ['cbs', study],
      ]),
    },
  };
};

/** The first month of the two-month workbook a week is in. */
const getIssueMonth = (monday: Date) =>
  subtractFromDate(monday, { months: monday.getMonth() % 2 });

/** The Mondays of the weeks in a week's workbook. */
const getIssueMondays = (monday: Date) => {
  const first = getIssueMonth(monday);
  return Array.from(
    { length: 62 },
    (_, day) => new Date(first.getFullYear(), first.getMonth(), day + 1),
  ).filter(
    (date) =>
      date.getDay() === 1 &&
      (date.getMonth() - first.getMonth() + 12) % 12 <= 1,
  );
};

/**
 * A week's page. English pages are found by their date; in other languages,
 * by their place, if the workbook has a page for each of its weeks.
 * @param pages The workbook's weeks, in order
 * @param monday The week's Monday
 * @returns The week's page
 */
export const findWorkbookWeek = (pages: WorkbookPage[], monday: Date) => {
  const month = ENGLISH_MONTHS[monday.getMonth()];
  const date = new RegExp(String.raw`^${month} ${monday.getDate()}(?!\d)`, 'i');
  const byDate = pages.find(({ heading }) => date.test(heading));
  if (byDate) return byDate;
  const isEnglish = pages.some(({ heading }) =>
    ENGLISH_MONTHS.some((name) =>
      heading.toLowerCase().startsWith(`${name.toLowerCase()} `),
    ),
  );
  const mondays = getIssueMondays(monday);
  if (isEnglish || pages.length !== mondays.length) return undefined;
  return pages[mondays.findIndex((day) => +day === +monday)];
};

const readWorkbook = async (epub: string): Promise<WorkbookPage[]> => {
  const { fs, getZipEntries, join, unzip } = globalThis.electronApi;
  const names = Object.keys(await getZipEntries(epub))
    .filter((name) => PAGE.test(name))
    .sort((a, b) => Number(PAGE.exec(a)?.[1]) - Number(PAGE.exec(b)?.[1]));
  const folder = join(
    await getTempPath(),
    `workbook-${globalThis.crypto.randomUUID()}`,
  );
  try {
    await unzip(epub, folder, { includes: names });
    const pages = await Promise.all(
      names.map((name) => fs.readFile(join(folder, name), 'utf8')),
    );
    return pages.flatMap((page) => parseWorkbookPage(page) ?? []);
  } finally {
    await fs.remove(folder).catch(() => undefined);
  }
};

const loadWorkbook = async (
  issueMonth: Date,
  langwritten: JwLangCode,
): Promise<WorkbookPage[]> => {
  const { join, readdir } = globalThis.electronApi;
  const issue = formatDate(issueMonth, 'YYYYMM');
  // The folder that the workbook's JWPUB is in.
  const dir = await getPublicationDirectory({
    issue: `${issue}00`,
    langwritten,
    pub: 'mwb',
  });
  const files = await readdir(dir).catch(() => []);
  const kept = files.find(({ name }) => name.toLowerCase().endsWith('.epub'));
  if (kept) {
    const pages = await readWorkbook(join(dir, kept.name)).catch(() => []);
    // Else it's incomplete: downloaded again.
    if (pages.length) return pages;
  }

  const publication: PublicationFetcher = {
    fileformat: 'EPUB',
    issue,
    langwritten,
    pub: 'mwb',
  };
  const links = await getPubMediaLinks(publication, undefined, true);
  const file = links?.files?.[langwritten]?.EPUB?.[0] as MediaLink | undefined;
  if (!file?.file.url) return [];
  const download = await downloadFileIfNeeded({
    dir,
    size: file.filesize,
    url: file.file.url,
  });
  if (download.error || !download.path) return [];
  return readWorkbook(download.path);
};

const workbooks = new Map<string, Promise<WorkbookPage[]>>();

/**
 * The parts of a day's midweek meeting, from the workbook.
 * @param day The day
 * @param languages The languages to look for the workbook in, in order
 * @returns The parts, or null if they can't be read (now)
 */
export const getWorkbookParts = async (
  day: Date,
  languages: (JwLangCode | null | undefined)[],
): Promise<null | WorkbookParts> => {
  const monday = getSpecificWeekday(dateFromString(day), 0);
  const issueMonth = getIssueMonth(monday);
  for (const language of new Set(languages)) {
    if (!language) continue;
    const key = `${language}-${formatDate(issueMonth, 'YYYYMM')}`;
    try {
      const loading = workbooks.get(key) ?? loadWorkbook(issueMonth, language);
      workbooks.set(key, loading);
      const pages = await loading; // NOSONAR: sequential - the next language only if needed
      // Not out yet, or offline: looked for again the next time.
      if (!pages.length) workbooks.delete(key);
      const week = findWorkbookWeek(pages, monday);
      if (week) return week.parts;
    } catch (error) {
      workbooks.delete(key);
      errorCatcher(error, { contexts: { fn: { name: 'getWorkbookParts' } } });
    }
  }
  return null;
};
