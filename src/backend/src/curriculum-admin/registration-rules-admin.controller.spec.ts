import { describe, expect, it, vi } from 'vitest';
import { User } from '../users/user.entity.js';
import { RegistrationRulesAdminController } from './registration-rules-admin.controller.js';
import type { RegistrationRulesAdminService } from './registration-rules-admin.service.js';

const user = { id: '00000000-0000-4000-8000-0000000000aa' } as User;
const P = '00000000-0000-4000-8000-0000000000bb';
const C = '00000000-0000-4000-8000-0000000000cc';
const G = '00000000-0000-4000-8000-0000000000dd';
const CODE = 'ZZ101';
const body = { synthetic: true };

const ROUTES = [
  ['setRegistrationRule', [P, C, CODE, body]],
  ['clearRegistrationRule', [P, C, CODE, body]],
  ['setGroupOptions', [P, C, G, body]],
] as const;

describe('RegistrationRulesAdminController', () => {
  it.each(ROUTES)('%s hands the user, the path ids and the body to the service, in order', async (method, args) => {
    const rules = Object.fromEntries(ROUTES.map(([name]) => [name, vi.fn().mockResolvedValue(body)]));
    const controller = new RegistrationRulesAdminController(rules as unknown as RegistrationRulesAdminService);
    const call = controller[method] as (...parameters: unknown[]) => Promise<unknown>;
    await expect(call.call(controller, user, ...args)).resolves.toBe(body);
    expect(rules[method]).toHaveBeenCalledWith(user.id, ...args);
  });
});
