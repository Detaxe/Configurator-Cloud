import type { Overview } from "@configurator/sdk";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { bytes, euros } from "../format";
import { messageOf, useSession } from "../session";

export function OverviewPage() {
  const session = useSession();
  const organization = session.organizations.find((item) => item.id === session.orgId);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!organization) return;
    let cancelled = false;
    session.client
      .overview(organization.id)
      .then((result) => {
        if (!cancelled) setOverview(result);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(messageOf(reason));
      });
    return () => {
      cancelled = true;
    };
  }, [organization, session.client]);

  if (!organization) return <p className="studio-note">Create an organization to open the dashboard.</p>;
  if (error) return <p className="studio-error">{error}</p>;
  if (!overview) return <p className="studio-note">Loading overview…</p>;

  const figures = [
    ["Projects", `${overview.counts.projects}`],
    ["Published", `${overview.counts.published}`],
    [`Views, ${overview.periodDays} days`, `${overview.counts.views}`],
    [`Requests, ${overview.periodDays} days`, `${overview.counts.leads}`],
  ];

  return (
    <div className="flex flex-col gap-10">
      <header>
        <h1 className="m-0 text-2xl font-medium">Overview</h1>
        <p className="studio-note mt-2">
          {overview.plan.name} · <span className="money">{euros(overview.plan.monthlyPriceCents, overview.plan.currency)}</span> / month
        </p>
      </header>
      <dl className="grid gap-6 sm:grid-cols-4">
        {figures.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-[var(--muted)]">{label}</dt>
            <dd className="money m-0 mt-1 text-2xl">{value}</dd>
          </div>
        ))}
      </dl>
      <section>
        <h2 className="m-0 text-lg font-medium">Included resources</h2>
        <ul className="mt-3 divide-y divide-[var(--line)] border-y border-[var(--line)]">
          <Usage label="Projects" used={overview.usage.projects?.used ?? 0} limit={overview.usage.projects?.limit ?? 0} />
          <Usage label="Published configurators" used={overview.usage.published?.used ?? 0} limit={overview.usage.published?.limit ?? 0} />
          <Usage label="Storage" used={overview.usage.storageBytes?.used ?? 0} limit={overview.usage.storageBytes?.limit ?? 0} format={bytes} />
          <Usage label="People" used={overview.usage.members?.used ?? 0} limit={overview.usage.members?.limit ?? 0} />
          <Usage label="Workspaces" used={overview.usage.workspaces?.used ?? 0} limit={overview.usage.workspaces?.limit ?? 0} />
        </ul>
      </section>
      <section>
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="m-0 text-lg font-medium">Projects</h2>
          <Link to="/app/projects">All projects</Link>
        </div>
        {overview.projects.length === 0 ? (
          <p className="studio-note mt-3">
            No projects yet. <Link to="/app/projects">Create one</Link> and open the editor.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--line)] border-y border-[var(--line)]">
            {overview.projects.map((project) => (
              <li key={project.id} className="flex items-baseline justify-between gap-4 py-3">
                <Link to={`/app/projects/${project.id}`}>{project.name}</Link>
                <span className="money text-sm text-[var(--muted)]">{project.configuratorCount}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h2 className="m-0 text-lg font-medium">Recent activity</h2>
        {overview.activity.length === 0 ? (
          <p className="studio-note mt-3">Activity appears here after you create a project, publish, or receive a request.</p>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--line)] border-y border-[var(--line)]">
            {overview.activity.map((event) => (
              <li key={event.id} className="flex items-baseline justify-between gap-4 py-3 text-sm">
                <span>{event.action}</span>
                <time className="money text-[var(--muted)]">{new Date(event.createdAt).toLocaleString("en-GB")}</time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Usage({ used, limit, label, format = String }: { used: number; limit: number; label: string; format?: (value: number) => string }) {
  return (
    <li className="flex items-baseline justify-between gap-4 py-3">
      <span>{label}</span>
      <span className="money text-sm">
        {format(used)} / {format(limit)}
      </span>
    </li>
  );
}
