import { describe, expect, it, vi } from 'vitest';
import { User } from '../users/user.entity.js';
import { CsvImportController } from './csv-import.controller.js';
import type { ImportConfirmRequestDto, ImportPreviewRequestDto } from './csv-import.dto.js';
import { CsvImportService } from './csv-import.service.js';

const user = { id: '00000000-0000-4000-8000-0000000000aa' } as User;
const P = '00000000-0000-4000-8000-0000000000bb';
const C = '00000000-0000-4000-8000-0000000000cc';
const preview = { csv: 'code\nZZ101' } as ImportPreviewRequestDto;
const confirm = { csv: 'code\nZZ101', reviewVersion: 'v1' } as ImportConfirmRequestDto;

function setup() {
  const imports = {
    previewCatalog: vi.fn().mockResolvedValue({ kind: 'catalog' }),
    confirmCatalog: vi.fn().mockResolvedValue({ kind: 'saved' }),
    previewLinks: vi.fn().mockResolvedValue({ kind: 'links' }),
    confirmLinks: vi.fn().mockResolvedValue({ kind: 'saved' }),
  };
  return { imports, controller: new CsvImportController(imports as unknown as CsvImportService) };
}

describe('CsvImportController', () => {
  it('previews and confirms a catalog file for the signed-in user', async () => {
    const { imports, controller } = setup();
    await expect(controller.previewCatalog(user, preview)).resolves.toEqual({ kind: 'catalog' });
    await expect(controller.confirmCatalog(user, confirm)).resolves.toEqual({ kind: 'saved' });
    expect(imports.previewCatalog).toHaveBeenCalledWith(user.id, preview);
    expect(imports.confirmCatalog).toHaveBeenCalledWith(user.id, confirm);
  });

  it('previews and confirms a file of course links for one cohort', async () => {
    const { imports, controller } = setup();
    await expect(controller.previewLinks(user, P, C, preview)).resolves.toEqual({ kind: 'links' });
    await expect(controller.confirmLinks(user, P, C, confirm)).resolves.toEqual({ kind: 'saved' });
    expect(imports.previewLinks).toHaveBeenCalledWith(user.id, P, C, preview);
    expect(imports.confirmLinks).toHaveBeenCalledWith(user.id, P, C, confirm);
  });

  it('passes a stale review on to the caller', async () => {
    const { imports, controller } = setup();
    imports.confirmCatalog.mockRejectedValueOnce(new Error('impact_changed'));
    await expect(controller.confirmCatalog(user, confirm)).rejects.toThrow('impact_changed');
  });
});
