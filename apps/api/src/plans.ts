import { PLAN_CATALOG, catalogPlan, isPlanCode, resolveEntitlement, type PlanCode, type PlanDefinition } from "@configurator/billing";
import type { PrismaClient } from "./generated/prisma/client";
import { asJson } from "./projection";

type PlanRow = {
  code: string;
  name: string;
  monthlyPriceCents: number;
  currency: string;
  limits: unknown;
  features: unknown;
  reserved: unknown;
  sortOrder: number;
};

export async function ensurePlans(prisma: PrismaClient): Promise<void> {
  for (const plan of PLAN_CATALOG) {
    await prisma.plan.upsert({
      where: { code: plan.code },
      update: {},
      create: {
        code: plan.code,
        name: plan.name,
        monthlyPriceCents: plan.monthlyPriceCents,
        currency: plan.currency,
        limits: asJson(plan.limits),
        features: asJson(plan.features),
        reserved: asJson(plan.reserved),
        sortOrder: plan.sortOrder,
      },
    });
  }
}

export function planFromRow(row: PlanRow): PlanDefinition {
  const fallback = isPlanCode(row.code) ? catalogPlan(row.code) : catalogPlan("free");
  const resolved = resolveEntitlement(fallback, row.limits, mergeRecords(row.features, row.reserved));
  return {
    code: (isPlanCode(row.code) ? row.code : "free") satisfies PlanCode,
    name: row.name,
    monthlyPriceCents: row.monthlyPriceCents,
    currency: "EUR",
    sortOrder: row.sortOrder,
    limits: resolved.limits,
    features: resolved.features,
    reserved: resolved.reserved,
  };
}

function mergeRecords(left: unknown, right: unknown): Record<string, unknown> {
  return {
    ...(isRecord(left) ? left : {}),
    ...(isRecord(right) ? right : {}),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
