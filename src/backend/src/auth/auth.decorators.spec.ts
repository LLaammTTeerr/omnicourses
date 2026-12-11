import { ExecutionContext } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants.js';
import { describe, expect, it } from 'vitest';
import { User } from '../users/user.entity.js';
import {
  ACCEPTS_PREVIOUS_TOKEN,
  AcceptsPreviousToken,
  AuthenticatedRequest,
  CurrentSession,
  CurrentUser,
  IS_PUBLIC,
  Public,
} from './auth.decorators.js';
import { Session } from './session.entity.js';

type ParamFactory = (data: unknown, ctx: ExecutionContext) => unknown;

function paramFactory(decorator: ParameterDecorator): ParamFactory {
  class Host {
    handler(_value: unknown) {}
  }
  decorator(Host.prototype, 'handler', 0);
  const [entry] = Object.values(Reflect.getMetadata(ROUTE_ARGS_METADATA, Host, 'handler')) as { factory: ParamFactory }[];
  return entry!.factory;
}

const contextOf = (request: AuthenticatedRequest) => ({ switchToHttp: () => ({ getRequest: () => request }) }) as unknown as ExecutionContext;

describe('route decorators', () => {
  it('marks a route public', () => {
    class Host {
      @Public()
      open() {}
    }
    expect(Reflect.getMetadata(IS_PUBLIC, Host.prototype.open)).toBe(true);
  });

  it('marks a route that accepts the previous token', () => {
    class Host {
      @AcceptsPreviousToken()
      refresh() {}
    }
    expect(Reflect.getMetadata(ACCEPTS_PREVIOUS_TOKEN, Host.prototype.refresh)).toBe(true);
  });

  it('reads the signed-in user from the request', () => {
    const user = { id: 'synthetic-user' } as User;
    expect(paramFactory(CurrentUser())(undefined, contextOf({ headers: {}, user }))).toBe(user);
  });

  it('reads the session from the request', () => {
    const session = { id: 'synthetic-session' } as Session;
    expect(paramFactory(CurrentSession())(undefined, contextOf({ headers: {}, session }))).toBe(session);
  });
});
