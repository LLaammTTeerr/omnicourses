import { BadRequestException, ConflictException } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { duplicateInternship, importRejected, prerequisiteCycle } from './admin-errors.js';
import { REFERENCES } from './references.js';

const body = (error: { getResponse(): string | object }) => JSON.stringify(error.getResponse());

const samples: unknown = JSON.parse(readFileSync(join(__dirname, '..', '..', 'test', 'fixtures', 'admin-references.json'), 'utf8'));

describe('REFERENCES', () => {
  it('builds the sentences of test/fixtures/admin-references.json, which the admin screen reads', () => {
    expect([
      REFERENCES.links('ZZ101'),
      REFERENCES.requires('ZZ201', 'ZZ101'),
      REFERENCES.ownPrerequisites('ZZ101'),
      REFERENCES.ownTerms('ZZ101'),
      REFERENCES.ownRegistrationRules('ZZ101'),
      REFERENCES.groupOption('ZZ101'),
      REFERENCES.followedBy('ZZ202', 'ZZ101'),
      REFERENCES.internship('ZZ404'),
      REFERENCES.linkedIn('ZZ-PROG-2024'),
      REFERENCES.groupPlans(2),
      REFERENCES.groupPlans(null),
      REFERENCES.counted(3, 'prerequisiteLists'),
      REFERENCES.counted(3, 'requiredBy'),
      REFERENCES.counted(3, 'offeringTerms'),
      REFERENCES.counted(3, 'transcriptRows'),
      REFERENCES.counted(3, 'plans'),
      REFERENCES.counted(3, 'registrationRules'),
      REFERENCES.counted(3, 'groupOptions'),
      REFERENCES.counted(3, 'followedBy'),
    ]).toEqual(samples);
  });
});

describe('coded admin errors', () => {
  it('puts the cycle of a prerequisite cycle before the message', () => {
    const error = prerequisiteCycle(['A', 'B', 'A']);
    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.getStatus()).toBe(400);
    expect(body(error)).toBe('{"statusCode":400,"code":"prerequisite_cycle","cycle":["A","B","A"],"message":"Prerequisite cycle: A → B → A"}');
  });

  it('names the internship already recorded in a duplicate_internship conflict, as a reference sentence', () => {
    const error = duplicateInternship('ZZ404');
    expect(error).toBeInstanceOf(ConflictException);
    expect(body(error)).toBe(
      '{"statusCode":409,"code":"duplicate_internship","message":"ZZ404 is already the internship of this curriculum; clear that first","references":["ZZ404 is the internship"]}',
    );
  });

  it('puts the row errors of a rejected import after the message', () => {
    const error = importRejected('Bad file', [{ record: 2, field: null, rule: 'csvMalformed', values: {}, message: 'wrong' }]);
    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.getStatus()).toBe(400);
    expect(body(error)).toBe('{"statusCode":400,"code":"validation_failed","message":"Bad file","errors":[{"record":2,"field":null,"rule":"csvMalformed","values":{},"message":"wrong"}]}');
  });
});
