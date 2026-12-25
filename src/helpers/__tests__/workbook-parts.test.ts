import type * as FsUtils from 'src/utils/fs';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  findWorkbookWeek,
  getWorkbookParts,
  parseWorkbookPage,
} from '../workbook-parts';

const { downloadMock, linksMock } = vi.hoisted(() => ({
  downloadMock: vi.fn(),
  linksMock: vi.fn(),
}));

vi.mock('src/helpers/jw-media', () => ({
  downloadFileIfNeeded: downloadMock,
  getPubMediaLinks: linksMock,
}));
vi.mock('src/utils/fs', async (importOriginal) => ({
  ...(await importOriginal<typeof FsUtils>()),
  getPublicationDirectory: async () => '/pubs/mwb',
  getTempPath: async () => '/temp',
}));

// Laid out as the workbook's pages, with made-up titles.
const page = (days: string, talk = 'A Talk') => `<html><body>
<h1><strong>${days}</strong></h1><h2><strong>EZRA 1</strong></h2>
<h3>Song 12 and Prayer | Opening Comments (1 min.)</h3>
<h2>TREASURES FROM GOD’S WORD</h2>
<h3><strong>1. ${talk}</strong></h3><p>(10 min.)</p>
<h3>2. Spiritual Gems</h3><h3>3. Bible Reading</h3>
<h2>APPLY YOURSELF TO THE FIELD MINISTRY</h2>
<h3>4. Starting a Conversation</h3><h3>5. Following&#160;Up</h3>
<h2>LIVING AS CHRISTIANS</h2><h3>Song 3</h3>
<h3>6. Q&amp;A</h3><h3>A box</h3><h3>7. Congregation Bible Study</h3>
<h3>Concluding Comments (3 min.)</h3></body></html>`;

const parse = (html: string) => {
  const parsed = parseWorkbookPage(html);
  if (!parsed) throw new Error('Not parsed');
  return parsed;
};

describe('parseWorkbookPage', () => {
  it("reads the parts' titles and numbers", () => {
    expect(parse(page('JANUARY 4-10')).parts).toEqual({
      counts: { ayfm: 2, lac: 1 },
      titles: {
        'ayfm-1': 'Starting a Conversation',
        'ayfm-2': 'Following Up',
        'bible-reading': 'Bible Reading',
        cbs: 'Congregation Bible Study',
        gems: 'Spiritual Gems',
        'lac-1': 'Q&A',
        treasures: 'A Talk',
      },
    });
  });

  it('refuses a page that is not a week as expected', () => {
    expect(parseWorkbookPage('<h1>Contents</h1><h2>A</h2>')).toBeNull();
    expect(
      parseWorkbookPage(page('JANUARY 4-10').replace('3. Bible', '9. Bible')),
    ).toBeNull();
  });
});

describe('findWorkbookWeek', () => {
  it('finds the week by its first day', () => {
    const pages = ['JANUARY 11-17', 'DECEMBER 28–JANUARY 3', 'JANUARY 1-7'].map(
      (days) => parse(page(days)),
    );
    expect(findWorkbookWeek(pages, new Date(2027, 0, 11))).toBe(pages[0]);
    expect(findWorkbookWeek(pages, new Date(2027, 0, 1))).toBe(pages[2]);
    expect(findWorkbookWeek(pages, new Date(2027, 0, 18))).toBeUndefined();
  });

  it('goes by place in another language, if every week is there', () => {
    // January and February 2027 have eight Mondays.
    const pages = Array.from({ length: 8 }, (_, i) =>
      parse(page(`Semaine ${i}`)),
    );
    expect(findWorkbookWeek(pages, new Date(2027, 1, 1))).toBe(pages[4]);
    expect(
      findWorkbookWeek(pages.slice(1), new Date(2027, 1, 1)),
    ).toBeUndefined();
  });
});

describe('getWorkbookParts', () => {
  const files: Record<string, string> = {
    'OEBPS/9.xhtml': page('JANUARY 4-10', 'First Week'),
    'OEBPS/10.xhtml': page('JANUARY 11-17', 'Second Week'),
    'OEBPS/toc.xhtml': '',
  };
  const readdir = vi.fn();
  const remove = vi.fn(async () => undefined);

  beforeEach(() => {
    vi.clearAllMocks();
    readdir.mockResolvedValue([]);
    vi.stubGlobal('electronApi', {
      ...globalThis.electronApi,
      fs: {
        readFile: async (path: string) =>
          files[path.split('/').slice(-2).join('/')],
        remove,
      },
      getZipEntries: async () => files,
      join: (...parts: string[]) => parts.join('/'),
      readdir,
      unzip: vi.fn(async () => []),
    });
  });

  it('is null until the workbook is out, then downloads it once', async () => {
    linksMock.mockResolvedValueOnce(null);
    expect(await getWorkbookParts(new Date(2027, 0, 6), ['E'])).toBeNull();

    linksMock.mockResolvedValue({
      files: { E: { EPUB: [{ file: { url: 'https://x/mwb.epub' } }] } },
    });
    downloadMock.mockResolvedValue({ path: '/pubs/mwb/mwb.epub' });
    const first = await getWorkbookParts(new Date(2027, 0, 6), ['E']);
    const second = await getWorkbookParts(new Date(2027, 0, 13), ['E']);
    expect(first?.titles.treasures).toBe('First Week');
    expect(second?.titles.treasures).toBe('Second Week');
    expect(downloadMock).toHaveBeenCalledOnce();
    expect(linksMock).toHaveBeenLastCalledWith(
      { fileformat: 'EPUB', issue: '202701', langwritten: 'E', pub: 'mwb' },
      undefined,
      true,
    );
    expect(remove).toHaveBeenCalledOnce();
  });

  it('uses the one already downloaded, and the fallback language', async () => {
    linksMock.mockResolvedValue(null);
    readdir
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ name: 'mwb.epub' }]);
    const parts = await getWorkbookParts(new Date(2027, 0, 6), ['F', 'S']);
    expect(parts?.titles.treasures).toBe('First Week');
    expect(downloadMock).not.toHaveBeenCalled();
  });
});
