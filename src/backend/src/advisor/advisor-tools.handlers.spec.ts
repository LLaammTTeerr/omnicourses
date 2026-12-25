import { Logger } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { ChatTool } from '../ai/llm.service.js';
import type { PublishedGuide } from './advisor-sources.js';
import { advisorTools, matchGuides, TurnEvidence } from './advisor-tools.js';
import { corpusIndex } from './retrieval/regulation-corpus.js';
import { FixedAuditSource, FixedCourseSource, FixedGuideSource, FixedPlanIssuesSource, FixedRecordSource, SYNTHETIC_COURSE, TEST_USER_ID } from './testing/advisor-test-kit.js';

const index = corpusIndex();

function toolsFor(evidence = new TurnEvidence()): Record<string, ChatTool<any>> {
  const deps = { index, records: new FixedRecordSource(), audits: new FixedAuditSource(), planIssues: new FixedPlanIssuesSource(), courses: new FixedCourseSource(), guides: new FixedGuideSource() };
  return Object.fromEntries(advisorTools(deps, TEST_USER_ID, false, evidence, async () => false).map((t) => [t.name, t]));
}

describe('search_regulations', () => {
  it('returns each passage found with its id, label, document, place, pages and text, and keeps it as evidence', async () => {
    const evidence = new TurnEvidence();
    const query = 'how many credits can I take per term';
    const result = await toolsFor(evidence).search_regulations!.handler({ query });
    const expected = index.search(query, 5).hits.map((h) => h.clause);
    expect(expected.length).toBeGreaterThan(0);
    expect(result).toEqual(
      expected.map((c) => ({
        id: c.id,
        label: c.label,
        document: c.documentShortName,
        place: c.article ? `Điều ${c.article.number}. ${c.article.title}` : c.title,
        pages: c.pages,
        text: c.text,
      })),
    );
    expect([...evidence.clauses.keys()]).toEqual(expected.map((c) => c.id));
  });

  it.each(['search_regulations', 'find_guide'])('%s refuses a query of spaces only', (name) => {
    expect(toolsFor()[name]!.schema.safeParse({ query: '   ' }).success).toBe(false);
  });
});

describe('get_course', () => {
  it('accepts a course code with spaces around it and trims them', () => {
    expect(toolsFor().get_course!.schema.safeParse({ code: ' csc10001 ' })).toEqual({ success: true, data: { code: 'csc10001' } });
  });

  it.each(['ABCDE10001', 'CSC100012', 'CSC10001x'])('refuses %j, which is not a whole course code', (code) => {
    expect(toolsFor().get_course!.schema.safeParse({ code }).success).toBe(false);
  });

  it('returns a catalogue course with the id of its fact, and keeps the fact as evidence', async () => {
    const evidence = new TurnEvidence();
    const result = await toolsFor(evidence).get_course!.handler({ code: SYNTHETIC_COURSE.code.toLowerCase() });
    expect(result).toEqual({ found: true, course: SYNTHETIC_COURSE, factIds: [`course:${SYNTHETIC_COURSE.code}`] });
    expect([...evidence.facts.keys()]).toEqual([`course:${SYNTHETIC_COURSE.code}`]);
  });

  it('says a course outside the catalogue was not found, under its code in capitals, with no fact', async () => {
    const evidence = new TurnEvidence();
    await expect(toolsFor(evidence).get_course!.handler({ code: 'zzz999' })).resolves.toEqual({ found: false, code: 'ZZZ999', factIds: [] });
    expect(evidence.facts.size).toBe(0);
  });
});

describe('an engine that fails inside a tool', () => {
  it('leaves a log line that names the check and the kind of failure, never its message', async () => {
    const logged = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const fail = async () => {
      throw new TypeError('SECRET_ROW_VALUE');
    };
    const deps = { index, records: new FixedRecordSource(), audits: { auditFor: fail }, planIssues: { issuesFor: fail }, courses: new FixedCourseSource(), guides: new FixedGuideSource() };
    const tool = advisorTools(deps, TEST_USER_ID, true, new TurnEvidence(), async () => true).find((t) => t.name === 'get_my_plan_issues')!;
    await expect(tool.handler({})).resolves.toMatchObject({ audit: { reason: 'check_failed' }, issues: { reason: 'check_failed' } });
    expect(logged.mock.calls.map(([line]) => line)).toEqual(['Advisor audit check failed: TypeError', 'Advisor plan check failed: TypeError']);
    expect(JSON.stringify(logged.mock.calls)).not.toContain('SECRET_ROW_VALUE');
    logged.mockRestore();
  });
});

describe('matchGuides', () => {
  it('reads each keyword of a guide as its own words', () => {
    const portal: PublishedGuide = { id: 'zz-portal', texts: { en: { title: 'Portal account', keywords: ['password', 'reset'], version: 1, outOfDate: false } } };
    expect(matchGuides('reset', [portal])).toEqual([portal]);
    expect(matchGuides('password', [portal])).toEqual([portal]);
  });
});
