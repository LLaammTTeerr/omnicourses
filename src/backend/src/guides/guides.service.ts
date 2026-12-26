import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { notFound } from '../common/api-errors.js';
import { Clock } from '../config/clock.js';
import { vietnamDate } from '../config/time.js';
import { GUIDE_ID, GUIDE_ID_MAX, type GuideContent } from './guide-file.js';
import { GuideText } from './guide-text.entity.js';
import { GuideDto, GuideListItemDto, GuideListTextDto, GuideTextDto } from './guides.dto.js';
import { isOutOfDate } from './out-of-date.js';

@Injectable()
export class GuidesService {
  constructor(
    @InjectRepository(GuideText) private readonly texts: Repository<GuideText>,
    private readonly clock: Clock,
  ) {}

  async list(): Promise<GuideListItemDto[]> {
    const today = vietnamDate(this.clock.now());
    const rows = await this.texts.find({ where: { status: 'published' }, relations: { guide: true }, order: { guideId: 'ASC', lang: 'ASC' } });
    const guides = new Map<string, GuideListItemDto>();
    for (const row of rows) {
      const item: GuideListItemDto = guides.get(row.guideId) ?? { id: row.guideId, group: row.guide.group, texts: {} };
      item.texts[row.lang] = { ...listText(row, today), searchText: searchableText(row.content) };
      guides.set(row.guideId, item);
    }
    return [...guides.values()];
  }

  async get(id: string): Promise<GuideDto> {
    const rows =
      id.length <= GUIDE_ID_MAX && GUIDE_ID.test(id)
        ? await this.texts.find({ where: { guideId: id, status: 'published' }, relations: { guide: true }, order: { lang: 'ASC' } })
        : [];
    if (!rows.length) throw notFound('Guide not found');
    const today = vietnamDate(this.clock.now());
    return { id, group: rows[0]!.guide.group, texts: Object.fromEntries(rows.map((row) => [row.lang, fullText(row, today)])) };
  }
}

function listText(row: GuideText, today: string): GuideListTextDto {
  return {
    title: row.title,
    keywords: row.keywords,
    portal: row.content.portal,
    version: row.version,
    lastCheckedOn: row.lastCheckedOn,
    outOfDate: isOutOfDate(row.lastCheckedOn, today),
  };
}

function searchableText(content: GuideContent): string[] {
  const items = [...(content.prepare ?? []), ...content.steps];
  return [
    content.summary,
    content.when.text,
    content.appliesTo,
    ...items.flatMap((item) => item.link ? [item.text, item.link.label] : [item.text]),
    ...(content.notes ?? []).map((note) => note.text),
    ...(content.ifPortalDown ? [content.ifPortalDown] : []),
    ...(content.portals ?? []).flatMap((portal) => [portal.name, portal.purpose]),
    ...(content.related ?? []).map((link) => link.label),
  ];
}

function fullText(row: GuideText, today: string): GuideTextDto {
  const content = row.content;
  return {
    ...listText(row, today),
    changeNote: row.changeNote,
    lastCheckedBy: row.lastCheckedBy,
    summary: content.summary,
    when: content.when,
    appliesTo: content.appliesTo,
    prepare: content.prepare ?? [],
    steps: content.steps,
    notes: content.notes ?? [],
    citations: content.citations ?? [],
    ifPortalDown: content.ifPortalDown ?? null,
    related: content.related ?? [],
    portals: content.portals ?? [],
  };
}
