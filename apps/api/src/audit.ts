import type { Prisma } from "./generated/prisma/client";
import { asJson } from "./projection";

type AuditClient = {
  auditEvent: {
    create(args: { data: Prisma.AuditEventCreateInput }): Promise<unknown>;
  };
};

export async function recordAudit(
  prisma: AuditClient,
  input: {
    organizationId?: string | null;
    actorUserId?: string | null;
    action: string;
    entityType: string;
    entityId: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  await prisma.auditEvent.create({
    data: {
      organization: input.organizationId ? { connect: { id: input.organizationId } } : undefined,
      actorUserId: input.actorUserId ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      metadata: input.metadata ? asJson(input.metadata) : undefined,
    },
  });
}
