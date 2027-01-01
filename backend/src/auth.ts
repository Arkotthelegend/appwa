import {
  CanActivate, ConflictException, ExecutionContext, ForbiddenException, Inject, Injectable,
  ServiceUnavailableException, SetMetadata, UnauthorizedException, createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { Prisma } from '@prisma/client';
import type { Request } from 'express';
import { z } from 'zod';
import { ENV, firebaseUid, type Environment } from './config';
import { Database } from './database';
import { rolePermissions, type PermissionCode, type RoleCode } from './permissions';
import { yangonDay } from './yangon-day';

export type Identity = { id: string; displayName?: string; permissions?: string[]; superadmin?: boolean };

export const DISPLAY_NAME_MIN_LENGTH = 2;
export const DISPLAY_NAME_MAX_LENGTH = 30;

export function normalizeDisplayName(raw: string): string {
  return raw.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/gu, ' ').trim();
}

function resolveBuiltInRoles(roles: { roleCode: string }[]): { permissions: string[]; superadmin: boolean } | null {
  if (!roles.length) return { permissions: [], superadmin: false };
  const perms = new Set<string>();
  let superadmin = false;
  for (const { roleCode } of roles) {
    if (!(roleCode in rolePermissions)) return null;
    if (roleCode === 'SUPER_ADMIN') superadmin = true;
    for (const code of rolePermissions[roleCode as RoleCode]) perms.add(code);
  }
  return { permissions: [...perms], superadmin };
}
type AuthenticatedRequest = Request & { identity?: Identity; idToken?: string };
const firebaseClockSkewSeconds = 5;
const tokenClaims = z.object({
  iss: z.string(), aud: z.string(), sub: firebaseUid,
  exp: z.number().int(), iat: z.number().int(), auth_time: z.number().int(),
  firebase: z.object({ sign_in_provider: z.enum(['password', 'google.com']), tenant: z.never().optional() }),
});
const accounts = z.object({ users: z.tuple([z.object({
  localId: firebaseUid, displayName: z.string().optional(), email: z.string().optional(), disabled: z.boolean().optional(),
  validSince: z.string().regex(/^\d+$/).optional(),
})]) });

@Injectable()
export class FirebaseIdTokens {
  constructor(@Inject(ENV) private readonly environment: Environment) {}

  async verify(token: string): Promise<unknown> {
    if (process.env.FIREBASE_AUTH_EMULATOR_HOST) {
      throw new ServiceUnavailableException('Sign-in service is temporarily unavailable');
    }
    const projectId = this.environment.FIREBASE_PROJECT_ID;
    const name = 'reed-token-verifier-' + projectId;
    const app = getApps().find((existing) => existing.name === name) ?? initializeApp({ projectId }, name);
    try {
      return await getAuth(app).verifyIdToken(token);
    } catch (error) {
      const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined;
      if (code === 'auth/argument-error' || code === 'auth/id-token-expired' || code === 'auth/invalid-id-token') {
        throw new UnauthorizedException('Sign in again');
      }
      throw new ServiceUnavailableException('Sign-in service is temporarily unavailable');
    }
  }
}

@Injectable()
export class FirebaseAuth {
  private readonly lookupCache = new Map<string, { identity: { uid: string; displayName?: string; email?: string }; expiresAt: number }>();

  constructor(
    @Inject(ENV) private readonly environment: Environment,
    @Inject(FirebaseIdTokens) private readonly tokens: FirebaseIdTokens,
  ) {}

  async verify(token: string, allowCache = false): Promise<{ uid: string; displayName?: string; email?: string }> {
    const project = this.environment.FIREBASE_PROJECT_ID;
    const claims = tokenClaims.safeParse(await this.tokens.verify(token));
    const now = Math.floor(Date.now() / 1000);
    // Newly issued tokens can be ahead of this server by a few seconds. Firebase still verifies the token below.
    const latestAllowedIssuance = now + firebaseClockSkewSeconds;
    if (!claims.success || claims.data.iss !== 'https://securetoken.google.com/' + project || claims.data.aud !== project ||
        claims.data.exp <= now || claims.data.iat > latestAllowedIssuance || claims.data.auth_time > latestAllowedIssuance) {
      throw new UnauthorizedException('Sign in again');
    }
    const cacheKey = project + ':' + claims.data.sub + ':' + claims.data.auth_time;
    const nowMs = Date.now();
    if (allowCache) {
      const cached = this.lookupCache.get(cacheKey);
      if (cached && cached.expiresAt > nowMs) return cached.identity;
      if (cached) this.lookupCache.delete(cacheKey);
    }

    // Keep checking account state for disables and session revocation using the deployed configuration.
    const url = new URL('https://identitytoolkit.googleapis.com/v1/accounts:lookup');
    url.searchParams.set('key', this.environment.FIREBASE_API_KEY);
    let response: globalThis.Response;
    try {
      response = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: token }),
        signal: AbortSignal.timeout(7000),
        redirect: 'error',
      });
    } catch {
      throw new ServiceUnavailableException('Sign-in service is temporarily unavailable');
    }
    if (response.status === 400 || response.status === 401) {
      const error = await response.json().catch(() => null);
      const code = error?.error?.message;
      if (['INVALID_ID_TOKEN', 'TOKEN_EXPIRED', 'USER_NOT_FOUND', 'USER_DISABLED'].includes(code)) {
        throw new UnauthorizedException('Sign in again');
      }
    }
    if (!response.ok) throw new ServiceUnavailableException('Sign-in service is temporarily unavailable');
    const result = accounts.safeParse(await response.json().catch(() => null));
    if (!result.success) throw new UnauthorizedException('An authenticated user account is required');
    const user = result.data.users[0];
    if (user.localId !== claims.data.sub || user.disabled || claims.data.auth_time < Number(user.validSince ?? 0)) {
      throw new UnauthorizedException('Sign in again');
    }
    const displayName = user.displayName ? normalizeDisplayName(user.displayName).slice(0, DISPLAY_NAME_MAX_LENGTH) : undefined;
    const email = user.email?.trim();
    const identity = { uid: user.localId, ...(displayName && !displayName.includes('@') && { displayName }), ...(email && { email }) };
    if (this.lookupCache.size >= 5000) {
      const oldest = this.lookupCache.keys().next().value;
      if (oldest) this.lookupCache.delete(oldest);
    }
    this.lookupCache.set(cacheKey, { identity, expiresAt: Math.min(nowMs + 30_000, claims.data.exp * 1000) });
    return identity;
  }

  async deleteAccount(idToken: string): Promise<void> {
    const url = new URL('https://identitytoolkit.googleapis.com/v1/accounts:delete');
    url.searchParams.set('key', this.environment.FIREBASE_API_KEY);
    let response: globalThis.Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(7000),
        redirect: 'error',
      });
    } catch {
      throw new ServiceUnavailableException('Sign-in service is temporarily unavailable');
    }
    if (response.status === 400 || response.status === 401) {
      const error = await response.json().catch(() => null);
      const code = error?.error?.message;
      if (code === 'CREDENTIAL_TOO_OLD_LOGIN_AGAIN') {
        throw new ConflictException({
          code: 'REAUTH_REQUIRED',
          message: 'Sign in again to confirm account deletion.',
        });
      }
      if (code === 'USER_NOT_FOUND') {
        this.lookupCache.clear();
        return;
      }
      if (['INVALID_ID_TOKEN', 'TOKEN_EXPIRED', 'USER_DISABLED'].includes(code)) {
        throw new UnauthorizedException('Sign in again');
      }
    }
    if (!response.ok) throw new ServiceUnavailableException('Sign-in service is temporarily unavailable');
    this.lookupCache.clear();
  }

  async updateDisplayName(idToken: string, displayName: string): Promise<void> {
    const url = new URL('https://identitytoolkit.googleapis.com/v1/accounts:update');
    url.searchParams.set('key', this.environment.FIREBASE_API_KEY);
    let response: globalThis.Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken, displayName, returnSecureToken: false }),
        signal: AbortSignal.timeout(7000),
        redirect: 'error',
      });
    } catch {
      throw new ServiceUnavailableException('Sign-in service is temporarily unavailable');
    }
    if (response.status === 400 || response.status === 401) {
      const error = await response.json().catch(() => null);
      const code = error?.error?.message;
      if (['INVALID_ID_TOKEN', 'TOKEN_EXPIRED', 'USER_NOT_FOUND', 'USER_DISABLED'].includes(code)) {
        throw new UnauthorizedException('Sign in again');
      }
    }
    if (!response.ok) throw new ServiceUnavailableException('Sign-in service is temporarily unavailable');
    this.lookupCache.clear();
  }

  async signInWithPassword(email: string, password: string): Promise<{ idToken: string; localId: string }> {
    const url = new URL('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword');
    url.searchParams.set('key', this.environment.FIREBASE_API_KEY);
    let response: globalThis.Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password, returnSecureToken: true }),
        signal: AbortSignal.timeout(7000),
        redirect: 'error',
      });
    } catch {
      throw new ServiceUnavailableException('Sign-in service is temporarily unavailable');
    }
    if (response.status === 400 || response.status === 401) {
      throw new UnauthorizedException('Invalid email or password');
    }
    if (!response.ok) throw new ServiceUnavailableException('Sign-in service is temporarily unavailable');
    const parsed = z.object({ idToken: z.string().min(1), localId: firebaseUid }).safeParse(
      await response.json().catch(() => null),
    );
    if (!parsed.success) throw new UnauthorizedException('Invalid email or password');
    return parsed.data;
  }
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(@Inject(FirebaseAuth) private readonly auth: FirebaseAuth, @Inject(Database) private readonly db: Database,
    @Inject(ENV) private readonly environment: Environment) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const header = request.headers.authorization;
    const match = header && header.length <= 8192 && /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/i.exec(header);
    if (!match || !match[1]) throw new UnauthorizedException('Sign in to continue');
    const allowCache =
      /^\/v1\/(?:exams|competitions|daily-exam)\//.test(request.path) ||
      ((request.method === 'GET' || request.method === 'HEAD') &&
        /^\/v1\/(?:admin\/|me\/notifications|learning\/active|subjects|questions\/available-count|progress|bookmarks|review|grammar-notes)/.test(request.path));
    const { uid, displayName, email } = await this.auth.verify(match[1], allowCache);
    const firebaseAccount = { firebaseProjectId: this.environment.FIREBASE_PROJECT_ID, firebaseUid: uid };
    // Prisma represents a PostgreSQL DATE as midnight UTC on the named calendar day.
    const lastActiveDay = new Date(yangonDay(new Date()) + 'T00:00:00Z');
    const profile = { displayName: displayName ?? null, email: email ?? null };
    const data = { ...profile, lastActiveDay };
    const lookup = {
      where: { firebaseProjectId_firebaseUid: firebaseAccount },
      select: { id: true, displayName: true, email: true, lastActiveDay: true, roles: { select: { roleCode: true } } },
    } as const;
    let user = await this.db.appUser.findUnique(lookup);
    if (!user) {
      await this.db.appUser.createMany({ data: [{ ...firebaseAccount, ...data }], skipDuplicates: true });
      user = await this.db.appUser.findUniqueOrThrow(lookup);
    }
    const profileChanged = user.displayName !== profile.displayName || user.email !== profile.email;
    const savedDay = user.lastActiveDay?.getTime() ?? 0;
    if (savedDay < lastActiveDay.getTime() || (savedDay === lastActiveDay.getTime() && profileChanged)) {
      await this.db.appUser.updateMany({
        where: { id: user.id, OR: [
          { lastActiveDay: null }, { lastActiveDay: { lt: lastActiveDay } },
          ...(profileChanged ? [{ lastActiveDay, displayName: user.displayName, email: user.email }] : []),
        ] },
        data,
      });
    }
    const staff = resolveBuiltInRoles(user.roles);
    request.identity = { id: user.id, displayName, ...(staff ?? {}) };
    request.idToken = match[1];
    return true;
  }
}

const REQUIRED = Symbol('permissions');
const ANY_REQUIRED = Symbol('any-permissions');
export const Requires = (...codes: PermissionCode[]) => SetMetadata(REQUIRED, codes);
export const RequiresAny = (...codes: PermissionCode[]) => SetMetadata(ANY_REQUIRED, codes);

@Injectable()
export class Access {
  constructor(@Inject(Database) private readonly db: Database) {}

  codes(userId: string): Promise<string[]> {
    return codesFor(this.db, userId);
  }

  staff(userId: string) {
    return staffAccessFor(this.db, userId);
  }
}

export async function codesFor(db: Prisma.TransactionClient, userId: string): Promise<string[]> {
  return (await staffAccessFor(db, userId)).permissions;
}

export async function staffAccessFor(db: Prisma.TransactionClient, userId: string) {
  const assignments = await db.userRole.findMany({
    where: { userId },
    select: { roleCode: true, role: { select: { permissions: { select: { permissionCode: true } } } } },
  });
  return {
    permissions: [...new Set(assignments.flatMap(({ role }) => role.permissions.map(({ permissionCode }) => permissionCode)))],
    superadmin: assignments.some(({ roleCode }) => roleCode === 'SUPER_ADMIN'),
  };
}

export function requireCode(codes: string[], code: PermissionCode) {
  if (!codes.includes(code)) throw new ForbiddenException('Permission required');
}

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector, @Inject(Access) private readonly access: Pick<Access, 'codes'>) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const scopes = [context.getHandler(), context.getClass()];
    const required = this.reflector.getAllAndMerge<PermissionCode[]>(REQUIRED, scopes);
    const any = this.reflector.getAllAndOverride<PermissionCode[]>(ANY_REQUIRED, scopes);
    const identity = context.switchToHttp().getRequest<AuthenticatedRequest>().identity;
    if (!identity || (!required?.length && !any?.length)) throw new ForbiddenException('Permission required');
    const assigned = identity.permissions ?? await this.access.codes(identity.id);
    if (required?.some((code) => !assigned.includes(code)) || (any?.length && !any.some((code) => assigned.includes(code)))) {
      throw new ForbiddenException('Permission required');
    }
    return true;
  }
}

export const CurrentUser = createParamDecorator((_: unknown, context: ExecutionContext): Identity => {
  const identity = context.switchToHttp().getRequest<AuthenticatedRequest>().identity;
  if (!identity) throw new UnauthorizedException();
  return identity;
});

export const BearerToken = createParamDecorator((_: unknown, context: ExecutionContext): string => {
  const token = context.switchToHttp().getRequest<AuthenticatedRequest>().idToken;
  if (!token) throw new UnauthorizedException('Sign in to continue');
  return token;
});
