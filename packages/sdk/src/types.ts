import type { ConfiguratorDocument, ConfigurationState } from "@configurator/config-schema";

export type Role = "OWNER" | "ADMIN" | "EDITOR" | "VIEWER";

export type Organization = {
  id: string;
  name: string;
  slug: string;
  role: Role;
};

export type SessionPayload = {
  accessToken: string;
  refreshToken: string;
  user: { id: string; email: string; name: string; platformRole: "USER" | "PLATFORM_ADMIN" };
  organizations: Organization[];
};

export type Project = {
  id: string;
  name: string;
  description: string;
  updatedAt: string;
  configuratorCount: number;
};

export type ProjectDetail = {
  id: string;
  organizationId: string;
  name: string;
  description: string;
  updatedAt: string;
  configurators: Array<{ id: string; name: string; updatedAt: string; publicSlug: string | null }>;
};

export type AssetRecord = {
  id: string;
  kind: "MODEL" | "TEXTURE" | "IMAGE";
  filename: string;
  mimeType: string;
  byteSize: number;
  createdAt: string;
};

export type QuoteLine = {
  id: string;
  code: string;
  label: string;
  amountMinor: number;
};

export type Quote = {
  currency: string;
  lines: QuoteLine[];
  totalMinor: number;
};

export type PricedConfiguration = {
  state: ConfigurationState;
  violations: Array<{ code: string; message: string; path?: string }>;
  quote: Quote;
};

export type ConfiguratorDetail = {
  id: string;
  projectId: string;
  organizationId: string;
  name: string;
  updatedAt: string;
  draft: unknown;
  draftIssues: Array<{ path: string; message: string }>;
  previewKey: string | null;
  publication: null | {
    id: string;
    slug: string;
    status: "ACTIVE" | "UNPUBLISHED";
    versionNumber: number;
    publishedAt: string | null;
  };
};

export type PublicationResult = {
  id: string;
  slug: string;
  status: string;
  versionNumber: number;
  publishedAt: string | null;
  url: string;
  embedUrl: string;
  embedHtml: string;
};

export type PublicConfigurator = {
  organizationName: string;
  slug: string | null;
  versionNumber: number | null;
  versionId: string | null;
  preview: boolean;
  document: ConfiguratorDocument;
  capabilities: {
    leads: boolean;
    showBranding: boolean;
    brandingHref: string;
  };
};

export type LeadStatus = "NEW" | "IN_REVIEW" | "QUOTED" | "WON" | "LOST" | "ARCHIVED";

export type LeadRecord = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  message: string;
  status: LeadStatus;
  createdAt: string;
  totalMinor: number;
  currency: string;
  publicSlug: string;
  configuratorId: string;
  configuratorName: string;
  state: ConfigurationState;
  quote: Quote;
};

export type PlanSummary = {
  code: "free" | "starter" | "studio" | "business";
  name: string;
  monthlyPriceCents: number;
  currency: string;
  limits: {
    projects: number;
    publishedConfigurators: number;
    storageBytes: number;
    workspaces: number;
    members: number;
  };
  features: Record<string, boolean>;
  reserved: string[];
};

export type Member = {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: Role;
};
