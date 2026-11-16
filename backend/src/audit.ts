import type { Prisma } from '@prisma/client';

export function audit(tx: Prisma.TransactionClient, actorId: string, action: string, entity: string,
  entityId: string, data: Prisma.InputJsonObject = {}) {
  return tx.adminAuditLog.create({ data: { actorId, action, entity, entityId, data } });
}
