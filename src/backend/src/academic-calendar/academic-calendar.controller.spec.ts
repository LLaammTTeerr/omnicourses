import { describe, expect, it, vi } from 'vitest';
import { User } from '../users/user.entity.js';
import { AcademicCalendarController } from './academic-calendar.controller.js';
import type { AcademicCalendarQueryDto, CreateCalendarEventDto, UpdateCalendarEventDto } from './academic-calendar.dto.js';
import { AcademicCalendarService } from './academic-calendar.service.js';

const user = { id: '00000000-0000-4000-8000-0000000000aa' } as User;
const PROGRAM_ID = '00000000-0000-4000-8000-0000000000bb';
const EVENT_ID = '00000000-0000-4000-8000-0000000000cc';
const event = { id: EVENT_ID };

function setup() {
  const calendar = {
    list: vi.fn().mockResolvedValue({ program: null, events: [] }),
    create: vi.fn().mockResolvedValue(event),
    update: vi.fn().mockResolvedValue(event),
    remove: vi.fn().mockResolvedValue(undefined),
  };
  return { calendar, controller: new AcademicCalendarController(calendar as unknown as AcademicCalendarService) };
}

describe('AcademicCalendarController', () => {
  it('lists the dates for the signed-in user and the query', async () => {
    const { calendar, controller } = setup();
    const query = { program: 'ZZPROG' } as AcademicCalendarQueryDto;
    await expect(controller.list(user, query)).resolves.toEqual({ program: null, events: [] });
    expect(calendar.list).toHaveBeenCalledWith(user.id, query);
  });

  it('creates a date in a program for the signed-in user', async () => {
    const { calendar, controller } = setup();
    const dto = { title: 'Synthetic' } as CreateCalendarEventDto;
    await expect(controller.create(user, PROGRAM_ID, dto)).resolves.toBe(event);
    expect(calendar.create).toHaveBeenCalledWith(user.id, PROGRAM_ID, dto);
  });

  it('updates a date by program and event id', async () => {
    const { calendar, controller } = setup();
    const dto = { title: 'Renamed' } as UpdateCalendarEventDto;
    await expect(controller.update(user, PROGRAM_ID, EVENT_ID, dto)).resolves.toBe(event);
    expect(calendar.update).toHaveBeenCalledWith(user.id, PROGRAM_ID, EVENT_ID, dto);
  });

  it('removes a date and answers nothing', async () => {
    const { calendar, controller } = setup();
    await expect(controller.remove(user, PROGRAM_ID, EVENT_ID)).resolves.toBeUndefined();
    expect(calendar.remove).toHaveBeenCalledWith(user.id, PROGRAM_ID, EVENT_ID);
  });

  it('passes a permission failure on to the caller', async () => {
    const { calendar, controller } = setup();
    calendar.create.mockRejectedValueOnce(new Error('forbidden'));
    await expect(controller.create(user, PROGRAM_ID, {} as CreateCalendarEventDto)).rejects.toThrow('forbidden');
  });
});
