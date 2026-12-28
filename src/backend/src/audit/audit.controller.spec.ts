import { describe, expect, it, vi } from 'vitest';
import { RulesService } from '../rules/rules.service.js';
import type { TranscriptRowsDto } from '../transcript/transcript.dto.js';
import { User } from '../users/user.entity.js';
import { AuditController } from './audit.controller.js';
import type { AuditQueryDto } from './audit.dto.js';

const user = { id: '00000000-0000-4000-8000-0000000000aa' } as User;
const audit = { graduation: { status: 'in_progress' } };

function setup(outcome: unknown = { status: 'ok', audit }) {
  const rules = { auditFor: vi.fn().mockResolvedValue(outcome) };
  return { rules, controller: new AuditController(rules as unknown as RulesService) };
}

describe('AuditController', () => {
  it('audits the whole transcript when no term is asked for', async () => {
    const { rules, controller } = setup();
    await expect(controller.get(user, {} as AuditQueryDto)).resolves.toBe(audit);
    expect(rules.auditFor).toHaveBeenCalledWith(user.id, null);
  });

  it('audits as of a term when both its year and number are sent', async () => {
    const { rules, controller } = setup();
    await controller.get(user, { asOfYear: 2025, asOfNumber: 2 } as AuditQueryDto);
    expect(rules.auditFor).toHaveBeenCalledWith(user.id, { year: 2025, number: 2 });
  });

  it('audits the whole transcript when only one half of the term is sent', async () => {
    const { rules, controller } = setup();
    await controller.get(user, { asOfYear: 2025 } as AuditQueryDto);
    await controller.get(user, { asOfNumber: 2 } as AuditQueryDto);
    expect(rules.auditFor.mock.calls.map((call) => call[1])).toEqual([null, null]);
  });

  it('previews the audit of the rows it is sent, for the signed-in student', async () => {
    const { rules, controller } = setup();
    const rows = [{ courseCode: 'ZZ101' }] as unknown as TranscriptRowsDto['rows'];
    await expect(controller.preview(user, { rows })).resolves.toBe(audit);
    expect(rules.auditFor).toHaveBeenCalledExactlyOnceWith(user.id, null, rows);
  });

  it('answers 409 onboarding_required while onboarding is not finished', async () => {
    const { controller } = setup({ status: 'onboarding_required' });
    await expect(controller.get(user, {} as AuditQueryDto)).rejects.toMatchObject({ status: 409 });
  });

  it('answers 409 curriculum_not_found and names the program and cohort', async () => {
    const { controller } = setup({ status: 'curriculum_not_found', programCode: 'ZZPROG', cohortYear: 2024 });
    const failure = await controller.get(user, {} as AuditQueryDto).catch((error: unknown) => error);
    expect(failure).toMatchObject({ status: 409 });
    expect(JSON.stringify((failure as { getResponse(): unknown }).getResponse())).toContain('ZZPROG cohort 2024');
  });
});
