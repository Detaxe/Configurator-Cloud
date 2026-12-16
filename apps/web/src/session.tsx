import { StudioApiError, StudioClient, type Organization, type Role, type SessionPayload } from "@configurator/sdk";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

const STORAGE = "configurator.session";
const ORG = "configurator.org";

type Stored = { accessToken: string; refreshToken: string };

type SessionValue = {
  client: StudioClient;
  user: SessionPayload["user"] | null;
  organizations: Organization[];
  orgId: string | null;
  setOrgId: (id: string) => void;
  ready: boolean;
  signIn: (payload: SessionPayload) => void;
  signOut: () => Promise<void>;
  replaceOrganizations: (organizations: Organization[]) => void;
};

const SessionContext = createContext<SessionValue | null>(null);
const rank: Record<Role, number> = { VIEWER: 1, EDITOR: 2, ADMIN: 3, OWNER: 4 };

let refreshInFlight: { token: string; request: Promise<SessionPayload> } | null = null;

function refreshOnce(client: StudioClient, token: string): Promise<SessionPayload> {
  if (refreshInFlight?.token === token) return refreshInFlight.request;
  const request = client.refresh(token).finally(() => {
    if (refreshInFlight?.request === request) refreshInFlight = null;
  });
  refreshInFlight = { token, request };
  return request;
}

export function allows(role: Role | undefined, minimum: Role): boolean {
  return role !== undefined && rank[role] >= rank[minimum];
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const client = useMemo(() => new StudioClient(import.meta.env.VITE_API_URL ?? ""), []);
  const [user, setUser] = useState<SessionPayload["user"] | null>(null);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [orgId, setOrgIdState] = useState<string | null>(() => localStorage.getItem(ORG));
  const [ready, setReady] = useState(false);

  function apply(payload: SessionPayload) {
    client.accessToken = payload.accessToken;
    localStorage.setItem(STORAGE, JSON.stringify({ accessToken: payload.accessToken, refreshToken: payload.refreshToken } satisfies Stored));
    setUser(payload.user);
    setOrganizations(payload.organizations);
    setOrgIdState((current) => {
      const stored = current ?? localStorage.getItem(ORG);
      const next = stored && payload.organizations.some((organization) => organization.id === stored) ? stored : (payload.organizations[0]?.id ?? null);
      if (next) localStorage.setItem(ORG, next);
      return next;
    });
  }

  useEffect(() => {
    const raw = localStorage.getItem(STORAGE);
    if (!raw) {
      setReady(true);
      return;
    }
    let cancelled = false;
    const stored = JSON.parse(raw) as Stored;
    refreshOnce(client, stored.refreshToken)
      .then((payload) => {
        if (!cancelled) apply(payload);
      })
      .catch(() => {
        if (!cancelled) localStorage.removeItem(STORAGE);
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [client]);

  const value: SessionValue = {
    client,
    user,
    organizations,
    orgId,
    ready,
    setOrgId: (id) => {
      localStorage.setItem(ORG, id);
      setOrgIdState(id);
    },
    signIn: apply,
    signOut: async () => {
      const raw = localStorage.getItem(STORAGE);
      if (raw) {
        const stored = JSON.parse(raw) as Stored;
        await client.logout(stored.refreshToken).catch(() => undefined);
      }
      client.accessToken = null;
      localStorage.removeItem(STORAGE);
      setUser(null);
      setOrganizations([]);
    },
    replaceOrganizations: setOrganizations,
  };

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("Session is missing.");
  return value;
}

export function messageOf(error: unknown): string {
  return error instanceof StudioApiError ? error.message : "Something went wrong.";
}
