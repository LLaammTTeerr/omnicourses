import { describe, expect, it, vi } from 'vitest';
import { User } from '../users/user.entity.js';
import { TranscriptController } from './transcript.controller.js';
import type { TranscriptDto } from './transcript.dto.js';
import { TranscriptService } from './transcript.service.js';

const user = { id: '00000000-0000-4000-8000-0000000000aa' } as User;
const rows = [{ courseCode: 'ZZ101' }] as unknown as TranscriptDto['rows'];

function setup() {
  const transcript = { rowsFor: vi.fn().mockResolvedValue(rows), replace: vi.fn().mockResolvedValue(rows) };
  return { transcript, controller: new TranscriptController(transcript as unknown as TranscriptService) };
}

describe('TranscriptController', () => {
  it('returns the saved rows of the signed-in user', async () => {
    const { transcript, controller } = setup();
    await expect(controller.get(user)).resolves.toEqual({ rows });
    expect(transcript.rowsFor).toHaveBeenCalledWith(user.id);
  });

  it('returns no rows when none is saved', async () => {
    const { transcript, controller } = setup();
    transcript.rowsFor.mockResolvedValueOnce([]);
    await expect(controller.get(user)).resolves.toEqual({ rows: [] });
  });

  it('replaces the saved transcript with the reviewed rows and returns what was saved', async () => {
    const { transcript, controller } = setup();
    await expect(controller.replace(user, { rows })).resolves.toEqual({ rows });
    expect(transcript.replace).toHaveBeenCalledWith(user.id, rows);
  });

  it('passes a failed save on to the caller', async () => {
    const { transcript, controller } = setup();
    transcript.replace.mockRejectedValueOnce(new Error('db down'));
    await expect(controller.replace(user, { rows })).rejects.toThrow('db down');
  });
});
