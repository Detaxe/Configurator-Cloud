import type { BillingAccount, PlanSummary } from "@configurator/sdk";
import { Button } from "@configurator/ui";
import { useEffect, useState } from "react";
import { bytes, euros } from "../format";
import { allows, messageOf, useSession } from "../session";

const labels: Record<string, string> = {
  customModels: "Upload GLB models",
  materials: "Upload material images",
  basicAnalytics: "Views and requests",
  leads: "Customer requests",
  advancedRules: "Extended rules and formulas",
  advancedAnalytics: "Conversion and popular configurations",
  team: "Invite teammates",
  multipleWorkspaces: "More than one workspace",
  removeBranding: "Hide the Configurator Cloud mark",
};

export function BillingPage() {
  const session = useSession();
  const organization = session.organizations.find((item) => item.id === session.orgId);
  const [account, setAccount] = useState<BillingAccount | null>(null);
  const [plans, setPlans] = useState<PlanSummary[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function load(orgId: string) {
    return Promise.all([session.client.billing(orgId), session.client.plans()]).then(([billing, catalog]) => {
      setAccount(billing);
      setPlans(catalog.plans);
    });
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
  }, [organization, session.client]);

  if (!organization) return <p className="studio-note">Choose an organization.</p>;
  const canAdmin = allows(organization.role, "ADMIN");

  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className="m-0 text-2xl font-medium">Billing</h1>
        <p className="studio-note mt-2">No payment provider is connected. Requesting a plan records the request and leaves the current plan in place.</p>
      </header>
      {error ? <p className="studio-error">{error}</p> : null}
      {notice ? <p className="studio-note">{notice}</p> : null}
      {account ? (
        <section>
          <h2 className="m-0 text-lg font-medium">{account.plan.name}</h2>
          <p className="money mt-2">
            {euros(account.plan.monthlyPriceCents, account.plan.currency)} / month · {account.plan.status.toLowerCase()}
          </p>
          <ul className="mt-4 divide-y divide-[var(--line)] border-y border-[var(--line)]">
            <li className="flex justify-between gap-4 py-3">
              <span>Projects</span>
              <span className="money">{account.usage.projects} / {account.limits.projects}</span>
            </li>
            <li className="flex justify-between gap-4 py-3">
              <span>Published</span>
              <span className="money">{account.usage.published} / {account.limits.publishedConfigurators}</span>
            </li>
            <li className="flex justify-between gap-4 py-3">
              <span>Storage</span>
              <span className="money">{bytes(account.usage.storageBytes)} / {bytes(account.limits.storageBytes)}</span>
            </li>
          </ul>
        </section>
      ) : null}
      <section className="flex flex-col gap-6">
        <h2 className="m-0 text-lg font-medium">Plans</h2>
        {plans.map((plan) => (
          <article key={plan.code} className="border-t border-[var(--line)] pt-4">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h3 className="m-0 text-base font-medium">{plan.name}</h3>
              <p className="money m-0">{euros(plan.monthlyPriceCents, plan.currency)} / month</p>
            </div>
            <p className="studio-note mt-2">
              {plan.limits.projects} projects · {plan.limits.publishedConfigurators} published · {bytes(plan.limits.storageBytes)} storage · {plan.limits.members} {plan.limits.members === 1 ? "person" : "people"} · {plan.limits.workspaces} {plan.limits.workspaces === 1 ? "workspace" : "workspaces"}
            </p>
            <ul className="mt-2 list-disc pl-5 text-sm">
              {Object.entries(plan.features)
                .filter(([, enabled]) => enabled)
                .map(([key]) => (
                  <li key={key}>{labels[key] ?? key}</li>
                ))}
            </ul>
            {canAdmin && account && account.plan.code !== plan.code ? (
              <div className="mt-3">
              <Button
                onClick={() => {
                  setNotice(null);
                  session.client
                    .requestPlan(organization.id, plan.code)
                    .then((result) => {
                      setNotice(result.transaction.description);
                      return load(organization.id);
                    })
                    .catch((reason: unknown) => setError(messageOf(reason)));
                }}
              >
                Request {plan.name}
              </Button>
              </div>
            ) : null}
          </article>
        ))}
        <p className="studio-note">Custom domains, an external API, white-label hosting, and card payments are not connected. A plan flag for them does not turn them on.</p>
      </section>
      {account && account.transactions.length > 0 ? (
        <section>
          <h2 className="m-0 text-lg font-medium">Requests</h2>
          <ul className="mt-3 divide-y divide-[var(--line)] border-y border-[var(--line)]">
            {account.transactions.map((transaction) => (
              <li key={transaction.id} className="py-3 text-sm">
                <span className="money">{transaction.status}</span> · {transaction.planCode} · {euros(transaction.amountCents, transaction.currency)}
                <span className="mt-1 block text-[var(--muted)]">{transaction.description}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
