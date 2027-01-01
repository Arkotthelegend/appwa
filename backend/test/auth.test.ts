import 'reflect-metadata';
import { ForbiddenException, ServiceUnavailableException, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DISPLAY_NAME_MAX_LENGTH,
  FirebaseAuth,
  FirebaseIdTokens,
  normalizeDisplayName,
  PermissionGuard,
  Requires,
} from '../src/auth';
import type { Environment } from '../src/config';
import { permissions } from '../src/permissions';

const config: Environment = {
  MEMBERSHIP_POLICY_ENABLED: false,
  FIREBASE_PROJECT_ID: 'sample-project', FIREBASE_API_KEY: 'firebase_api_key_test_fixture',
  DATABASE_URL: 'postgresql://localhost/test?schema=quiz', DIRECT_URL: 'postgresql://localhost/test?schema=quiz',
  PORT: 3000, CORS_ORIGINS: [], ENABLE_SWAGGER: false,
  PAYMENT_EVIDENCE_MAX_BYTES: 5242880, PAYMENT_EVIDENCE_RETENTION_DAYS: 90,
  CURRICULUM_REQUIRED: true,
  DAILY_EXAM_IN_PROCESS_SCHEDULER: false,
};

afterEach(() => vi.unstubAllGlobals());

describe('Firebase ID token verification', () => {
  const uid = 'firebaseUserId0123456789';
  const now = Math.floor(Date.now() / 1000);
  function token(overrides = {}) {
    const payload = { iss: 'https://securetoken.google.com/' + config.FIREBASE_PROJECT_ID, aud: config.FIREBASE_PROJECT_ID,
      sub: uid, exp: now + 3600, iat: now - 5, auth_time: now - 5, firebase: { sign_in_provider: 'password' }, ...overrides };
    return 'test.' + Buffer.from(JSON.stringify(payload)).toString('base64url') + '.signature';
  }

  function verifier() {
    return new FirebaseAuth(config, {
      verify: async (value) => JSON.parse(Buffer.from(value.split('.')[1]!, 'base64url').toString()),
    } as FirebaseIdTokens);
  }

  it('rejects malformed tokens with the real Admin SDK before attempting account lookup', async () => {
    const request = vi.fn();
    vi.stubGlobal('fetch', request);
    const auth = new FirebaseAuth(config, new FirebaseIdTokens(config));
    await expect(auth.verify('invalid')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(request).not.toHaveBeenCalled();
  });

  it.each(['password', 'google.com'])('requires Firebase to confirm the %s user and returns the verified identity', async (provider) => {
    const request = vi.fn().mockResolvedValue(Response.json({ users: [{ localId: uid, displayName: '  Learner  ', email: 'learner@example.invalid' }] }));
    vi.stubGlobal('fetch', request);
    const credential = token({ firebase: { sign_in_provider: provider } });
    expect(await verifier().verify(credential)).toEqual({ uid, displayName: 'Learner', email: 'learner@example.invalid' });
    expect(request).toHaveBeenCalledWith(new URL('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + config.FIREBASE_API_KEY),
      expect.objectContaining({ method: 'POST', redirect: 'error', body: JSON.stringify({ idToken: credential }),
    }));
  });

  it('rejects an invalid token and fails closed during Auth outages', async () => {
    const request = vi.fn().mockResolvedValueOnce(Response.json({ error: { message: 'INVALID_ID_TOKEN' } }, { status: 400 }))
      .mockRejectedValueOnce(new Error());
    vi.stubGlobal('fetch', request);
    const auth = verifier();
    await expect(auth.verify(token())).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(auth.verify(token())).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('verifies freshly issued tokens within the clock tolerance and rejects larger offsets', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now * 1000);
    const request = vi.fn().mockResolvedValue(Response.json({ users: [{ localId: uid }] }));
    vi.stubGlobal('fetch', request);
    const auth = verifier();
    try {
      await expect(auth.verify(token({ iat: now + 5, auth_time: now + 5 }))).resolves.toEqual({ uid });
      await expect(auth.verify(token({ iat: now + 6 }))).rejects.toBeInstanceOf(UnauthorizedException);
      await expect(auth.verify(token({ auth_time: now + 6 }))).rejects.toBeInstanceOf(UnauthorizedException);
      expect(request).toHaveBeenCalledTimes(1);
    } finally {
      clock.mockRestore();
    }
  });

  it('rejects other projects, expired credentials, and anonymous sign-in before lookup', async () => {
    const request = vi.fn();
    vi.stubGlobal('fetch', request);
    const auth = verifier();
    for (const overrides of [{ aud: 'other-project' }, { exp: now }, { firebase: { sign_in_provider: 'anonymous' } }]) {
      await expect(auth.verify(token(overrides))).rejects.toBeInstanceOf(UnauthorizedException);
    }
    expect(request).not.toHaveBeenCalled();
  });

  it('rejects mismatched, disabled, and revoked accounts returned by lookup', async () => {
    const request = vi.fn();
    vi.stubGlobal('fetch', request);
    const auth = verifier();
    for (const user of [{ localId: 'other' }, { localId: uid, disabled: true }, { localId: uid, validSince: String(now) }]) {
      request.mockResolvedValueOnce(Response.json({ users: [user] }));
      await expect(auth.verify(token())).rejects.toBeInstanceOf(UnauthorizedException);
    }
  });

  it('caches verified account lookups briefly per uid and auth_time and refreshes after expiry', async () => {
    let timeMs = now * 1000;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => timeMs);
    const request = vi.fn().mockResolvedValue(Response.json({ users: [{ localId: uid, displayName: 'Cached Learner' }] }));
    vi.stubGlobal('fetch', request);
    const auth = verifier();
    try {
      await expect(auth.verify(token(), true)).resolves.toEqual({ uid, displayName: 'Cached Learner' });
      await expect(auth.verify(token(), true)).resolves.toEqual({ uid, displayName: 'Cached Learner' });
      expect(request).toHaveBeenCalledTimes(1);

      timeMs += 31_000;
      request.mockResolvedValueOnce(Response.json({ users: [{ localId: uid, displayName: 'Refreshed Learner' }] }));
      await expect(auth.verify(token(), true)).resolves.toEqual({ uid, displayName: 'Refreshed Learner' });
      expect(request).toHaveBeenCalledTimes(2);
    } finally {
      clock.mockRestore();
    }
  });
});

describe('backend permissions', () => {
  class Routes {
    @Requires(permissions.publish)
    publish() {}
    unmarked() {}
  }

  function context(handler: () => void) {
    return { getHandler: () => handler, getClass: () => Object,
      switchToHttp: () => ({ getRequest: () => ({ identity: { id: 'user' } }) }) } as unknown as ExecutionContext;
  }

  const routes = new Routes();

  it('rejects an editor attempting a publisher operation', async () => {
    const access = { codes: async () => [permissions.draft] };
    await expect(new PermissionGuard(new Reflector(), access).canActivate(context(routes.publish))).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('accepts a publisher and denies an unmarked admin route', async () => {
    const access = { codes: async () => [permissions.publish] };
    const guard = new PermissionGuard(new Reflector(), access);
    await expect(guard.canActivate(context(routes.publish))).resolves.toBe(true);
    await expect(guard.canActivate(context(routes.unmarked))).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('uses pre-resolved built-in permissions on identity without querying access.codes', async () => {
    const codes = vi.fn(async () => []);
    const guard = new PermissionGuard(new Reflector(), { codes });
    const ctx = {
      getHandler: () => routes.publish,
      getClass: () => Object,
      switchToHttp: () => ({ getRequest: () => ({ identity: { id: 'user', permissions: [permissions.publish], superadmin: false } }) }),
    } as unknown as ExecutionContext;
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(codes).not.toHaveBeenCalled();
  });
});

describe('display name normalization and Firebase update', () => {
  it('normalizes whitespace, strips control characters, and caps display name at 30 chars', async () => {
    expect(normalizeDisplayName('  Su\t  Myat\n ')).toBe('Su Myat');
    expect(normalizeDisplayName('\u200BKo\u0007  Lin')).toBe('Ko Lin');
    expect(DISPLAY_NAME_MAX_LENGTH).toBe(30);

    const longName = 'A'.repeat(45);
    const uid = 'firebaseUserId0123456789';
    const now = Math.floor(Date.now() / 1000);
    const payload = {
      iss: 'https://securetoken.google.com/' + config.FIREBASE_PROJECT_ID,
      aud: config.FIREBASE_PROJECT_ID,
      sub: uid,
      exp: now + 3600,
      iat: now - 5,
      auth_time: now - 5,
      firebase: { sign_in_provider: 'password' },
    };
    const token = 'test.' + Buffer.from(JSON.stringify(payload)).toString('base64url') + '.signature';
    const fetchMock = vi.fn(async () => new Response(
      JSON.stringify({ users: [{ localId: uid, displayName: longName, email: 'su@example.com' }] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    ));
    vi.stubGlobal('fetch', fetchMock);

    const verifier = new FirebaseAuth(config, {
      verify: async (value) => JSON.parse(Buffer.from(value.split('.')[1]!, 'base64url').toString()),
    } as FirebaseIdTokens);

    const identity = await verifier.verify(token);
    expect(identity.displayName).toBe('A'.repeat(30));
  });

  it('calls Firebase accounts:update and clears lookup cache on display name change', async () => {
    const uid = 'firebaseUserId0123456789';
    const now = Math.floor(Date.now() / 1000);
    const payload = {
      iss: 'https://securetoken.google.com/' + config.FIREBASE_PROJECT_ID,
      aud: config.FIREBASE_PROJECT_ID,
      sub: uid,
      exp: now + 3600,
      iat: now - 5,
      auth_time: now - 5,
      firebase: { sign_in_provider: 'password' },
    };
    const token = 'test.' + Buffer.from(JSON.stringify(payload)).toString('base64url') + '.signature';
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(
        JSON.stringify({ users: [{ localId: uid, displayName: 'Old Name', email: 'su@example.com' }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ))
      .mockResolvedValueOnce(new Response(
        JSON.stringify({ localId: uid, displayName: 'New Name' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ))
      .mockResolvedValueOnce(new Response(
        JSON.stringify({ users: [{ localId: uid, displayName: 'New Name', email: 'su@example.com' }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ));
    vi.stubGlobal('fetch', fetchMock);

    const auth = new FirebaseAuth(config, {
      verify: async (value) => JSON.parse(Buffer.from(value.split('.')[1]!, 'base64url').toString()),
    } as FirebaseIdTokens);

    expect((await auth.verify(token, true)).displayName).toBe('Old Name');
    await auth.updateDisplayName(token, 'New Name');
    const [updateUrl, updateInit] = fetchMock.mock.calls[1] as unknown as [URL, RequestInit];
    expect(updateUrl.pathname).toBe('/v1/accounts:update');
    expect(JSON.parse(String(updateInit.body))).toEqual({
      idToken: token,
      displayName: 'New Name',
      returnSecureToken: false,
    });
    expect((await auth.verify(token, true)).displayName).toBe('New Name');
  });
});
