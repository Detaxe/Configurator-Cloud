import type { ConfiguratorDocument, ConfigurationState } from "@configurator/config-schema";
import type {
  AssetRecord,
  ConfiguratorDetail,
  LeadRecord,
  Member,
  Organization,
  PlanSummary,
  PricedConfiguration,
  Project,
  ProjectDetail,
  PublicConfigurator,
  PublicationResult,
  Quote,
  SessionPayload,
} from "./types";

export class StudioApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

type Overview = {
  periodDays: number;
  plan: { code: string; name: string; monthlyPriceCents: number; currency: string; status: string; currentPeriodEnd: string };
  usage: Record<string, { used: number; limit: number }>;
  counts: { projects: number; published: number; views: number; leads: number };
  features: Record<string, boolean>;
  projects: Project[];
  activity: Array<{ id: string; action: string; entityType: string; createdAt: string }>;
};

type AnalyticsReport = {
  days: number;
  views: Array<{ day: string; count: number }>;
  leads: Array<{ day: string; count: number }>;
  totals: { views: number; leads: number };
  advanced: null | { conversion: number | null; popular: Array<{ count: number; label: string; configuratorName: string }> };
};

type BillingAccount = {
  plan: { code: string; name: string; monthlyPriceCents: number; currency: string; status: string; currentPeriodEnd: string };
  limits: PlanSummary["limits"];
  usage: { projects: number; published: number; storageBytes: number; members: number; pendingInvitations: number; workspaces: number };
  features: Record<string, boolean>;
  reserved: string[];
  paymentProvider: "unavailable";
  transactions: Array<{ id: string; planCode: string; amountCents: number; currency: string; status: string; description: string; createdAt: string }>;
};

type RequestOptions = {
  method?: string;
  json?: unknown;
  body?: BodyInit;
  token?: string | null;
};

export type { AnalyticsReport, BillingAccount, Overview };

export class StudioClient {
  accessToken: string | null = null;

  constructor(private readonly baseUrl = "") {}

  register(input: { name: string; email: string; password: string; organizationName: string }) {
    return this.request<SessionPayload>("/api/auth/register", { method: "POST", json: input, token: null });
  }

  login(email: string, password: string) {
    return this.request<SessionPayload>("/api/auth/login", { method: "POST", json: { email, password }, token: null });
  }

  refresh(refreshToken: string) {
    return this.request<SessionPayload>("/api/auth/refresh", { method: "POST", json: { refreshToken }, token: null });
  }

  logout(refreshToken: string) {
    return this.request<{ ok: boolean }>("/api/auth/logout", { method: "POST", json: { refreshToken }, token: null });
  }

  organizations() {
    return this.request<{ organizations: Organization[] }>("/api/organizations");
  }

  createOrganization(name: string) {
    return this.request<Organization>("/api/organizations", { method: "POST", json: { name } });
  }

  members(orgId: string) {
    return this.request<{ members: Member[] }>(`/api/organizations/${orgId}/members`);
  }

  addMember(orgId: string, email: string, role: "ADMIN" | "EDITOR" | "VIEWER") {
    return this.request<Member>(`/api/organizations/${orgId}/members`, { method: "POST", json: { email, role } });
  }

  projects(orgId: string) {
    return this.request<{ projects: Project[] }>(`/api/organizations/${orgId}/projects`);
  }

  createProject(orgId: string, name: string, description: string) {
    return this.request<Project>(`/api/organizations/${orgId}/projects`, { method: "POST", json: { name, description } });
  }

  project(projectId: string) {
    return this.request<ProjectDetail>(`/api/projects/${projectId}`);
  }

  createConfigurator(projectId: string, name: string, template: "blank" | "modular-sofa") {
    return this.request<{ id: string; name: string }>(`/api/projects/${projectId}/configurators`, {
      method: "POST",
      json: { name, template },
    });
  }

  configurator(id: string) {
    return this.request<ConfiguratorDetail>(`/api/configurators/${id}`);
  }

  saveDraft(id: string, document: ConfiguratorDocument) {
    return this.request<ConfiguratorDetail & PricedConfiguration>(`/api/configurators/${id}/draft`, { method: "PUT", json: document });
  }

  quoteDraft(id: string, state: ConfigurationState) {
    return this.request<PricedConfiguration>(`/api/configurators/${id}/quote`, { method: "POST", json: { state } });
  }

  previewLink(id: string) {
    return this.request<{ previewKey: string; url: string }>(`/api/configurators/${id}/preview-link`, { method: "POST" });
  }

  publish(id: string, slug: string) {
    return this.request<PublicationResult>(`/api/configurators/${id}/publications`, { method: "POST", json: { slug } });
  }

  unpublish(id: string) {
    return this.request<{ ok: boolean }>(`/api/configurators/${id}/unpublish`, { method: "POST" });
  }

  assets(orgId: string) {
    return this.request<{ assets: AssetRecord[] }>(`/api/organizations/${orgId}/assets`);
  }

  uploadAsset(orgId: string, file: File) {
    const body = new FormData();
    body.append("file", file);
    return this.request<AssetRecord>(`/api/organizations/${orgId}/assets`, { method: "POST", body });
  }

  deleteAsset(id: string) {
    return this.request<{ ok: boolean }>(`/api/assets/${id}`, { method: "DELETE" });
  }

  leads(orgId: string, query = "") {
    return this.request<{ leads: LeadRecord[] }>(`/api/organizations/${orgId}/leads${query}`);
  }

  updateLead(orgId: string, leadId: string, status: LeadRecord["status"]) {
    return this.request<LeadRecord>(`/api/organizations/${orgId}/leads/${leadId}`, { method: "PATCH", json: { status } });
  }

  async exportLeads(orgId: string, query = ""): Promise<Blob> {
    const headers = new Headers();
    if (this.accessToken) headers.set("Authorization", `Bearer ${this.accessToken}`);
    const response = await fetch(`${this.baseUrl}/api/organizations/${orgId}/leads/export${query}`, { headers });
    if (!response.ok) {
      const text = await response.text();
      const payload = text ? (JSON.parse(text) as { error?: { code?: string; message?: string; details?: unknown } }) : {};
      throw new StudioApiError(response.status, payload.error?.code ?? "http_error", payload.error?.message ?? "Request failed.", payload.error?.details);
    }
    return response.blob();
  }

  plans() {
    return this.request<{ plans: PlanSummary[]; paymentProvider: "unavailable" }>("/api/plans", { token: null });
  }

  overview(orgId: string) {
    return this.request<Overview>(`/api/organizations/${orgId}/overview`);
  }

  analytics(orgId: string, days: number) {
    return this.request<AnalyticsReport>(`/api/organizations/${orgId}/analytics?days=${days}`);
  }

  billing(orgId: string) {
    return this.request<BillingAccount>(`/api/organizations/${orgId}/billing`);
  }

  requestPlan(orgId: string, planCode: string) {
    return this.request<{ checkout: { status: string; reason: string }; planUnchanged: string; transaction: { status: string; description: string } }>(
      `/api/organizations/${orgId}/billing/requests`,
      { method: "POST", json: { planCode } },
    );
  }

  renameOrganization(orgId: string, name: string) {
    return this.request<Organization>(`/api/organizations/${orgId}`, { method: "PATCH", json: { name } });
  }

  workspaces(orgId: string) {
    return this.request<{ workspaces: Array<{ id: string; name: string; kind: "PERSONAL" | "TEAM"; projectCount: number }> }>(
      `/api/organizations/${orgId}/workspaces`,
    );
  }

  createWorkspace(orgId: string, name: string) {
    return this.request<{ id: string; name: string; kind: string; projectCount: number }>(`/api/organizations/${orgId}/workspaces`, {
      method: "POST",
      json: { name },
    });
  }

  configurators(orgId: string) {
    return this.request<{
      configurators: Array<{
        id: string;
        name: string;
        projectId: string;
        projectName: string;
        updatedAt: string;
        publicSlug: string | null;
        publicationStatus: string | null;
      }>;
    }>(`/api/organizations/${orgId}/configurators`);
  }

  invitations(orgId: string) {
    return this.request<{ invitations: Array<{ id: string; email: string; role: string; expiresAt: string; expired: boolean }> }>(
      `/api/organizations/${orgId}/invitations`,
    );
  }

  invite(orgId: string, email: string, role: "ADMIN" | "EDITOR" | "VIEWER") {
    return this.request<{ url: string; email: string; expiresAt: string }>(`/api/organizations/${orgId}/invitations`, {
      method: "POST",
      json: { email, role },
    });
  }

  invitation(token: string) {
    return this.request<{ email: string; role: string; organizationName: string; expiresAt: string }>(`/api/invitations/${token}`, { token: null });
  }

  acceptInvitation(token: string) {
    return this.request<{ organizationId: string; role: string }>(`/api/invitations/${token}/accept`, { method: "POST" });
  }

  adminUsers() {
    return this.request<{ users: Array<{ id: string; email: string; name: string; platformRole: string; createdAt: string; organizationCount: number }> }>(
      "/api/admin/users",
    );
  }

  adminOrganizations() {
    return this.request<{
      organizations: Array<{
        id: string;
        name: string;
        slug: string;
        planCode: string | null;
        planName: string | null;
        projects: number;
        members: number;
        leads: number;
        published: number;
        storageBytes: number;
        views: number;
      }>;
    }>("/api/admin/organizations");
  }

  adminProjects() {
    return this.request<{ projects: Array<{ id: string; name: string; organizationName: string; configuratorCount: number; updatedAt: string }> }>(
      "/api/admin/projects",
    );
  }

  adminLeads() {
    return this.request<{ leads: Array<{ id: string; organizationName: string; configuratorName: string; status: string; email: string; createdAt: string }> }>(
      "/api/admin/leads",
    );
  }

  adminEvents() {
    return this.request<{ events: Array<{ id: string; action: string; entityType: string; createdAt: string; organizationId: string | null }> }>(
      "/api/admin/events",
    );
  }

  assignPlan(orgId: string, planCode: string, limitOverrides?: Record<string, number> | null) {
    return this.request<{ planCode: string }>(`/api/admin/organizations/${orgId}/subscription`, {
      method: "PATCH",
      json: { planCode, limitOverrides },
    });
  }

  updatePlanPrice(code: string, monthlyPriceCents: number) {
    return this.request<{ code: string; monthlyPriceCents: number }>(`/api/admin/plans/${code}`, {
      method: "PATCH",
      json: { monthlyPriceCents },
    });
  }

  published(slug: string) {
    return this.request<PublicConfigurator>(`/api/public/configurators/${slug}`, { token: null });
  }

  quotePublished(slug: string, state: ConfigurationState) {
    return this.request<PricedConfiguration>(`/api/public/configurators/${slug}/quote`, { method: "POST", json: { state }, token: null });
  }

  sendLead(slug: string, input: { state: ConfigurationState; name: string; email: string; phone?: string; message?: string }) {
    return this.request<{ id?: string; totalMinor: number; currency: string; lines: Quote["lines"] }>(
      `/api/public/configurators/${slug}/leads`,
      { method: "POST", json: input, token: null },
    );
  }

  preview(previewKey: string) {
    return this.request<PublicConfigurator>(`/api/public/preview/${previewKey}`, { token: null });
  }

  quotePreview(previewKey: string, state: ConfigurationState) {
    return this.request<PricedConfiguration>(`/api/public/preview/${previewKey}/quote`, {
      method: "POST",
      json: { state },
      token: null,
    });
  }

  private async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const headers = new Headers();
    const token = options.token === undefined ? this.accessToken : options.token;
    if (token) headers.set("Authorization", `Bearer ${token}`);
    if (options.json !== undefined) headers.set("Content-Type", "application/json");
    const response = await fetch(`${this.baseUrl}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.json !== undefined ? JSON.stringify(options.json) : options.body,
    });
    const text = await response.text();
    const payload = text ? (JSON.parse(text) as { error?: { code?: string; message?: string; details?: unknown } }) : {};
    if (!response.ok) {
      throw new StudioApiError(response.status, payload.error?.code ?? "http_error", payload.error?.message ?? "Request failed.", payload.error?.details);
    }
    return payload as T;
  }
}
