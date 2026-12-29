import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const MIGRATIONS_FOLDER = `${__dirname}/migrations`;
const MIGRATION_FILE_PATTERN = /^\d{13}-.+\.ts$/;

const APPLIED_MIGRATION_SHA256: Readonly<Record<string, string>> = {
  '1761696000000-create-users-and-sessions.ts': 'b591b33835e08bb4c0b718c2a0393352376e93d2a9b00aa7daeaf9a92ca94846',
  '1792800000000-create-ai-usage.ts': '50993c9d8d035b980974a8106df3cf5322e20614380a377b01419952e6f3c2b8',
  '1792886400000-add-users-deletion-requested-at.ts': 'dcc247fdcd2bd3122a1ee14aca238f5cc3ffb4ad064e7247528c404224a3d45b',
  '1792912952302-create-curriculum-course-schema.ts': '648cefe1a605320f8d3f8ec5a9b5de9b8bd98017f3414a399606021353dfb483',
  '1793159431000-create-transcript-rows.ts': '94ed8d01ca2449dd57d0eb0cdcc326aab433db6c6a875bee1ed5f62baf41b2ca',
  '1793872582380-create-guides.ts': '0c36286660b038a7785588ffc30dddd6140ac2d1c36d0ed07ea4679645c0d532',
  '1794216390492-create-onboarding-answers.ts': '64597ffd6ba00b1033d6d226dcc4c11ddf82f6e46b3e5371d035ad690ec34e53',
  '1794218005469-create-plans.ts': 'f3f63287bd5bd0fb035e7da08d5aeb08b98a23c74910744c67f9ce69de24b2e2',
  '1794230000000-create-curriculum-admin.ts': '7d1808c88f5e0857fdbdcaa775485a154cb7bf88666a993c393f796e01c71105',
  '1794300000000-add-audit-rules-to-curriculum.ts': 'a0dcc2786ef78120a5be3658abad9e20d85ea5acb6b1598ceb387606a6bf8ec2',
  '1794500000000-create-academic-calendar.ts': '352404b511e1825ad84b70e651e2dcae29ef17cdda858082a577928fa56b8719',
  '1795564800000-create-plan-shares.ts': '40556287104bb1ecca719f63b5f6068b31070e39b45a841bd9c6ee2dabd697b1',
  '1795575059760-create-notifications.ts': 'c8b6b332dc34e1527f8c862330d6070297ec588056140d3dea86b7ba1da147a3',
  '1795600000000-harden-constraints-and-indexes.ts': '4eba648c1f087309aecb2c666b6d2883eb1e443546c68578d4645060332d443b',
  '1795600000001-create-sign-in-attempts.ts': '5d03dccb7019b0e621740e63f563ec0c17e903858aa42c1c22c64ddfc948901c',
  '1795700000000-add-users-student-id-and-class-name.ts': '583798bf5ad5c7fe811a8bbe6ef15d1f30befddb70dd6525c67700aa6afa0cd2',
  '1795800000000-add-sessions-previous-token-hash.ts': '6eb826918597583309d19c1bae03fd3f63fe12ce8bdaf76c4ba2e9573c88cc23',
  '1795900000000-create-advisor-consents.ts': '3a1255efc2c17b351e9ce630829cc319ebd486262f2e5cad85cdc5d193e2583c',
  '1796000000000-add-ai-usage-finished-at.ts': '834acb4f104d762e20bc1acf4741f390fdb0d090e4fb5c275c943b8ae3c3560c',
  '1796100000000-add-course-registration-rules-and-group-options.ts': '6af1eb96db6eb4b4a9490649dbd074dd384c4233b0395799e918ad5105cf2f6a',
  '1796200000000-add-course-registration-rule-directly-after.ts': '8ec2b8f7edbdc1009dcb288b2096fa2ced0946d50c534ab95c638d7e7be7de4c',
  '1796300000000-add-curriculums-offered.ts': '0bee997c42b6fc1acf934afb0c5d6013cf11f423a93856d453c8d5b5902ecf10',
  '1796400000000-add-requirement-group-english-texts.ts': 'd939b8fa3c6d7dc3876c88756a420cca80bd6d867661c1a3c0089b7f971f78aa',
  '1796500000000-add-session-last-used-at.ts': 'ff7882eacce5c03a8e13fad4e0f42a8913058af5047a475c448607f92976a453',
  '1796600000000-clear-advisor-consents.ts': '7aebd7f9aea591bb1c30568245715e14cfc0fdf78cac77afe37a75e9560e56db',
  '1796700000000-create-transcript-component-scores.ts': '2109e580b14113822df9c052ec7b37adfabf8025b28e7eaec9d91044544ab676',
  '1796800000000-create-email-links.ts': '62a14cb19f6a5cd6b1a94d5a2cfd6a5eb4b95e3169870ed38924ee7072c21668',
};

const migrationFiles = readdirSync(MIGRATIONS_FOLDER).filter((name) => MIGRATION_FILE_PATTERN.test(name));
const withLfLineEndings = (text: string) => text.replace(/\r\n/g, '\n');
const sha256OfText = (text: string) => createHash('sha256').update(withLfLineEndings(text)).digest('hex');
const sha256Of = (name: string) => sha256OfText(readFileSync(`${MIGRATIONS_FOLDER}/${name}`, 'utf8'));

describe('applied migrations', () => {
  it.each(migrationFiles)('%s has a pin, since a migration that may already have run is never edited: add a new migration instead, and a new migration adds its own pin', (name) => {
    expect(APPLIED_MIGRATION_SHA256, name).toHaveProperty([name]);
  });

  it.each(migrationFiles)('%s is the file that was pinned', (name) => {
    expect(sha256Of(name), name).toBe(APPLIED_MIGRATION_SHA256[name]);
  });

  it('hashes a copy with CRLF line endings to the same pin', () => {
    const name = migrationFiles[0]!;
    const crlfCopy = readFileSync(`${MIGRATIONS_FOLDER}/${name}`, 'utf8').replace(/\n/g, '\r\n');
    expect(sha256OfText(crlfCopy)).toBe(APPLIED_MIGRATION_SHA256[name]);
  });

  it('pins no file that is gone', () => {
    expect(Object.keys(APPLIED_MIGRATION_SHA256).filter((name) => !migrationFiles.includes(name))).toEqual([]);
  });
});
