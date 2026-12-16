import { execSync } from "child_process";
import path from "path";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { INestApplication } from "@nestjs/common";
import { validateDocument, type ConfiguratorDocument } from "@configurator/config-schema";
import { createDefaultState } from "@configurator/configuration-engine";
import { AppException, consumeRate } from "./common";
import { createApp } from "./main";
import { PrismaService } from "./prisma.service";

let app: INestApplication;
let base: string;

beforeAll(async () => {
  execSync("pnpm exec prisma migrate deploy", {
    cwd: path.resolve(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL },
    stdio: "inherit",
  });
  app = await createApp();
  await app.listen(0);
  const address = app.getHttpServer().address();
  const port = typeof address === "object" && address ? address.port : 0;
  base = `http://127.0.0.1:${port}`;
  const prisma = app.get(PrismaService);
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "RateLimitBucket", "AuditEvent", "UsageEvent", "BillingTransaction", "Invitation", "Lead", "CustomerConfiguration", "Publication", "ConfiguratorVersion", "Option", "OptionGroup", "ProductComponent", "Product", "ConfigurationRule", "PriceRule", "Asset", "Configurator", "Project", "Workspace", "Subscription", "OrganizationMember", "Organization", "RefreshToken", "User" CASCADE',
  );
});

afterAll(async () => {
  await app.close();
});

it("registers, prices, publishes an immutable version, and stores the server price on a lead", async () => {
  const owner = await json<Session>("/api/auth/register", {
    method: "POST",
    body: { name: "Ada North", email: "ada@atelier.test", password: "correct-horse", organizationName: "Atelier North" },
  });
  expect(owner.status).toBe(201);
  const token = owner.body.accessToken;
  const orgId = owner.body.organizations[0]?.id;
  if (!orgId) throw new Error("Registration did not return an organization.");
  await grant(orgId, "business");

  const project = await json<{ id: string }>(`/api/organizations/${orgId}/projects`, {
    method: "POST",
    token,
    body: { name: "Seating", description: "Line" },
  });
  expect(project.status).toBe(201);
  const created = await json<{ id: string }>(`/api/projects/${project.body.id}/configurators`, {
    method: "POST",
    token,
    body: { name: "Modular Sofa", template: "modular-sofa" },
  });
  expect(created.status).toBe(201);
  const id = created.body.id;
  const loaded = await json<{ draft: unknown }>(`/api/configurators/${id}`, { token });
  const draft = documentFrom(loaded.body.draft);
  const quote = await json<{ quote: { totalMinor: number }; violations: unknown[] }>(`/api/configurators/${id}/quote`, {
    method: "POST",
    token,
    body: { state: createDefaultState(draft) },
  });
  expect(quote.status).toBe(200);
  expect(quote.body.quote.totalMinor).toBe(233000);
  expect(quote.body.violations).toEqual([]);

  const published = await json<{ embedHtml: string }>(`/api/configurators/${id}/publications`, {
    method: "POST",
    token,
    body: { slug: "modular-sofa" },
  });
  expect(published.status).toBe(201);
  expect(published.body.embedHtml).toContain("/embed/modular-sofa");

  const edited = structuredClone(draft);
  edited.product.basePriceMinor = 100;
  const saved = await json(`/api/configurators/${id}/draft`, { method: "PUT", token, body: edited });
  expect(saved.status).toBe(200);

  const publicDoc = await json<{ document: unknown }>("/api/public/configurators/modular-sofa");
  const publishedDocument = documentFrom(publicDoc.body.document);
  expect(publishedDocument.product.basePriceMinor).toBe(189000);
  const publicQuote = await json<{ quote: { totalMinor: number } }>("/api/public/configurators/modular-sofa/quote", {
    method: "POST",
    body: { state: createDefaultState(publishedDocument) },
  });
  expect(publicQuote.body.quote.totalMinor).toBe(233000);

  const outsider = await json<Session>("/api/auth/register", {
    method: "POST",
    body: { name: "Outsider", email: "out@atelier.test", password: "correct-horse", organizationName: "Other" },
  });
  const denied = await json(`/api/projects/${project.body.id}`, { token: outsider.body.accessToken });
  expect(denied.status).toBe(404);

  const viewer = await json<Session>("/api/auth/register", {
    method: "POST",
    body: { name: "Viewer", email: "view@atelier.test", password: "correct-horse", organizationName: "Viewer Org" },
  });
  const added = await json(`/api/organizations/${orgId}/members`, {
    method: "POST",
    token,
    body: { email: "view@atelier.test", role: "VIEWER" },
  });
  expect(added.status).toBe(201);
  const forbidden = await json(`/api/configurators/${id}/draft`, {
    method: "PUT",
    token: viewer.body.accessToken,
    body: edited,
  });
  expect(forbidden.status).toBe(403);

  const lead = await json<{ totalMinor: number }>("/api/public/configurators/modular-sofa/leads", {
    method: "POST",
    body: {
      state: createDefaultState(publishedDocument),
      name: "Customer",
      email: "customer@example.com",
      message: "Please quote this sofa.",
    },
  });
  expect(lead.status).toBe(201);
  expect(lead.body.totalMinor).toBe(233000);
  const leads = await json<{ leads: Array<{ totalMinor: number }> }>(`/api/organizations/${orgId}/leads`, { token });
  expect(leads.body.leads).toHaveLength(1);
  expect(leads.body.leads[0]?.totalMinor).toBe(233000);

  const text = new FormData();
  text.append("file", new File([Buffer.from("hello")], "notes.txt", { type: "text/plain" }));
  const rejected = await fetch(`${base}/api/organizations/${orgId}/assets`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: text,
  });
  expect(rejected.status).toBe(400);

  const form = new FormData();
  form.append("file", new File([minimalGlb()], "box.glb", { type: "model/gltf-binary" }));
  const uploaded = await fetch(`${base}/api/organizations/${orgId}/assets`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  expect(uploaded.status).toBe(201);
  const asset = (await uploaded.json()) as { id: string; kind: string };
  expect(asset.kind).toBe("MODEL");
  const bytes = await fetch(`${base}/api/assets/${asset.id}/content`, { headers: { Authorization: `Bearer ${token}` } });
  expect(bytes.status).toBe(200);
  expect(bytes.headers.get("content-type")).toContain("model/gltf-binary");

  const renamed = await json(`/api/configurators/${id}/publications`, {
    method: "POST",
    token,
    body: { slug: "renamed-sofa" },
  });
  expect(renamed.status).toBe(409);
  const republished = await json<{ slug: string; versionNumber: number }>(`/api/configurators/${id}/publications`, {
    method: "POST",
    token,
    body: { slug: "modular-sofa" },
  });
  expect(republished.status).toBe(201);
  expect(republished.body.slug).toBe("modular-sofa");
  expect(republished.body.versionNumber).toBeGreaterThan(1);
});

it("enforces the free plan, keeps checkout from changing it, and lets an administrator assign a plan", async () => {
  const owner = await json<Session>("/api/auth/register", {
    method: "POST",
    body: { name: "Free Maker", email: "free@atelier.test", password: "correct-horse", organizationName: "Free Workshop" },
  });
  expect(owner.status).toBe(201);
  expect(owner.body.user.platformRole).toBe("USER");
  const token = owner.body.accessToken;
  const orgId = owner.body.organizations[0]?.id;
  if (!orgId) throw new Error("Registration did not return an organization.");

  const billing = await json<{ plan: { code: string }; paymentProvider: string }>(`/api/organizations/${orgId}/billing`, { token });
  expect(billing.status).toBe(200);
  expect(billing.body.plan.code).toBe("free");
  expect(billing.body.paymentProvider).toBe("unavailable");

  const first = await json<{ id: string }>(`/api/organizations/${orgId}/projects`, {
    method: "POST",
    token,
    body: { name: "Only project", description: "" },
  });
  expect(first.status).toBe(201);
  const second = await json(`/api/organizations/${orgId}/projects`, {
    method: "POST",
    token,
    body: { name: "Second project", description: "" },
  });
  expect(second.status).toBe(403);
  expect(second.body).toMatchObject({ error: { code: "plan_limit" } });

  const created = await json<{ id: string }>(`/api/projects/${first.body.id}/configurators`, {
    method: "POST",
    token,
    body: { name: "Free Sofa", template: "modular-sofa" },
  });
  expect(created.status).toBe(201);
  const published = await json(`/api/configurators/${created.body.id}/publications`, {
    method: "POST",
    token,
    body: { slug: "free-sofa" },
  });
  expect(published.status).toBe(201);
  const extra = await json<{ id: string }>(`/api/projects/${first.body.id}/configurators`, {
    method: "POST",
    token,
    body: { name: "Second Sofa", template: "blank" },
  });
  const blockedPublish = await json(`/api/configurators/${extra.body.id}/publications`, {
    method: "POST",
    token,
    body: { slug: "second-sofa" },
  });
  expect(blockedPublish.status).toBe(403);

  const loaded = await json<{ document: { product: { basePriceMinor: number } }; capabilities: { leads: boolean; showBranding: boolean } }>(
    "/api/public/configurators/free-sofa",
  );
  expect(loaded.body.capabilities.leads).toBe(false);
  expect(loaded.body.capabilities.showBranding).toBe(true);
  const lead = await json("/api/public/configurators/free-sofa/leads", {
    method: "POST",
    body: { state: createDefaultState(documentFrom(loaded.body.document)), name: "Ada", email: "ada@example.com", phone: "+100000000" },
  });
  expect(lead.status).toBe(403);
  expect(lead.body).toMatchObject({ error: { code: "plan_feature" } });

  const form = new FormData();
  form.append("file", new File([minimalGlb()], "box.glb", { type: "model/gltf-binary" }));
  const uploaded = await fetch(`${base}/api/organizations/${orgId}/assets`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  expect(uploaded.status).toBe(403);

  const added = await json(`/api/organizations/${orgId}/members`, {
    method: "POST",
    token,
    body: { email: "view@atelier.test", role: "VIEWER" },
  });
  expect(added.status).toBe(403);

  const requested = await json<{ checkout: { status: string }; planUnchanged: string; transaction: { status: string } }>(
    `/api/organizations/${orgId}/billing/requests`,
    { method: "POST", token, body: { planCode: "starter" } },
  );
  expect(requested.status).toBe(201);
  expect(requested.body.checkout.status).toBe("unavailable");
  expect(requested.body.planUnchanged).toBe("free");
  expect(requested.body.transaction.status).toBe("PENDING");
  const stillFree = await json<{ plan: { code: string }; transactions: Array<{ status: string }> }>(`/api/organizations/${orgId}/billing`, { token });
  expect(stillFree.body.plan.code).toBe("free");
  expect(stillFree.body.transactions.some((item) => item.status === "PAID")).toBe(false);

  const analyticsDenied = await json(`/api/organizations/${orgId}/analytics`, { token });
  expect(analyticsDenied.status).toBe(403);
  const outsider = await json<Session>("/api/auth/register", {
    method: "POST",
    body: { name: "Other Maker", email: "other-free@atelier.test", password: "correct-horse", organizationName: "Elsewhere" },
  });
  const hidden = await json(`/api/organizations/${orgId}/overview`, { token: outsider.body.accessToken });
  expect(hidden.status).toBe(404);

  const prisma = app.get(PrismaService);
  const account = await prisma.user.findUniqueOrThrow({ where: { email: "free@atelier.test" } });
  await prisma.user.update({ where: { id: account.id }, data: { platformRole: "PLATFORM_ADMIN" } });
  const assigned = await json<{ planCode: string }>(`/api/admin/organizations/${orgId}/subscription`, {
    method: "PATCH",
    token,
    body: { planCode: "business" },
  });
  expect(assigned.status).toBe(200);
  expect(assigned.body.planCode).toBe("business");
  const deniedAdmin = await json(`/api/admin/organizations`, { token: outsider.body.accessToken });
  expect(deniedAdmin.status).toBe(403);

  const third = await json(`/api/organizations/${orgId}/projects`, {
    method: "POST",
    token,
    body: { name: "After upgrade", description: "" },
  });
  expect(third.status).toBe(201);
  const open = await json<{ capabilities: { leads: boolean; showBranding: boolean }; document: unknown }>("/api/public/configurators/free-sofa");
  expect(open.body.capabilities.leads).toBe(true);
  expect(open.body.capabilities.showBranding).toBe(false);
  const stored = await json<{ id: string }>("/api/public/configurators/free-sofa/leads", {
    method: "POST",
    body: {
      state: createDefaultState(documentFrom(open.body.document)),
      name: "Nora",
      email: "nora@example.com",
      phone: "+15551212",
      message: "A real request",
    },
  });
  expect(stored.status).toBe(201);
  const reviewed = await json<{ status: string }>(`/api/organizations/${orgId}/leads/${stored.body.id}`, {
    method: "PATCH",
    token,
    body: { status: "IN_REVIEW" },
  });
  expect(reviewed.status).toBe(200);
  expect(reviewed.body.status).toBe("IN_REVIEW");
  const exported = await fetch(`${base}/api/organizations/${orgId}/leads/export`, { headers: { Authorization: `Bearer ${token}` } });
  expect(exported.status).toBe(200);
  expect(exported.headers.get("content-type")).toContain("text/csv");
  expect(await exported.text()).toContain("nora@example.com");
  const report = await json<{ totals: { views: number; leads: number }; advanced: { conversion: number | null; popular: unknown[] } | null }>(
    `/api/organizations/${orgId}/analytics?days=30`,
    { token },
  );
  expect(report.status).toBe(200);
  expect(report.body.totals.views).toBe(1);
  expect(report.body.totals.leads).toBe(1);
  expect(report.body.advanced?.conversion).toBe(1);
  expect(report.body.advanced?.popular.length).toBeGreaterThan(0);

  const priced = await json<{ monthlyPriceCents: number }>("/api/admin/plans/starter", {
    method: "PATCH",
    token,
    body: { monthlyPriceCents: 3100 },
  });
  expect(priced.status).toBe(200);
  const plans = await json<{ plans: Array<{ code: string; monthlyPriceCents: number }> }>("/api/plans");
  expect(plans.body.plans.find((plan) => plan.code === "starter")?.monthlyPriceCents).toBe(3100);
  await json("/api/admin/plans/starter", { method: "PATCH", token, body: { monthlyPriceCents: 2900 } });
});

it("revokes every session when a refresh token is presented twice", async () => {
  const owner = await json<{ refreshToken: string }>("/api/auth/register", {
    method: "POST",
    body: { name: "Reva Lind", email: "reva@atelier.test", password: "correct-horse", organizationName: "Reuse Workshop" },
  });
  expect(owner.status).toBe(201);
  const rotated = await json<{ refreshToken: string }>("/api/auth/refresh", {
    method: "POST",
    body: { refreshToken: owner.body.refreshToken },
  });
  expect(rotated.status).toBe(200);
  const reused = await json<{ error: { code: string } }>("/api/auth/refresh", {
    method: "POST",
    body: { refreshToken: owner.body.refreshToken },
  });
  expect(reused.status).toBe(401);
  expect(reused.body.error.code).toBe("session_reused");
  const family = await json("/api/auth/refresh", {
    method: "POST",
    body: { refreshToken: rotated.body.refreshToken },
  });
  expect(family.status).toBe(401);
});

it("keeps the rate limit in the database", async () => {
  const prisma = app.get(PrismaService);
  const key = `register:rate-${Date.now()}`;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    await consumeRate(prisma, key, 10, 60_000);
  }
  await expect(consumeRate(prisma, key, 10, 60_000)).rejects.toBeInstanceOf(AppException);
  const stored = await prisma.rateLimitBucket.findUniqueOrThrow({ where: { key } });
  expect(stored.count).toBe(11);
});

async function grant(organizationId: string, code: "free" | "starter" | "studio" | "business") {
  const prisma = app.get(PrismaService);
  const plan = await prisma.plan.findUniqueOrThrow({ where: { code } });
  await prisma.subscription.update({
    where: { organizationId },
    data: { planId: plan.id, limitOverrides: undefined, featureOverrides: undefined },
  });
}

type Session = { accessToken: string; user: { platformRole: string }; organizations: Array<{ id: string }> };

async function json<T>(pathname: string, init: { method?: string; token?: string; body?: unknown } = {}) {
  const headers = new Headers();
  if (init.token) headers.set("Authorization", `Bearer ${init.token}`);
  if (init.body) headers.set("Content-Type", "application/json");
  const response = await fetch(`${base}${pathname}`, {
    method: init.method ?? "GET",
    headers,
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : {}) as T };
}

function documentFrom(value: unknown): ConfiguratorDocument {
  const validated = validateDocument(value);
  if (!validated.ok) throw new Error(validated.issues.map((issue) => issue.message).join("; "));
  return validated.document;
}

function minimalGlb(): Buffer {
  const jsonChunk = Buffer.from(JSON.stringify({ asset: { version: "2.0" } }));
  const padding = Buffer.alloc((4 - (jsonChunk.length % 4)) % 4, 0x20);
  const chunk = Buffer.concat([jsonChunk, padding]);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + chunk.length, 8);
  const chunkHeader = Buffer.alloc(8);
  chunkHeader.writeUInt32LE(chunk.length, 0);
  chunkHeader.writeUInt32LE(0x4e4f534a, 4);
  return Buffer.concat([header, chunkHeader, chunk]);
}
