import "dotenv/config";
import bcrypt from "bcrypt";
import { modularSofaDocument } from "@configurator/config-schema";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { ensurePlans } from "../src/plans";
import { subscriptionPeriod } from "../src/provision";
import { asJson, replaceProjection } from "../src/projection";
import { createHash } from "crypto";
import { canonicalJson } from "@configurator/config-schema";

async function main(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed while NODE_ENV is production.");
  }
  if (process.env.SEED_DEMO !== "true") {
    console.log("SEED_DEMO is not true. Skipping.");
    return;
  }
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  const email = "demo@configurator.studio";
  const password = process.env.SEED_DEMO_PASSWORD ?? "studio-demo-pass";
  const passwordHash = await bcrypt.hash(password, 12);
  const document = modularSofaDocument();
  const user = await prisma.user.upsert({
    where: { email },
    update: { name: "Demo Manufacturer", passwordHash },
    create: { email, name: "Demo Manufacturer", passwordHash },
  });
  const organization = await prisma.organization.upsert({
    where: { slug: "atelier-north" },
    update: { name: "Atelier North" },
    create: { name: "Atelier North", slug: "atelier-north" },
  });
  await prisma.organizationMember.upsert({
    where: { organizationId_userId: { organizationId: organization.id, userId: user.id } },
    update: { role: "OWNER" },
    create: { organizationId: organization.id, userId: user.id, role: "OWNER" },
  });
  await ensurePlans(prisma);
  const studio = await prisma.plan.findUnique({ where: { code: "studio" } });
  if (!studio) throw new Error("Studio plan is missing.");
  const period = subscriptionPeriod();
  await prisma.subscription.upsert({
    where: { organizationId: organization.id },
    update: { planId: studio.id, status: "ACTIVE", provider: "MANUAL" },
    create: {
      organizationId: organization.id,
      planId: studio.id,
      status: "ACTIVE",
      provider: "MANUAL",
      currentPeriodStart: period.start,
      currentPeriodEnd: period.end,
    },
  });
  let workspace = await prisma.workspace.findFirst({ where: { organizationId: organization.id }, orderBy: { createdAt: "asc" } });
  if (!workspace) {
    workspace = await prisma.workspace.create({
      data: { organizationId: organization.id, name: "Personal", kind: "PERSONAL" },
    });
  }
  let project = await prisma.project.findFirst({ where: { organizationId: organization.id, name: "Seating" } });
  if (!project) {
    project = await prisma.project.create({
      data: { organizationId: organization.id, workspaceId: workspace.id, name: "Seating", description: "Modular seating line." },
    });
  }
  let configurator = await prisma.configurator.findFirst({ where: { projectId: project.id, name: document.name } });
  if (!configurator) {
    configurator = await prisma.configurator.create({
      data: {
        organizationId: organization.id,
        projectId: project.id,
        name: document.name,
        draft: asJson(document),
        schemaVersion: document.schemaVersion,
        previewKey: "demo-preview-modular-sofa",
      },
    });
  } else {
    configurator = await prisma.configurator.update({
      where: { id: configurator.id },
      data: { draft: asJson(document), schemaVersion: document.schemaVersion, previewKey: configurator.previewKey ?? "demo-preview-modular-sofa" },
    });
  }
  await prisma.$transaction(async (tx) => {
    await replaceProjection(tx, configurator.id, organization.id, document);
  });
  const hash = createHash("sha256").update(canonicalJson(document)).digest("hex");
  const existingPublication = await prisma.publication.findUnique({ where: { publicSlug: "modular-sofa" } });
  const reused = await prisma.configuratorVersion.findFirst({
    where: { configuratorId: configurator.id, contentHash: hash },
    orderBy: { versionNumber: "desc" },
  });
  const version =
    reused ??
    (await prisma.configuratorVersion.create({
      data: {
        configuratorId: configurator.id,
        versionNumber: (await prisma.configuratorVersion.count({ where: { configuratorId: configurator.id } })) + 1,
        document: asJson(document),
        contentHash: hash,
        createdById: user.id,
      },
    }));
  if (existingPublication) {
    await prisma.publication.update({
      where: { id: existingPublication.id },
      data: { versionId: version.id, status: "ACTIVE", publishedAt: new Date(), unpublishedAt: null, configuratorId: configurator.id },
    });
  } else {
    await prisma.publication.create({
      data: {
        configuratorId: configurator.id,
        organizationId: organization.id,
        versionId: version.id,
        publicSlug: "modular-sofa",
        status: "ACTIVE",
        publishedAt: new Date(),
      },
    });
  }
  console.log(`Seeded ${email} / ${password} and published /modular-sofa`);
  await prisma.$disconnect();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
