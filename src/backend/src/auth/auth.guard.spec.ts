import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import { AcceptsPreviousToken, AuthenticatedRequest, Public } from './auth.decorators.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';

class Routes {
  signedIn(): void {}

  @Public()
  open(): void {}

  @AcceptsPreviousToken()
  refresh(): void {}
}

@Public()
class PublicRoutes {
  any(): void {}
}

interface Route {
  controller: object;
  handler: () => void;
}

const SIGNED_IN: Route = { controller: Routes, handler: Routes.prototype.signedIn };
const PUBLIC_HANDLER: Route = { controller: Routes, handler: Routes.prototype.open };
const PUBLIC_CONTROLLER: Route = { controller: PublicRoutes, handler: PublicRoutes.prototype.any };
const REFRESH: Route = { controller: Routes, handler: Routes.prototype.refresh };
const LIVE_SESSION = { user: { id: 'u1' }, session: { id: 's1' } };

function contextFor(request: AuthenticatedRequest, route = SIGNED_IN): ExecutionContext {
  return {
    getHandler: () => route.handler,
    getClass: () => route.controller,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

function guard(found: unknown = null): AuthGuard {
  authenticate = vi.fn(async () => found);
  const auth = Object.assign(Object.create(AuthService.prototype), { authenticate }) as AuthService;
  return new AuthGuard(new Reflector(), auth);
}

let authenticate: ReturnType<typeof vi.fn>;

describe('AuthGuard', () => {
  it.each([
    ['handler', PUBLIC_HANDLER],
    ['controller', PUBLIC_CONTROLLER],
  ])('lets a route through without a token when its %s is @Public()', async (_, route) => {
    await expect(guard().canActivate(contextFor({ headers: {} }, route))).resolves.toBe(true);
  });

  it.each([
    ['no header', undefined],
    ['a non-bearer scheme', 'Basic abc'],
    ['an empty bearer', 'Bearer '],
  ])('rejects %s without asking for a session', async (_, authorization) => {
    await expect(guard(LIVE_SESSION).canActivate(contextFor({ headers: { authorization } }))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(authenticate).not.toHaveBeenCalled();
  });

  it('rejects a token the service does not recognise', async () => {
    await expect(
      guard(null).canActivate(contextFor({ headers: { authorization: 'Bearer stale' } })),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('answers the code unauthorized with Nest\'s message', async () => {
    const refused = await guard(null).canActivate(contextFor({ headers: {} })).catch((error: UnauthorizedException) => error.getResponse());
    expect(refused).toEqual({ statusCode: 401, code: 'unauthorized', message: 'Unauthorized' });
  });

  it('attaches the user and session for a valid token, and refuses the previous token on an ordinary route', async () => {
    const request: AuthenticatedRequest = { headers: { authorization: 'Bearer good' } };
    await expect(guard(LIVE_SESSION).canActivate(contextFor(request))).resolves.toBe(true);
    expect(request.user).toBe(LIVE_SESSION.user);
    expect(request.session).toBe(LIVE_SESSION.session);
    expect(authenticate).toHaveBeenCalledWith('good', false);
  });

  it('accepts the previous token only on a route marked with @AcceptsPreviousToken()', async () => {
    await guard(LIVE_SESSION).canActivate(contextFor({ headers: { authorization: 'Bearer previous' } }, REFRESH));
    expect(authenticate).toHaveBeenCalledWith('previous', true);
  });
});
