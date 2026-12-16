import { collectAssetIds, type ConfiguratorDocument } from "@configurator/config-schema";
import { Prisma } from "./generated/prisma/client";
import type { PrismaService } from "./prisma.service";

type Tx = Prisma.TransactionClient;

export function asJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

export async function replaceProjection(
  tx: Tx,
  configuratorId: string,
  organizationId: string,
  document: ConfiguratorDocument,
): Promise<void> {
  await tx.configurationRule.deleteMany({ where: { configuratorId } });
  await tx.priceRule.deleteMany({ where: { configuratorId } });
  await tx.optionGroup.deleteMany({ where: { configuratorId } });
  await tx.product.deleteMany({ where: { configuratorId } });
  await tx.product.create({
    data: {
      configuratorId,
      organizationId,
      name: document.product.name,
      sku: document.product.sku ?? null,
      basePriceMinor: document.product.basePriceMinor,
      currency: document.currency,
      components: {
        create: document.components.map((component) => ({
          key: component.key,
          name: component.name,
          required: component.required,
          defaultIncluded: component.defaultIncluded,
          priceMinor: component.priceMinor,
          sortOrder: component.sortOrder,
          meshAssetId: component.mesh.type === "glb" ? component.mesh.assetId : null,
        })),
      },
    },
  });
  for (const group of document.optionGroups) {
    await tx.optionGroup.create({
      data: {
        configuratorId,
        key: group.key,
        name: group.name,
        selection: group.selection === "single" ? "SINGLE" : "MULTIPLE",
        required: group.required,
        sortOrder: group.sortOrder,
        options: {
          create: group.options.map((option) => ({
            key: option.key,
            name: option.name,
            priceMode: option.price.mode === "none" ? "NONE" : option.price.mode === "fixed" ? "FIXED" : "PERCENT_OF_BASE",
            amountMinor: option.price.mode === "fixed" ? option.price.amountMinor : 0,
            bps: option.price.mode === "percent_of_base" ? option.price.bps : 0,
            materialKey: option.materialId ?? null,
            sortOrder: option.sortOrder,
          })),
        },
      },
    });
  }
  if (document.rules.length > 0) {
    await tx.configurationRule.createMany({
      data: document.rules.map((rule, index) => ({
        configuratorId,
        name: rule.name,
        definition: asJson(rule),
        sortOrder: index,
      })),
    });
  }
  if (document.priceRules.length > 0) {
    await tx.priceRule.createMany({
      data: document.priceRules.map((rule, index) => ({
        configuratorId,
        name: rule.name,
        definition: asJson(rule),
        sortOrder: index,
      })),
    });
  }
}

export async function hasUnknownAssets(prisma: PrismaService, organizationId: string, document: ConfiguratorDocument): Promise<boolean> {
  const ids = [...new Set(collectAssetIds(document))];
  if (ids.length === 0) return false;
  const found = await prisma.asset.findMany({ where: { organizationId, id: { in: ids } }, select: { id: true } });
  return found.length !== ids.length;
}
