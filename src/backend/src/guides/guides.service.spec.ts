import type { Repository } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import type { Clock } from '../config/clock.js';
import { GUIDE_ID_MAX } from './guide-file.js';
import type { GuideText } from './guide-text.entity.js';
import { GuidesService } from './guides.service.js';

const TODAY_IN_VIETNAM = new Date('2026-12-04T05:00:00Z');

const text = (guideId: string, lang: 'vi' | 'en', overrides: Partial<GuideText> = {}): GuideText =>
  ({
    guideId,
    lang,
    guide: { group: 'registration' },
    status: 'published',
    version: 2,
    changeNote: 'Synthetic note',
    lastCheckedOn: '2026-11-01',
    lastCheckedBy: 'Synthetic Checker',
    title: `${guideId} ${lang}`,
    keywords: ['zz'],
    content: { portal: 'https://portal.example.test', summary: 'Summary', when: 'Always', appliesTo: 'Everyone', steps: [{ text: 'Step' }] },
    ...overrides,
  }) as unknown as GuideText;

function setup(rows: GuideText[]) {
  const find = vi.fn().mockResolvedValue(rows);
  const service = new GuidesService({ find } as unknown as Repository<GuideText>, { now: () => TODAY_IN_VIETNAM } as Clock);
  return { find, service };
}

describe('GuidesService.list', () => {
  it('groups the published texts of a guide by language, in guide order', async () => {
    const { find, service } = setup([text('zz-a', 'en'), text('zz-a', 'vi'), text('zz-b', 'vi')]);
    const guides = await service.list();
    expect(guides.map((g) => [g.id, Object.keys(g.texts)])).toEqual([
      ['zz-a', ['en', 'vi']],
      ['zz-b', ['vi']],
    ]);
    expect(guides[0]).toMatchObject({ group: 'registration' });
    expect(find).toHaveBeenCalledWith(expect.objectContaining({ where: { status: 'published' } }));
  });

  it('lists a text with its portal and whether it is out of date', async () => {
    const { service } = setup([text('zz-a', 'vi'), text('zz-b', 'vi', { lastCheckedOn: '2026-01-01' })]);
    const [fresh, stale] = await service.list();
    expect(fresh!.texts.vi).toMatchObject({ portal: 'https://portal.example.test', version: 2, outOfDate: false });
    expect(stale!.texts.vi!.outOfDate).toBe(true);
  });

  it('lists nothing when no guide is published', async () => {
    expect(await setup([]).service.list()).toEqual([]);
  });
});

describe('GuidesService.get', () => {
  it('returns every published language of one guide with its optional parts defaulted', async () => {
    const { find, service } = setup([text('zz-a', 'en'), text('zz-a', 'vi')]);
    const guide = await service.get('zz-a');
    expect(guide).toMatchObject({ id: 'zz-a', group: 'registration' });
    expect(Object.keys(guide.texts)).toEqual(['en', 'vi']);
    expect(guide.texts.vi).toMatchObject({ prepare: [], notes: [], citations: [], ifPortalDown: null, related: [], portals: [], summary: 'Summary', lastCheckedBy: 'Synthetic Checker' });
    expect(find).toHaveBeenCalledWith(expect.objectContaining({ where: { guideId: 'zz-a', status: 'published' } }));
  });

  it('answers 404 for a guide with no published text', async () => {
    await expect(setup([]).service.get('zz-a')).rejects.toMatchObject({ status: 404 });
  });

  it.each(['Zz-A', 'zz_a', '-zz', 'zz--a', '', 'a'.repeat(GUIDE_ID_MAX + 1)])('answers 404 for the malformed id %j without a query', async (id) => {
    const { find, service } = setup([text('zz-a', 'vi')]);
    await expect(service.get(id)).rejects.toMatchObject({ status: 404 });
    expect(find).not.toHaveBeenCalled();
  });

  it('accepts an id of the longest length', async () => {
    const id = 'a'.repeat(GUIDE_ID_MAX);
    const { find, service } = setup([text(id, 'vi')]);
    await expect(service.get(id)).resolves.toMatchObject({ id });
    expect(find).toHaveBeenCalledTimes(1);
  });
});
