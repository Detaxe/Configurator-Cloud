import type { LeadRecord, LeadStatus } from "@configurator/sdk";
import { formatMoney } from "@configurator/pricing-engine";
import { SelectInput } from "@configurator/ui";
import { Fragment, useEffect, useState } from "react";
import { messageOf, allows, useSession } from "../session";

const statuses: LeadStatus[] = ["NEW", "IN_REVIEW", "QUOTED", "WON", "LOST", "ARCHIVED"];

export function LeadsPage() {
  const session = useSession();
  const organization = session.organizations.find((item) => item.id === session.orgId);
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [status, setStatus] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function load(orgId: string, nextStatus = status) {
    const query = nextStatus ? `?status=${nextStatus}` : "";
    return session.client.leads(orgId, query).then((result) => setLeads(result.leads));
  }

  useEffect(() => {
    if (!organization) return;
    let cancelled = false;
    load(organization.id).catch((reason: unknown) => {
      if (!cancelled) setError(messageOf(reason));
    });
    return () => {
      cancelled = true;
    };
  }, [organization, session.client, status]);

  if (!organization) return <p className="studio-note">Choose an organization.</p>;
  const canEdit = allows(organization.role, "EDITOR");

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="m-0 text-2xl font-medium">Requests</h1>
          <p className="studio-note mt-2">Each request stores the configuration and the price calculated on the server.</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-[var(--muted)]">Status</span>
            <SelectInput
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
              }}
            >
              <option value="">All</option>
              {statuses.map((item) => (
                <option key={item} value={item}>
                  {item.toLowerCase().replaceAll("_", " ")}
                </option>
              ))}
            </SelectInput>
          </label>
          <button
            type="button"
            className="studio-button"
            onClick={() => {
              const query = status ? `?status=${status}` : "";
              session.client
                .exportLeads(organization.id, query)
                .then((blob) => {
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement("a");
                  link.href = url;
                  link.download = "requests.csv";
                  link.click();
                  URL.revokeObjectURL(url);
                })
                .catch((reason: unknown) => setError(messageOf(reason)));
            }}
          >
            Export CSV
          </button>
        </div>
      </div>
      {error ? <p className="studio-error mt-3">{error}</p> : null}
      {leads.length === 0 && !error ? <p className="studio-note mt-6">Requests appear here after a customer sends one from a published configurator.</p> : null}
      {leads.length > 0 ? (
        <div className="mt-4 overflow-x-auto">
          <table className="studio-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Product</th>
                <th>Total</th>
                <th>Status</th>
                <th>Received</th>
              </tr>
            </thead>
            <tbody>
              {leads.map((lead) => (
                <Fragment key={lead.id}>
                  <tr>
                    <td>
                      <button type="button" className="studio-button" onClick={() => setOpenId(openId === lead.id ? null : lead.id)}>
                        {lead.name}
                      </button>
                      <div className="text-sm text-[var(--muted)]">{lead.email}</div>
                      {lead.phone ? <div className="text-sm text-[var(--muted)]">{lead.phone}</div> : null}
                      {lead.message ? <div className="mt-1 text-sm">{lead.message}</div> : null}
                    </td>
                    <td>
                      {lead.configuratorName}
                      <div className="money text-sm text-[var(--muted)]">{lead.publicSlug}</div>
                    </td>
                    <td className="money">{formatMoney(lead.totalMinor, lead.currency, "en-GB")}</td>
                    <td>
                      {canEdit ? (
                        <SelectInput
                          value={lead.status}
                          onChange={(event) => {
                            const next = event.target.value as LeadStatus;
                            session.client
                              .updateLead(organization.id, lead.id, next)
                              .then(() => load(organization.id))
                              .catch((reason: unknown) => setError(messageOf(reason)));
                          }}
                        >
                          {statuses.map((item) => (
                            <option key={item} value={item}>
                              {item.toLowerCase().replaceAll("_", " ")}
                            </option>
                          ))}
                        </SelectInput>
                      ) : (
                        lead.status.toLowerCase().replaceAll("_", " ")
                      )}
                    </td>
                    <td>{new Date(lead.createdAt).toLocaleString("en-GB")}</td>
                  </tr>
                  {openId === lead.id ? (
                    <tr>
                      <td colSpan={5}>
                        <p className="m-0 text-sm">Configuration</p>
                        <pre className="mt-2 overflow-auto text-xs">{JSON.stringify({ state: lead.state, quote: lead.quote }, null, 2)}</pre>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
