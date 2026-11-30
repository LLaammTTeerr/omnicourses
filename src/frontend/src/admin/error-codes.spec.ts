import { describe, expect, it } from 'vitest';
import { ADMIN_ACCESS_ERROR_CODES as BACKEND_ADMIN_ACCESS } from '../../../backend/src/admin-access/admin-access-error-codes.js';
import { COMMON_ERROR_CODES as BACKEND_COMMON } from '../../../backend/src/common/error-codes.js';
import { CURRICULUM_ADMIN_ERROR_CODES as BACKEND_CURRICULUM_ADMIN } from '../../../backend/src/curriculum-admin/admin-error-codes.js';
import { ADMIN_ACCESS_ERROR_CODES, COMMON_ERROR_CODES, CURRICULUM_ADMIN_ERROR_CODES } from './error-codes.js';

describe('the error codes the admin screens compare against', () => {
  it.each([
    ['common', COMMON_ERROR_CODES, BACKEND_COMMON],
    ['curriculum-admin', CURRICULUM_ADMIN_ERROR_CODES, BACKEND_CURRICULUM_ADMIN],
    ['admin-access', ADMIN_ACCESS_ERROR_CODES, BACKEND_ADMIN_ACCESS],
  ])('are the codes the server answers for %s', (_feature, frontend, backend) => {
    expect(frontend).toEqual(backend);
  });
});
