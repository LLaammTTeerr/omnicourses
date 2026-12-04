import { describe, expect, it, vi } from 'vitest';
import { GuidesController } from './guides.controller.js';
import type { GuideDto, GuideListItemDto } from './guides.dto.js';
import { GuidesService } from './guides.service.js';

function setup() {
  const guides = { list: vi.fn().mockResolvedValue([{ id: 'zz-guide' } as GuideListItemDto]), get: vi.fn().mockResolvedValue({ id: 'zz-guide' } as GuideDto) };
  return { guides, controller: new GuidesController(guides as unknown as GuidesService) };
}

describe('GuidesController', () => {
  it('lists the published guides', async () => {
    const { controller } = setup();
    await expect(controller.list()).resolves.toEqual({ guides: [{ id: 'zz-guide' }] });
  });

  it('lists no guides as an empty list', async () => {
    const { guides, controller } = setup();
    guides.list.mockResolvedValueOnce([]);
    await expect(controller.list()).resolves.toEqual({ guides: [] });
  });

  it('reads one guide by id', async () => {
    const { guides, controller } = setup();
    await expect(controller.get('zz-guide')).resolves.toEqual({ id: 'zz-guide' });
    expect(guides.get).toHaveBeenCalledWith('zz-guide');
  });

  it('passes a not found failure on to the caller', async () => {
    const { guides, controller } = setup();
    guides.get.mockRejectedValueOnce(new Error('not_found'));
    await expect(controller.get('missing')).rejects.toThrow('not_found');
  });
});
