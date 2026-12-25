import { describe, expect, it, vi } from 'vitest';
import { User } from '../users/user.entity.js';
import { CurriculumAdminController } from './curriculum-admin.controller.js';
import { CurriculumAdminService } from './curriculum-admin.service.js';

const user = { id: '00000000-0000-4000-8000-0000000000aa' } as User;
const P = '00000000-0000-4000-8000-0000000000bb';
const C = '00000000-0000-4000-8000-0000000000cc';
const G = '00000000-0000-4000-8000-0000000000dd';
const CODE = 'ZZ101';
const body = { synthetic: true };

const ROUTES = [
  ['createGroup', 'createGroup', [P, C, body]],
  ['updateGroup', 'updateGroup', [P, C, G, body]],
  ['deleteGroup', 'deleteGroup', [P, C, G]],
  ['linkCourse', 'linkCourse', [P, C, G, CODE]],
  ['unlinkCourse', 'unlinkCourse', [P, C, G, CODE]],
  ['setPrerequisites', 'setPrerequisites', [P, C, CODE, body]],
  ['clearPrerequisites', 'clearPrerequisites', [P, C, CODE, body]],
  ['setOfferingTerms', 'setOfferingTerms', [P, C, CODE, body]],
  ['clearOfferingTerms', 'clearOfferingTerms', [P, C, CODE, body]],
] as const;

function setup() {
  const admin = Object.fromEntries([...ROUTES.map(([, method]) => [method, vi.fn().mockResolvedValue(body)]), ['editablePrograms', vi.fn().mockResolvedValue([{ id: P }])], ['ownGrants', vi.fn().mockResolvedValue(body)]]);
  return { admin, controller: new CurriculumAdminController(admin as unknown as CurriculumAdminService) };
}

describe('CurriculumAdminController', () => {
  it('lists the programs the signed-in user may edit', async () => {
    const { admin, controller } = setup();
    await expect(controller.programs(user)).resolves.toEqual({ programs: [{ id: P }] });
    expect(admin.editablePrograms).toHaveBeenCalledWith(user.id);
  });

  it('lists no editable programs as an empty list', async () => {
    const { admin, controller } = setup();
    admin.editablePrograms!.mockResolvedValueOnce([]);
    await expect(controller.programs(user)).resolves.toEqual({ programs: [] });
  });

  it('shows the grants of the signed-in user', async () => {
    const { admin, controller } = setup();
    await expect(controller.grants(user)).resolves.toBe(body);
    expect(admin.ownGrants).toHaveBeenCalledWith(user.id);
  });

  it.each(ROUTES)('%s hands the user, the path ids and the body to the service, in order', async (name, method, args) => {
    const { admin, controller } = setup();
    const call = controller[name] as (...parameters: unknown[]) => Promise<unknown>;
    await expect(call.call(controller, user, ...args)).resolves.toBe(body);
    expect(admin[method]).toHaveBeenCalledWith(user.id, ...args);
  });

  it('passes a refusal on to the caller', async () => {
    const { admin, controller } = setup();
    admin.deleteGroup!.mockRejectedValueOnce(new Error('referenced_item'));
    await expect(controller.deleteGroup(user, P, C, G)).rejects.toThrow('referenced_item');
  });
});
