import { describe, expect, it, vi } from 'vitest';
import { User } from '../users/user.entity.js';
import { CatalogAdminController } from './catalog-admin.controller.js';
import type { CreateCourseDto, UpdateCourseDto } from './catalog-admin.dto.js';
import { CatalogAdminService } from './catalog-admin.service.js';

const user = { id: '00000000-0000-4000-8000-0000000000aa' } as User;
const course = { code: 'ZZ101' };

function setup() {
  const catalog = { createCourse: vi.fn().mockResolvedValue(course), updateCourse: vi.fn().mockResolvedValue(course), deleteCourse: vi.fn().mockResolvedValue(undefined) };
  return { catalog, controller: new CatalogAdminController(catalog as unknown as CatalogAdminService) };
}

describe('CatalogAdminController', () => {
  it('creates a course as the signed-in user', async () => {
    const { catalog, controller } = setup();
    const dto = { code: 'ZZ101' } as CreateCourseDto;
    await expect(controller.create(user, dto)).resolves.toBe(course);
    expect(catalog.createCourse).toHaveBeenCalledWith(user.id, dto);
  });

  it('updates a course by code', async () => {
    const { catalog, controller } = setup();
    const dto = { credits: 4 } as UpdateCourseDto;
    await expect(controller.update(user, 'ZZ101', dto)).resolves.toBe(course);
    expect(catalog.updateCourse).toHaveBeenCalledWith(user.id, 'ZZ101', dto);
  });

  it('deletes a course and answers nothing', async () => {
    const { catalog, controller } = setup();
    await expect(controller.delete(user, 'ZZ101')).resolves.toBeUndefined();
    expect(catalog.deleteCourse).toHaveBeenCalledWith(user.id, 'ZZ101');
  });

  it('passes a conflict on to the caller', async () => {
    const { catalog, controller } = setup();
    catalog.deleteCourse.mockRejectedValueOnce(new Error('referenced_item'));
    await expect(controller.delete(user, 'ZZ101')).rejects.toThrow('referenced_item');
  });
});
