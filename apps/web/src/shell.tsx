import { Button } from "@configurator/ui";
import { NavLink, Outlet } from "react-router";
import { useSession } from "./session";

const links = [
  ["Overview", "/app"],
  ["Projects", "/app/projects"],
  ["Configurators", "/app/configurators"],
  ["Assets", "/app/assets"],
  ["Requests", "/app/leads"],
  ["Analytics", "/app/analytics"],
  ["Billing", "/app/billing"],
  ["Settings", "/app/settings"],
] as const;

export function AppShell() {
  const session = useSession();
  const organization = session.organizations.find((item) => item.id === session.orgId) ?? session.organizations[0];

  return (
    <div className="min-h-dvh">
      <header className="border-b border-[var(--line)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <NavLink to="/app" className="text-sm font-medium no-underline">
            Configurator Cloud
          </NavLink>
          <nav className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
            {links.map(([label, to]) => (
              <NavLink key={to} to={to} end={to === "/app"} className="no-underline">
                {label}
              </NavLink>
            ))}
            {session.user?.platformRole === "PLATFORM_ADMIN" ? (
              <NavLink to="/app/admin" className="no-underline">
                Platform
              </NavLink>
            ) : null}
          </nav>
          <div className="ml-auto flex flex-wrap items-center gap-3">
            {session.organizations.length > 0 ? (
              <label className="text-sm">
                <span className="sr-only">Organization</span>
                <select className="studio-select" value={organization?.id ?? ""} onChange={(event) => session.setOrgId(event.target.value)}>
                  {session.organizations.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <span className="text-sm text-[var(--muted)]">{session.user?.name}</span>
            <Button onClick={() => void session.signOut()}>Sign out</Button>
          </div>
        </div>
      </header>
      <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
