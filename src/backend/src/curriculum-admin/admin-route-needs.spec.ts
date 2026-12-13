import { describe, expect, it, vi } from 'vitest';
import type { DataSource } from 'typeorm';
import type { AdminWriteService } from '../admin-access/admin-write.service.js';
import type { RegistrationRuleDto } from '../curriculum/curriculum.dto.js';
import type { CreateCourseDto, UpdateCourseDto } from './catalog-admin.dto.js';
import { CatalogAdminService } from './catalog-admin.service.js';
import type { CreateRequirementGroupDto, SetGroupOptionsDto, SetOfferingTermsDto, SetPrerequisitesDto, UpdateRequirementGroupDto } from './curriculum-admin.dto.js';
import { CurriculumAdminService } from './curriculum-admin.service.js';
import type { CreateCohortDto, CreateProgramDto, UpdateCohortDto, UpdateProgramDto } from './program-admin.dto.js';
import { ProgramAdminService } from './program-admin.service.js';
import { RegistrationRulesAdminService } from './registration-rules-admin.service.js';

const CALLER = '00000000-0000-4000-8000-0000000000aa';
const PROGRAM = '00000000-0000-4000-8000-0000000000bb';
const COHORT = '00000000-0000-4000-8000-0000000000cc';
const GROUP = '00000000-0000-4000-8000-0000000000dd';
const PROGRAM_GRANT = { program: PROGRAM };
const CATALOG_MAINTAINER = { permission: 'catalog_maintainer' };
const ACCESS_MANAGER = { permission: 'access_manager' };
const NO_RULE: RegistrationRuleDto = { earliest: null, creditMinimum: null, isInternship: false, directlyAfter: null };

function services() {
  const run = vi.fn(async () => undefined);
  const read = vi.fn(async () => undefined);
  const writes = { run, read } as unknown as AdminWriteService;
  return {
    run,
    read,
    catalog: new CatalogAdminService(writes),
    curriculum: new CurriculumAdminService({} as DataSource, writes),
    programs: new ProgramAdminService(writes),
    rules: new RegistrationRulesAdminService(writes),
  };
}

type Services = ReturnType<typeof services>;

const WRITES: [string, (s: Services) => Promise<unknown>, object][] = [
  ['createCourse', (s) => s.catalog.createCourse(CALLER, { code: 'ZZ101' } as CreateCourseDto), CATALOG_MAINTAINER],
  ['updateCourse', (s) => s.catalog.updateCourse(CALLER, 'ZZ101', {} as UpdateCourseDto), CATALOG_MAINTAINER],
  ['deleteCourse', (s) => s.catalog.deleteCourse(CALLER, 'ZZ101'), CATALOG_MAINTAINER],
  ['createProgram', (s) => s.programs.createProgram(CALLER, {} as CreateProgramDto), ACCESS_MANAGER],
  ['updateProgram', (s) => s.programs.updateProgram(CALLER, PROGRAM, {} as UpdateProgramDto), PROGRAM_GRANT],
  ['createCohort', (s) => s.programs.createCohort(CALLER, PROGRAM, {} as CreateCohortDto), PROGRAM_GRANT],
  ['updateCohort', (s) => s.programs.updateCohort(CALLER, PROGRAM, COHORT, {} as UpdateCohortDto), PROGRAM_GRANT],
  ['createGroup', (s) => s.curriculum.createGroup(CALLER, PROGRAM, COHORT, {} as CreateRequirementGroupDto), PROGRAM_GRANT],
  ['updateGroup', (s) => s.curriculum.updateGroup(CALLER, PROGRAM, COHORT, GROUP, {} as UpdateRequirementGroupDto), PROGRAM_GRANT],
  ['deleteGroup', (s) => s.curriculum.deleteGroup(CALLER, PROGRAM, COHORT, GROUP), PROGRAM_GRANT],
  ['linkCourse', (s) => s.curriculum.linkCourse(CALLER, PROGRAM, COHORT, GROUP, 'ZZ101'), PROGRAM_GRANT],
  ['unlinkCourse', (s) => s.curriculum.unlinkCourse(CALLER, PROGRAM, COHORT, GROUP, 'ZZ101'), PROGRAM_GRANT],
  ['setPrerequisites', (s) => s.curriculum.setPrerequisites(CALLER, PROGRAM, COHORT, 'ZZ101', { prerequisites: [] } as SetPrerequisitesDto), PROGRAM_GRANT],
  ['clearPrerequisites', (s) => s.curriculum.clearPrerequisites(CALLER, PROGRAM, COHORT, 'ZZ101'), PROGRAM_GRANT],
  ['setOfferingTerms', (s) => s.curriculum.setOfferingTerms(CALLER, PROGRAM, COHORT, 'ZZ101', { terms: [1] } as SetOfferingTermsDto), PROGRAM_GRANT],
  ['clearOfferingTerms', (s) => s.curriculum.clearOfferingTerms(CALLER, PROGRAM, COHORT, 'ZZ101'), PROGRAM_GRANT],
  ['setRegistrationRule', (s) => s.rules.setRegistrationRule(CALLER, PROGRAM, COHORT, 'ZZ101', NO_RULE), PROGRAM_GRANT],
  ['clearRegistrationRule', (s) => s.rules.clearRegistrationRule(CALLER, PROGRAM, COHORT, 'ZZ101'), PROGRAM_GRANT],
  ['setGroupOptions', (s) => s.rules.setGroupOptions(CALLER, PROGRAM, COHORT, GROUP, { options: [] } as SetGroupOptionsDto), PROGRAM_GRANT],
];

const READS: [string, (s: Services) => Promise<unknown>, object][] = [
  ['listCohorts', (s) => s.programs.listCohorts(CALLER, PROGRAM), PROGRAM_GRANT],
  ['getCohort', (s) => s.programs.getCohort(CALLER, PROGRAM, COHORT), PROGRAM_GRANT],
];

describe('curriculum administration asks for the grant its route needs', () => {
  it.each(WRITES)('%s writes only for a caller holding the grant', async (_name, call, need) => {
    const s = services();
    await call(s);
    expect(s.run).toHaveBeenCalledExactlyOnceWith(CALLER, need, expect.any(Function));
  });

  it.each(READS)('%s reads only for a caller holding the grant', async (_name, call, need) => {
    const s = services();
    await call(s);
    expect(s.read).toHaveBeenCalledExactlyOnceWith(CALLER, need, expect.any(Function));
  });
});
