import { BadRequestException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import type { User } from '../users/user.entity.js';
import { PlanShareController, SharedPlansController, ShareBodyPipe } from './sharing.controller.js';
import type { SharingService } from './sharing.service.js';
import { sharedPlanHeaders } from './sharing.module.js';

describe('ShareBodyPipe', () => {
  const pipe = new ShareBodyPipe();

  it('reads no body as no choice, and passes an object on as it is', () => {
    expect(pipe.transform(undefined)).toEqual({});
    expect(pipe.transform({})).toEqual({});
    const body = { showName: true, showTranscriptChecks: false };
    expect(pipe.transform(body)).toBe(body);
  });

  it('refuses a body that is not an object', () => {
    for (const body of [[], [{ showName: true }], null, 'showName', 1, true]) {
      expect(() => pipe.transform(body), JSON.stringify(body)).toThrow(new BadRequestException({ statusCode: 400, code: 'validation_failed', message: 'The body must be a JSON object' }));
    }
  });
});

describe('sharedPlanHeaders', () => {
  it('tells search engines and caches to keep nothing, then lets the request go on', () => {
    const response = { setHeader: vi.fn() };
    const next = vi.fn();
    sharedPlanHeaders({} as Request, response as unknown as Response, next);
    expect(response.setHeader.mock.calls).toEqual([
      ['X-Robots-Tag', 'noindex, nofollow'],
      ['Cache-Control', 'no-store'],
    ]);
    expect(next).toHaveBeenCalledExactlyOnceWith();
  });
});

const owner = { id: '00000000-0000-4000-8000-0000000000aa' } as User;
const PLAN_ID = '00000000-0000-4000-8000-0000000000bb';
const share = { token: 'synthetic-token', showName: false, showTranscriptChecks: false };

function sharingSetup() {
  const sharing = {
    shareOf: vi.fn().mockResolvedValue(share),
    share: vi.fn().mockResolvedValue(share),
    stop: vi.fn().mockResolvedValue(undefined),
    read: vi.fn().mockResolvedValue({ name: 'Synthetic plan' }),
  };
  return { sharing, owner: new PlanShareController(sharing as unknown as SharingService), reader: new SharedPlansController(sharing as unknown as SharingService) };
}

describe('PlanShareController', () => {
  it('shows the live link of a plan', async () => {
    const { sharing, owner: controller } = sharingSetup();
    await expect(controller.state(owner, PLAN_ID)).resolves.toEqual({ share });
    expect(sharing.shareOf).toHaveBeenCalledWith(owner.id, PLAN_ID);
  });

  it('shows share null when the plan is not shared', async () => {
    const { sharing, owner: controller } = sharingSetup();
    sharing.shareOf.mockResolvedValueOnce(null);
    await expect(controller.state(owner, PLAN_ID)).resolves.toEqual({ share: null });
  });

  it('shares a plan with only the choices that were sent', async () => {
    const { sharing, owner: controller } = sharingSetup();
    await expect(controller.share(owner, PLAN_ID, { showName: true })).resolves.toBe(share);
    expect(sharing.share).toHaveBeenCalledWith(owner.id, PLAN_ID, { showName: true, showTranscriptChecks: undefined });
  });

  it('stops sharing and answers nothing', async () => {
    const { sharing, owner: controller } = sharingSetup();
    await expect(controller.stop(owner, PLAN_ID)).resolves.toBeUndefined();
    expect(sharing.stop).toHaveBeenCalledWith(owner.id, PLAN_ID);
  });
});

describe('SharedPlansController', () => {
  it('reads a shared plan by its token', async () => {
    const { sharing, reader } = sharingSetup();
    await expect(reader.read('synthetic-token')).resolves.toEqual({ name: 'Synthetic plan' });
    expect(sharing.read).toHaveBeenCalledWith('synthetic-token');
  });

  it('passes a not found failure on to the caller', async () => {
    const { sharing, reader } = sharingSetup();
    sharing.read.mockRejectedValueOnce(new Error('not_found'));
    await expect(reader.read('dead')).rejects.toThrow('not_found');
  });
});
