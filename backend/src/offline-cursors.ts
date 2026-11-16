import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { Database } from './database';

export const sha256 = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');

type Cursor = { owner: string; scope: string; value: string; revisions?: string[]; issuedAt?: number; expiresAt?: number };

@Injectable()
export class OfflineCursors {
  private key?: string;

  constructor(@Inject(Database) private readonly db: Database) {}

  async sign(cursor: Cursor) {
    const body = Buffer.from(JSON.stringify(cursor)).toString('base64url');
    return body + '.' + await this.signature(body);
  }

  async verify(token: string, owner: string, scope: string): Promise<Cursor> {
    const [body, signature, extra] = token.split('.');
    if (body && signature && !extra) {
      const correct = Buffer.from(await this.signature(body));
      const supplied = Buffer.from(signature);
      if (correct.length === supplied.length && timingSafeEqual(correct, supplied)) {
        try {
          const cursor = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Cursor;
          if (cursor.owner === owner && cursor.scope === scope) return cursor;
        } catch {
          // An old or invalid token can be replaced by a full reconciliation.
        }
      }
    }
    throw new ConflictException({ code: 'SYNC_CURSOR_INVALID', message: 'Refresh the full offline snapshot' });
  }

  private async signature(body: string) {
    this.key ??= (await this.db.offlineSigningKey.findUniqueOrThrow({ where: { id: 1 } })).secret;
    return createHmac('sha256', this.key).update(body).digest('base64url');
  }
}
