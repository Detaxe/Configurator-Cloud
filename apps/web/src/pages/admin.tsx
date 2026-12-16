import { Button, Field, SelectInput, TextInput } from "@configurator/ui";
import { useEffect, useState } from "react";
import { Navigate } from "react-router";
import { bytes } from "../format";
import { messageOf, useSession } from "../session";

const codes = ["free", "starter", "studio", "business"] as const;

export function AdminPage() {
  const session = useSession();
  const [users, setUsers] = useState<Array<{ id: string; email: string; name: string; platformRole: string; organizationCount: number }>>([]);
  const [organizations, setOrganizations] = useState<
    Array<{ id: string; name: string; planCode: string | null; projects: number; members: number; leads: number; published: number; storageBytes: number; views: number }>
  >([]);
  const [projects, setProjects] = useState<Array<{ id: string; name: string; organizationName: string; configuratorCount: number }>>([]);
  const [leads, setLeads] = useState<Array<{ id: string; organizationName: string; configuratorName: string; status: string; email: string }>>([]);
  const [events, setEvents] = useState<Array<{ id: string; action: string; createdAt: string }>>([]);
  const [planCode, setPlanCode] = useState<(typeof codes)[number]>("starter");
  const [projectLimit, setProjectLimit] = useState("");
  const [price, setPrice] = useState("2900");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function load() {
    return Promise.all([
      session.client.adminUsers(),
      session.client.adminOrganizations(),
      session.client.adminProjects(),
      session.client.adminLeads(),
      session.client.adminEvents(),
    ]).then(([userResult, organizationResult, projectResult, leadResult, eventResult]) => {
      setUsers(userResult.users);
      setOrganizations(organizationResult.organizations);
      setProjects(projectResult.projects);
      setLeads(leadResult.leads);
      setEvents(eventResult.events);
    });
  }

  useEffect(() => {
    if (session.user?.platformRole !== "PLATFORM_ADMIN") return;
    let cancelled = false;
    load().catch((reason: unknown) => {
      if (!cancelled) setError(messageOf(reason));
    });
    return () => {
      cancelled = true;
    };
  }, [session.client, session.user?.platformRole]);

  if (session.user?.platformRole !== "PLATFORM_ADMIN") return <Navigate to="/app" replace />;

  return (
    <div className="flex flex-col gap-10">
      <header>
        <h1 className="m-0 text-2xl font-medium">Platform</h1>
        <p className="studio-note mt-2">Assigning a plan does not record a payment.</p>
      </header>
      {error ? <p className="studio-error">{error}</p> : null}
      {notice ? <p className="studio-note">{notice}</p> : null}
      <section>
        <h2 className="m-0 text-lg font-medium">Organizations</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="studio-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Plan</th>
                <th>Projects</th>
                <th>Published</th>
                <th>Requests</th>
                <th>Views</th>
                <th>Storage</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {organizations.map((organization) => (
                <tr key={organization.id}>
                  <td>
                    {organization.name}
                    <div className="text-sm text-[var(--muted)]">{organization.members} people</div>
                  </td>
                  <td className="money">{organization.planCode}</td>
                  <td className="money">{organization.projects}</td>
                  <td className="money">{organization.published}</td>
                  <td className="money">{organization.leads}</td>
                  <td className="money">{organization.views}</td>
                  <td className="money">{bytes(organization.storageBytes)}</td>
                  <td>
                    <Button
                      onClick={() => {
                        const limit = projectLimit.trim() === "" ? null : Number(projectLimit);
                        if (limit !== null && (!Number.isInteger(limit) || limit < 0)) {
                          setError("Enter a whole number of projects, or leave the override empty.");
                          return;
                        }
                        session.client
                          .assignPlan(organization.id, planCode, limit === null ? null : { projects: limit })
                          .then(() => {
                            setNotice(`${organization.name} is on ${planCode}.`);
                            return load();
                          })
                          .catch((reason: unknown) => setError(messageOf(reason)));
                      }}
                    >
                      Assign
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={(event) => event.preventDefault()}>
          <Field label="Plan to assign">
            <SelectInput value={planCode} onChange={(event) => setPlanCode(event.target.value as typeof planCode)}>
              {codes.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field label="Project limit override">
            <TextInput value={projectLimit} inputMode="numeric" onChange={(event) => setProjectLimit(event.target.value)} />
          </Field>
        </form>
        <p className="studio-note mt-2">An empty override clears a previous project override and uses the plan limits. A number changes only the project limit for that organization.</p>
      </section>
      <section className="flex flex-wrap items-end gap-3">
        <Field label="Starter price, minor units">
          <TextInput value={price} onChange={(event) => setPrice(event.target.value)} />
        </Field>
        <Button
          onClick={() => {
            const amount = Number(price);
            if (!Number.isInteger(amount) || amount < 0) {
              setError("Enter the price in minor units.");
              return;
            }
            session.client
              .updatePlanPrice("starter", amount)
              .then(() => setNotice(`Starter is now ${amount} minor units.`))
              .catch((reason: unknown) => setError(messageOf(reason)));
          }}
        >
          Save Starter price
        </Button>
      </section>
      <Simple title="People" rows={users.map((user) => `${user.name} · ${user.email} · ${user.platformRole.toLowerCase()} · ${user.organizationCount} organizations`)} />
      <Simple title="Projects" rows={projects.map((project) => `${project.organizationName} · ${project.name} · ${project.configuratorCount} configurators`)} />
      <Simple title="Requests" rows={leads.map((lead) => `${lead.organizationName} · ${lead.configuratorName} · ${lead.status} · ${lead.email}`)} />
      <Simple title="Events" rows={events.map((event) => `${new Date(event.createdAt).toLocaleString("en-GB")} · ${event.action}`)} />
    </div>
  );
}

function Simple({ title, rows }: { title: string; rows: string[] }) {
  return (
    <section>
      <h2 className="m-0 text-lg font-medium">{title}</h2>
      {rows.length === 0 ? <p className="studio-note mt-2">None.</p> : <ul className="mt-3 text-sm">{rows.map((row) => <li key={row}>{row}</li>)}</ul>}
    </section>
  );
}
