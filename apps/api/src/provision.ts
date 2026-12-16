import type { Prisma } from "./generated/prisma/client";

export function subscriptionPeriod(from = new Date()): { start: Date; end: Date } {
  return { start: from, end: new Date(from.getTime() + 30 * 24 * 60 * 60 * 1000) };
}

export async function provisionOrganization(tx: Prisma.TransactionClient, userId: string, name: string, slug: string) {
  const organization = await tx.organization.create({
    data: {
      name,
      slug,
      members: { create: { userId, role: "OWNER" } },
      workspaces: { create: { name: "Personal", kind: "PERSONAL" } },
    },
  });
  const plan = await tx.plan.findUnique({ where: { code: "free" } });
  if (!plan) throw new Error("The free plan has not been created.");
  const period = subscriptionPeriod();
  await tx.subscription.create({
    data: {
      organizationId: organization.id,
      planId: plan.id,
      status: "ACTIVE",
      provider: "MANUAL",
      currentPeriodStart: period.start,
      currentPeriodEnd: period.end,
    },
  });
  return organization;
}
