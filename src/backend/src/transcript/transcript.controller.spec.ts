import { describe, expect, it, vi } from 'vitest';
import { User } from '../users/user.entity.js';
import { TranscriptController } from './transcript.controller.js';
import type { TranscriptDto } from './transcript.dto.js';
import { TranscriptService } from './transcript.service.js';

const user = { id: '00000000-0000-4000-8000-0000000000aa' } as User;
const rows = [{ courseCode: 'ZZ101' }] as unknown as TranscriptDto['rows'];
const saved = { rows, updatedAt: new Date('2030-01-02T00:00:00Z') };

function setup() {
  const transcript = { savedFor: vi.fn().mockResolvedValue(saved), replace: vi.fn().mockResolvedValue(saved) };
  return { transcript, controller: new TranscriptController(transcript as unknown as TranscriptService) };
}

describe('TranscriptController', () => {
  it('returns the saved rows of the signed-in user and when they were saved', async () => {
    const { transcript, controller } = setup();
    await expect(controller.get(user)).resolves.toEqual(saved);
    expect(transcript.savedFor).toHaveBeenCalledWith(user.id);
  });

  it('returns no rows when none is saved', async () => {
    const { transcript, controller } = setup();
    transcript.savedFor.mockResolvedValueOnce({ rows: [], updatedAt: null });
    await expect(controller.get(user)).resolves.toEqual({ rows: [], updatedAt: null });
  });

  it.each([new Date('2030-01-01T00:00:00Z'), null, undefined])('replaces the copy saved at %j with the reviewed rows and returns what was saved', async (expectedUpdatedAt) => {
    const { transcript, controller } = setup();
    await expect(controller.replace(user, { rows, ...(expectedUpdatedAt !== undefined && { expectedUpdatedAt }) })).resolves.toEqual(saved);
    expect(transcript.replace).toHaveBeenCalledWith(user.id, rows, expectedUpdatedAt);
  });

  it('passes a failed save on to the caller', async () => {
    const { transcript, controller } = setup();
    transcript.replace.mockRejectedValueOnce(new Error('db down'));
    await expect(controller.replace(user, { rows })).rejects.toThrow('db down');
  });
});
