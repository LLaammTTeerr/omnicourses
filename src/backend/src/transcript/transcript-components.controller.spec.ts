import { MODULE_METADATA } from '@nestjs/common/constants.js';
import { describe, expect, it, vi } from 'vitest';
import type { User } from '../users/user.entity.js';
import { TranscriptComponentsController } from './transcript-components.controller.js';
import type { TranscriptComponentsService } from './transcript-components.service.js';
import { TranscriptModule } from './transcript.module.js';
import { TranscriptService } from './transcript.service.js';

const user = { id: '00000000-0000-4000-8000-0000000000aa' } as User;
const attempt = { courseCode: 'ZZ101', termYear: 2025, termNumber: 1 };
const components = [{ name: 'Final', weight: 100, score: 8 }];
const saved = { components: [{ ...attempt, ...components[0], position: 0 }] };

describe('TranscriptComponentsController', () => {
  it('reads and replaces the scores of the signed-in user', async () => {
    const service = { savedFor: vi.fn().mockResolvedValue(saved), replace: vi.fn().mockResolvedValue(saved) };
    const controller = new TranscriptComponentsController(service as unknown as TranscriptComponentsService);
    await expect(controller.get(user)).resolves.toEqual(saved);
    expect(service.savedFor).toHaveBeenCalledWith(user.id);
    await expect(controller.replace(user, attempt, { components })).resolves.toEqual(saved);
    expect(service.replace).toHaveBeenCalledWith(user.id, attempt, components);
  });
});

describe('TranscriptModule', () => {
  it('gives other modules the transcript only, so the rule engine, the audit and the advisor cannot read component scores', () => {
    expect(Reflect.getMetadata(MODULE_METADATA.EXPORTS, TranscriptModule)).toEqual([TranscriptService]);
  });
});
