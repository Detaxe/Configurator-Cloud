import type { AnalyticsReport } from "@configurator/sdk";
import { useEffect, useState } from "react";
import { messageOf, useSession } from "../session";

export function AnalyticsPage() {
  const session = useSession();
  const organization = session.organizations.find((item) => item.id === session.orgId);
  const [days, setDays] = useState(30);
  const [report, setReport] = useState<AnalyticsReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!organization) return;
    let cancelled = false;
    setReport(null);
    session.client
      .analytics(organization.id, days)
      .then((result) => {
        if (!cancelled) setReport(result);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(messageOf(reason));
      });
    return () => {
      cancelled = true;
    };
  }, [days, organization, session.client]);

  if (!organization) return <p className="studio-note">Choose an organization.</p>;

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="m-0 text-2xl font-medium">Analytics</h1>
          <p className="studio-note mt-2">Counts come from published configurator views and stored requests.</p>
        </div>
        <div className="flex gap-2">
          {[7, 30].map((value) => (
            <button key={value} type="button" className="studio-button" data-variant={days === value ? "primary" : undefined} onClick={() => setDays(value)}>
              {value} days
            </button>
          ))}
        </div>
      </header>
      {error ? <p className="studio-error">{error}</p> : null}
      {!report && !error ? <p className="studio-note">Loading analytics…</p> : null}
      {report ? (
        <>
          <p className="m-0">
            <span className="money">{report.totals.views}</span> views · <span className="money">{report.totals.leads}</span> requests
          </p>
          <Series title="Views" points={report.views} empty="No views in this period." />
          <Series title="Requests" points={report.leads} empty="No requests in this period." />
          {report.advanced ? (
            <section className="flex flex-col gap-4">
              <h2 className="m-0 text-lg font-medium">Conversion</h2>
              <p className="m-0">
                {report.advanced.conversion === null
                  ? "Conversion needs at least one view in this period."
                  : `${Math.round(report.advanced.conversion * 1000) / 10}% of views became a request.`}
              </p>
              <h2 className="m-0 text-lg font-medium">Popular configurations</h2>
              {report.advanced.popular.length === 0 ? (
                <p className="studio-note">No requests in this period.</p>
              ) : (
                <ul className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
                  {report.advanced.popular.map((item) => (
                    <li key={`${item.configuratorName}:${item.label}`} className="flex items-baseline justify-between gap-4 py-3">
                      <span>
                        {item.configuratorName}
                        <span className="mt-1 block text-sm text-[var(--muted)]">{item.label}</span>
                      </span>
                      <span className="money">{item.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : (
            <p className="studio-note">Conversion and popular configurations are included in Studio and Business.</p>
          )}
        </>
      ) : null}
    </div>
  );
}

function Series({ title, points, empty }: { title: string; points: Array<{ day: string; count: number }>; empty: string }) {
  const max = Math.max(...points.map((point) => point.count), 0);
  return (
    <section>
      <h2 className="m-0 text-lg font-medium">{title}</h2>
      {max === 0 ? (
        <p className="studio-note mt-2">{empty}</p>
      ) : (
        <ol className="mt-3 list-none p-0">
          {points.filter((point) => point.count > 0).map((point) => (
            <li key={point.day} className="grid grid-cols-[4.5rem_minmax(0,1fr)_2rem] items-center gap-2 py-1">
              <span className="money text-sm text-[var(--muted)]">{point.day.slice(5)}</span>
              <span className="block h-2 bg-[var(--line)]">
                <span className="block h-2 bg-[var(--accent)]" style={{ width: `${(point.count / max) * 100}%` }} />
              </span>
              <span className="money text-sm">{point.count}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
