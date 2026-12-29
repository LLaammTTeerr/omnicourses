import { describe, expect, expectTypeOf, it } from 'vitest';
import { GUIDE_CHECKER_MAX, type GuideFile, GUIDE_ID_MAX, GUIDE_TITLE_MAX } from './guide-file.js';
import { parseGuideSet, portalsMissingFromBoard, type TextRules, validateGuideFile, validateGuideSet } from './validate-guide.js';

const TODAY = '2026-12-07';

function published(overrides: Partial<GuideFile> = {}): GuideFile {
  return {
    id: 'zz-sample',
    lang: 'en',
    status: 'published',
    version: 1,
    changeNote: 'First version.',
    lastChecked: { on: '2026-11-01', by: 'Test team' },
    group: 'registration',
    title: 'Sample guide',
    keywords: ['sample'],
    summary: 'What the sample task is for.',
    when: { text: 'Each term.', announcement: { label: 'Announcement', url: 'https://example.com/news' } },
    appliesTo: 'All programs',
    portal: { name: 'Sample portal', url: 'https://portal.example.com/register', account: 'Student account' },
    steps: [{ text: 'Press “Sign in”.' }],
    ...overrides,
  };
}

function skeleton(overrides: Partial<GuideFile> = {}): GuideFile {
  return {
    ...published(),
    status: 'draft',
    changeNote: '',
    lastChecked: null,
    title: '',
    keywords: [],
    summary: '',
    when: { text: '' },
    appliesTo: '',
    portal: { name: '', url: 'https://portal.example.com', account: '' },
    steps: [],
    ...overrides,
  };
}

describe('validateGuideFile', () => {
  it('refuses a last-checked date after today, which would keep the guide fresh for ever (#431)', () => {
    expect(validateGuideFile(published({ lastChecked: { on: '2062-11-01', by: 'Test team' } }), TODAY)).toEqual([
      `zz-sample.en: lastChecked.on is after today (${TODAY}): write the day someone followed the guide on the portal`,
    ]);
    expect(validateGuideFile(published({ lastChecked: { on: TODAY, by: 'Test team' } }), TODAY)).toEqual([]);
  });

  it('refuses the day after today, the first future date', () => {
    expect(validateGuideFile(published({ lastChecked: { on: '2026-12-08', by: 'Test team' } }), TODAY)).toEqual([
      `zz-sample.en: lastChecked.on is after today (${TODAY}): write the day someone followed the guide on the portal`,
    ]);
  });

  it('gives the seed only problems, no files, for a guide checked in the future', () => {
    expect(parseGuideSet([published({ lastChecked: { on: '2026-12-08', by: 'Test team' } })], TODAY)).toEqual({
      problems: [`zz-sample.en: lastChecked.on is after today (${TODAY}): write the day someone followed the guide on the portal`],
    });
  });

  it('accepts a complete published file', () => {
    expect(validateGuideFile(published(), TODAY)).toEqual([]);
  });

  it('accepts a draft whose text is still empty', () => {
    expect(validateGuideFile(skeleton(), TODAY)).toEqual([]);
  });

  it('checks the identity of every file, drafts too', () => {
    expect(validateGuideFile(skeleton({ id: 'Register Courses' }), TODAY)).toEqual([
      'Register Courses.en: id must be lower-case words joined by hyphens, at most 64 characters',
    ]);
    expect(validateGuideFile(skeleton({ version: 0 }), TODAY)).toEqual(['zz-sample.en: version must be a whole number from 1']);
    expect(validateGuideFile(skeleton({ group: 'fees' as GuideFile['group'] }), TODAY)[0]).toMatch(/^zz-sample\.en: group must be one of /);
  });

  it('requires every field of guides plan §2 once published', () => {
    const problems = validateGuideFile(published({ title: ' ', summary: '', appliesTo: '', changeNote: '', keywords: [], steps: [] }), TODAY);
    expect(problems).toEqual([
      'zz-sample.en: changeNote is required',
      'zz-sample.en: title is required',
      'zz-sample.en: summary is required',
      'zz-sample.en: appliesTo is required',
      'zz-sample.en: keywords needs at least one word, and no empty ones',
      'zz-sample.en: steps needs at least one step',
    ]);
  });

  it('requires a real last-checked date and a name once published', () => {
    expect(validateGuideFile(published({ lastChecked: null }), TODAY)).toEqual([
      'zz-sample.en: lastChecked is required: the date and the name of whoever followed the guide on the portal',
    ]);
    expect(validateGuideFile(published({ lastChecked: { on: '2026-02-30', by: '' } }), TODAY)).toEqual([
      'zz-sample.en: lastChecked.on must be a date written YYYY-MM-DD',
      'zz-sample.en: lastChecked.by is required',
    ]);
  });

  it('accepts only https links and OmniCourse paths, drafts too', () => {
    for (const url of ['http://example.com', 'javascript:alert(1)', '//evil.example.com', '/\\evil.example.com', '/guides\\x', 'example.com']) {
      expect(validateGuideFile(skeleton({ related: [{ label: 'x', url }] }), TODAY)).toEqual([
        'zz-sample.en: related[0].url must be an https address or an OmniCourse path starting with /',
      ]);
    }
    expect(validateGuideFile(published({ related: [{ label: 'Transcript', url: '/transcript' }] }), TODAY)).toEqual([]);
    expect(validateGuideFile(skeleton({ portal: { name: '', url: '/guides', account: '' } }), TODAY)).toEqual([
      'zz-sample.en: portal.url must be an https address',
    ]);
  });

  it('accepts only https links for the sources of notes and citations, drafts too', () => {
    for (const url of ['/guides', 'http://example.com/qc.pdf', '//evil.example.com', 'https:// example.com']) {
      const file = skeleton({
        notes: [{ text: '', source: { kind: 'regulation', document: '', clause: '', url } }],
        citations: [{ document: '', clause: '', url }],
      });
      expect(validateGuideFile(file, TODAY)).toEqual([
        'zz-sample.en: notes[0].source.url must be an https address',
        'zz-sample.en: citations[0].url must be an https address',
      ]);
    }
  });

  it('refuses an https address that does not parse as a URL, drafts too', () => {
    for (const url of ['https://a:99999', 'https://[']) {
      expect(validateGuideFile(skeleton({ portal: { name: '', url, account: '' }, related: [{ label: 'x', url }] }), TODAY)).toEqual([
        'zz-sample.en: related[0].url must be an https address or an OmniCourse path starting with /',
        'zz-sample.en: portal.url must be an https address',
      ]);
    }
  });

  it('refuses a typed credit number (AGENTS.md hard rule 1)', () => {
    for (const text of ['Register up to 25 credits.', 'Đăng ký 14–25 TC mỗi kỳ.', 'Tối đa 20 tín chỉ.']) {
      expect(validateGuideFile(published({ summary: text }), TODAY)).toEqual([
        'zz-sample.en: summary types a credit number; cite the clause instead (AGENTS.md hard rule 1)',
      ]);
    }
    expect(validateGuideFile(published({ summary: 'You may register up to the credit cap for your program.' }), TODAY)).toEqual([]);
  });

  it('refuses a typed date (guides plan §3 rule 4) but not a regulation number', () => {
    expect(validateGuideFile(published({ steps: [{ text: 'Pay before 15/11.' }] }), TODAY)).toEqual([
      "zz-sample.en: steps[0].text types a date; link the school's announcement instead (guides plan §3 rule 4)",
    ]);
    expect(validateGuideFile(published({ when: { text: 'From 2026-11-15.' } }), TODAY)).toEqual([
      "zz-sample.en: when.text types a date; link the school's announcement instead (guides plan §3 rule 4)",
    ]);
    expect(validateGuideFile(published({ summary: 'Theo Thông tư 08/2021/TT-BGDĐT.' }), TODAY)).toEqual([]);
  });

  it('requires the parts of a note, a citation and a board entry once published', () => {
    const file = published({
      notes: [{ text: '', source: { kind: 'regulation', document: '', clause: 'Điều 7', url: 'https://example.com/qc.pdf' } }],
      citations: [{ document: 'Quy chế', clause: '', url: 'https://example.com/qc.pdf' }],
      portals: [{ name: 'Portal', url: 'https://portal.example.com', account: '', purpose: 'Registration' }],
    });
    expect(validateGuideFile(file, TODAY)).toEqual([
      'zz-sample.en: notes[0].text is required',
      'zz-sample.en: notes[0].source.document is required',
      'zz-sample.en: citations[0].clause is required',
      'zz-sample.en: portals[0].account is required',
    ]);
  });
});

describe('validateGuideSet', () => {
  it('refuses two files with the same id and language', () => {
    expect(validateGuideSet([published(), published()], TODAY)).toEqual(['zz-sample.en: two files have this id and language']);
  });

  it('requires both languages of a guide to agree on its group and portal', () => {
    const vi = published({ lang: 'vi' });
    expect(validateGuideSet([vi, published({ group: 'graduation' })], TODAY)).toEqual([
      'zz-sample: the vi and en files must have the same group',
    ]);
    expect(validateGuideSet([vi, published({ portal: { ...vi.portal, url: 'https://other.example.com' } })], TODAY)).toEqual([
      'zz-sample: the vi and en files must link the same portal.url',
    ]);
  });
});

describe('parseGuideSet', () => {
  it('types the set for loading only when every check passes, so a published file always has lastChecked', () => {
    expect(parseGuideSet([published()], TODAY)).toEqual({ files: [published()] });
    expect(parseGuideSet([published({ lastChecked: null })], TODAY)).toEqual({ problems: [expect.stringContaining('lastChecked is required')] });
  });
});

describe('portalsMissingFromBoard', () => {
  const board = published({
    id: 'accounts-and-portals',
    group: 'accounts-and-portals',
    portals: [{ name: 'Portal', url: 'https://portal.example.com', account: 'Student account', purpose: 'Registration' }],
  });

  it('accepts a guide whose portal host is on the published board', () => {
    expect(portalsMissingFromBoard([board, published()])).toEqual([]);
  });

  it('reports a guide whose portal is not on the board', () => {
    const elsewhere = published({ id: 'pay-tuition', portal: { name: 'Fees', url: 'https://fees.example.com/pay', account: 'Student account' } });
    expect(portalsMissingFromBoard([board, elsewhere])).toEqual(['pay-tuition.en: fees.example.com is not on the portal board']);
  });

  it('leaves an address that does not parse to the file checks, instead of throwing', () => {
    const typo = 'https://a:99999';
    const boardWithTypo = published({ ...board, portals: [...(board.portals ?? []), { name: 'Typo', url: typo, account: 'Student account', purpose: 'Typo' }] });
    const guideWithTypo = published({ id: 'pay-tuition', portal: { name: 'Fees', url: typo, account: 'Student account' } });
    expect(portalsMissingFromBoard([boardWithTypo, published(), guideWithTypo])).toEqual([]);
    expect(validateGuideSet([boardWithTypo, guideWithTypo], TODAY)).toEqual([
      'accounts-and-portals.en: portals[1].url must be an https address',
      'pay-tuition.en: portal.url must be an https address',
    ]);
  });

  it('checks nothing while no board is published', () => {
    expect(portalsMissingFromBoard([published()])).toEqual([]);
  });
});

describe('validateGuideFile, every field it promises to check', () => {
  const HTTPS_ONLY = 'must be an https address';
  const SAFE_LINK = 'must be an https address or an OmniCourse path starting with /';
  const CREDIT_NUMBER = 'types a credit number; cite the clause instead (AGENTS.md hard rule 1)';
  const DRAFTING_MARK = 'still holds a [CHECK] mark; confirm it on the portal, then remove the mark';
  const problemsOf = (file: GuideFile) => validateGuideFile(file, TODAY);
  const sampleProblems = (...problems: string[]) => problems.map((problem) => `zz-sample.en: ${problem}`);

  it('refuses a credit number written without a space or in the singular', () => {
    for (const summary of ['Take 20credits.', 'Đăng ký 4tc.', 'Take 1 credit more.']) {
      expect(problemsOf(published({ summary }))).toEqual(sampleProblems(`summary ${CREDIT_NUMBER}`));
    }
  });

  it('refuses a credit number written with a hyphen or in decomposed letters', () => {
    for (const summary of ['A 25-credit limit.', 'A 25–credit limit.', 'Tối đa 20 tín chỉ.'.normalize('NFD')]) {
      expect(problemsOf(published({ summary }))).toEqual(sampleProblems(`summary ${CREDIT_NUMBER}`));
    }
  });

  it('reads a spaced dash after a number as punctuation, not as a credit number', () => {
    for (const summary of ['Step 2 - credit card payment.', 'Bước 2 – tín chỉ được tính theo học phần.']) {
      expect(problemsOf(published({ summary }))).toEqual([]);
    }
  });

  it('refuses a credit number in every prose field a student reads', () => {
    const typed = '20 credits';
    const link = { label: typed, url: '/transcript' };
    const file = published({
      title: typed,
      appliesTo: typed,
      portal: { name: 'Sample portal', url: 'https://portal.example.com/register', account: typed },
      keywords: [typed],
      prepare: [{ text: typed }],
      notes: [{ text: typed, source: { kind: 'team' } }],
      ifPortalDown: typed,
      portals: [{ name: 'Portal', url: 'https://portal.example.com', account: typed, purpose: typed }],
      related: [link],
    });
    const fields = ['title', 'appliesTo', 'portal.account', 'keywords[0]', 'prepare[0].text', 'notes[0].text', 'ifPortalDown'];
    const boardAndLinks = ['portals[0].purpose', 'portals[0].account', 'related[0].label'];
    expect(problemsOf(file)).toEqual(sampleProblems(...[...fields, ...boardAndLinks].map((field) => `${field} ${CREDIT_NUMBER}`)));
  });

  it('refuses an unsafe address in every link, drafts too', () => {
    const unsafe = { label: 'x', url: 'javascript:alert(1)' };
    const file = skeleton({
      when: { text: '', announcement: unsafe },
      prepare: [{ text: '', link: unsafe }],
      steps: [{ text: '', link: unsafe }],
      related: [{ label: 'x', url: 'javascript:alert(1)//https://x' }],
    });
    const fields = ['when.announcement', 'prepare[0].link', 'steps[0].link', 'related[0]'];
    expect(problemsOf(file)).toEqual(sampleProblems(...fields.map((field) => `${field}.url ${SAFE_LINK}`)));
  });

  it('refuses a portal address that is not one https address, drafts too', () => {
    const file = skeleton({
      portal: { name: '', url: 'https://portal.example.com x', account: '' },
      portals: [{ name: '', url: 'http://portal.example.com', account: '', purpose: '' }],
    });
    expect(problemsOf(file)).toEqual(sampleProblems(`portal.url ${HTTPS_ONLY}`, `portals[0].url ${HTTPS_ONLY}`));
  });

  it('requires the label and the address of a published link', () => {
    expect(problemsOf(published({ related: [{ label: '', url: '' }] }))).toEqual(sampleProblems('related[0].label is required', 'related[0].url is required'));
  });

  it('refuses a blank keyword next to a real one once published', () => {
    expect(problemsOf(published({ keywords: ['sample', ' '] }))).toEqual(sampleProblems('keywords needs at least one word, and no empty ones'));
  });

  it(`accepts an id of ${GUIDE_ID_MAX} characters and refuses a longer one`, () => {
    const longest = 'a'.repeat(GUIDE_ID_MAX);
    expect(problemsOf(skeleton({ id: longest }))).toEqual([]);
    expect(problemsOf(skeleton({ id: `${longest}a` }))).toEqual([
      `${longest}a.en: id must be lower-case words joined by hyphens, at most ${GUIDE_ID_MAX} characters`,
    ]);
  });

  it('refuses a drafting mark in any text once published, and lets a draft keep it', () => {
    const marked = { steps: [{ text: 'Press “Lưu”. [CHECK: the label of the button]' }], portal: { name: '[Check: name]', url: 'https://portal.example.com', account: 'Student account' } };
    expect(problemsOf(published(marked))).toEqual(sampleProblems(...['portal.name', 'steps[0].text'].map((field) => `${field} ${DRAFTING_MARK}`)));
    expect(problemsOf(skeleton(marked))).toEqual([]);
  });

  it('refuses a drafting mark in the name of the checker, which readers see', () => {
    const lastChecked = { on: '2026-11-01', by: '[CHECK: name]' };
    expect(problemsOf(published({ lastChecked }))).toEqual(sampleProblems(`lastChecked.by ${DRAFTING_MARK}`));
    expect(problemsOf(skeleton({ lastChecked }))).toEqual([]);
  });

  it('asks for a rule for every field of every kind of a union, so none is left unchecked', () => {
    expectTypeOf<TextRules<{ kind: 'regulation'; quote?: string } | { kind: 'team' }>>().toHaveProperty('quote');
  });

  it('refuses a title or a name the database has no room for, counted in letters as the database does', () => {
    const lastChecked = { on: '2026-11-01', by: 'é'.repeat(GUIDE_CHECKER_MAX) };
    expect(problemsOf(published({ title: '🎓'.repeat(GUIDE_TITLE_MAX), lastChecked }))).toEqual([]);
    expect(problemsOf(published({ title: 'x'.repeat(GUIDE_TITLE_MAX + 1), lastChecked: { ...lastChecked, by: `${lastChecked.by}x` } }))).toEqual(
      sampleProblems(`lastChecked.by must be at most ${GUIDE_CHECKER_MAX} characters`, `title must be at most ${GUIDE_TITLE_MAX} characters`),
    );
  });

  it('refuses a language or a status the app does not know', () => {
    expect(problemsOf(skeleton({ lang: 'fr' as GuideFile['lang'] }))).toEqual(['zz-sample.fr: lang must be vi or en']);
    expect(problemsOf(skeleton({ status: 'live' as GuideFile['status'] }))).toEqual(sampleProblems('status must be draft, published or withdrawn'));
  });
});

describe('validateGuideSet, links between guides', () => {
  const opening = (id: string, overrides: Partial<GuideFile> = {}) => published({ steps: [{ text: 'See the other guide.', link: { label: 'Other guide', url: `/guides/${id}#steps` } }], ...overrides });
  const notPublished = (id: string) => [`zz-sample.en: steps[0].link.url opens the guide ${id}, which is not published in any language`];

  it('refuses a published guide that opens a draft, a withdrawn or a missing guide', () => {
    for (const target of [skeleton({ id: 'zz-other' }), skeleton({ id: 'zz-other', status: 'withdrawn' }), published({ id: 'zz-another' })]) {
      expect(validateGuideSet([opening('zz-other'), target], TODAY)).toEqual(notPublished('zz-other'));
    }
  });

  it('accepts a link to a guide published in the other language only, which opens with a note (UC-10 A8)', () => {
    expect(validateGuideSet([opening('zz-other'), published({ id: 'zz-other', lang: 'vi' })], TODAY)).toEqual([]);
  });

  it('lets a draft open another draft', () => {
    const steps = [{ text: '', link: { label: '', url: '/guides/zz-other' } }];
    expect(validateGuideSet([skeleton({ steps }), skeleton({ id: 'zz-other' })], TODAY)).toEqual([]);
  });
});

describe('validateGuideSet, drafts', () => {
  const otherPortal = { name: '', url: 'https://other.example.com', account: '' };

  it('lets a draft in one language link another portal than the published other language', () => {
    expect(validateGuideSet([published({ lang: 'vi' }), skeleton({ portal: otherPortal })], TODAY)).toEqual([]);
    expect(validateGuideSet([skeleton({ lang: 'vi', portal: otherPortal }), published()], TODAY)).toEqual([]);
  });

  it('leaves a draft whose portal is not on the board out of the board check', () => {
    const board = published({
      id: 'accounts-and-portals',
      group: 'accounts-and-portals',
      portals: [{ name: 'Portal', url: 'https://portal.example.com', account: 'Student account', purpose: 'Registration' }],
    });
    expect(portalsMissingFromBoard([board, skeleton({ id: 'pay-tuition', portal: otherPortal })])).toEqual([]);
  });
});
