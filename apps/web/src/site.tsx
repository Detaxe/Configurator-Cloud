import type { PlanSummary } from "@configurator/sdk";
import { formatMoney } from "@configurator/pricing-engine";
import { useEffect, useState } from "react";
import { Link, NavLink, Outlet } from "react-router";
import { bytes } from "./format";
import { useSession } from "./session";

const origin = import.meta.env.VITE_CONFIGURATOR_ORIGIN ?? "http://127.0.0.1:5174";

const featureLabels: Record<string, string> = {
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

export function SiteFrame() {
  const session = useSession();
  return (
    <div>
      <header className="border-b border-[var(--line)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-4">
          <Link to="/" className="text-sm font-medium no-underline">
            Configurator Cloud
          </Link>
          <nav className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <NavLink to="/features">Features</NavLink>
            <NavLink to="/how-it-works">How it works</NavLink>
            <NavLink to="/use-cases">Use cases</NavLink>
            <NavLink to="/pricing">Pricing</NavLink>
            <NavLink to="/docs">Documentation</NavLink>
          </nav>
          <nav className="ml-auto flex gap-4 text-sm">
            {session.user ? (
              <Link to="/app">Dashboard</Link>
            ) : (
              <>
                <Link to="/login">Sign in</Link>
                <Link to="/register">Sign up</Link>
              </>
            )}
          </nav>
        </div>
      </header>
      <main className="mx-auto flex max-w-6xl flex-col gap-12 px-4 py-10">
        <Outlet />
      </main>
    </div>
  );
}

export function HomePage() {
  return (
    <>
      <section className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div>
          <p className="m-0 text-sm text-[var(--accent)]">For manufacturers who sell configured products</p>
          <h1 className="m-0 mt-3 max-w-xl text-4xl font-medium tracking-tight">Publish a 3D configurator for the sofa — or the product — you manufacture.</h1>
          <p className="mt-4 max-w-xl text-lg">
            A shopper chooses modules, upholstery, and legs. The price changes with the choice. You publish one link and embed it on the site you already have. On Starter and above, the request is stored with that configuration and the server price.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/register" className="studio-button no-underline" data-variant="primary">
              Create an account
            </Link>
            <a className="studio-button no-underline" href={`${origin}/modular-sofa`}>
              Open the sample sofa
            </a>
          </div>
        </div>
        <figure className="m-0">
          <iframe title="Modular sofa configurator" src={`${origin}/embed/modular-sofa`} className="h-[520px] w-full border border-[var(--line)] bg-[#141311] md:h-[680px]" />
          <figcaption className="mt-2 max-w-xl text-sm text-[var(--muted)]">
            The reference product is a modular sofa. The default configuration in the sample catalog is €2,330.00. Velvet and other options change a price the server checks again. These are sample prices, not a manufacturer’s list.
          </figcaption>
        </figure>
      </section>
      <section className="max-w-3xl">
        <h2 className="m-0 text-2xl font-medium">What the published configurator does</h2>
        <ol className="mt-4 list-decimal space-y-4 pl-5">
          <li>It shows the product in 3D from the document you saved: procedural parts now, a GLB when your plan includes your own model.</li>
          <li>It recalculates the price from the same pricing engine the editor uses. The browser total is not what gets stored.</li>
          <li>On plans that include requests, the shopper sends a name, phone, email, a comment, the chosen configuration, and that server total.</li>
          <li>The public URL and the iframe stay put when you publish the next version of the draft.</li>
        </ol>
      </section>
    </>
  );
}

export function FeaturesPage() {
  return (
    <article className="max-w-3xl">
      <h1 className="m-0 text-4xl font-medium tracking-tight">The document is the product.</h1>
      <p className="mt-4 text-lg">
        Components, option groups, materials, compatibility, and price are one document. The visual editor and the JSON editor change that same document. Invalid JSON is not applied.
      </p>
      <dl className="mt-8 border-t border-[var(--line)]">
        <Spec term="3D" detail="Procedural modules join by attachment attributes. A GLB can replace a module when the plan allows an uploaded model. The public runtime is a separate app from the editor." />
        <Spec term="Rules" detail="A basic rule includes or excludes a component when an option or component is selected. Extended rules — nested conditions, attribute checks, percent and formula prices — are on Studio and Business." />
        <Spec term="Price" detail="Money is an integer number of minor units. The sample sofa starts at €1,890.00 plus two armrests, €2,330.00. The server prices the configuration again when a request is stored." />
        <Spec term="Publication" detail="Publishing copies the draft into an immutable version and points the existing public slug at it. Unpublishing does not delete the version." />
        <Spec term="Embed" detail="The iframe allows any parent. In embed mode the runtime posts the selected state and total to the parent window as configurator-cloud:configuration." />
      </dl>
    </article>
  );
}

export function HowPage() {
  return (
    <article className="max-w-3xl">
      <h1 className="m-0 text-4xl font-medium tracking-tight">From a draft to a request.</h1>
      <ol className="mt-8 list-decimal space-y-6 pl-5">
        <li>
          <strong className="font-medium">Create an organization.</strong> Registration opens a personal workspace on the Free plan.
        </li>
        <li>
          <strong className="font-medium">Add a project and a configurator.</strong> Start from the modular sofa or a blank document, then adjust components, materials, and price in the editor.
        </li>
        <li>
          <strong className="font-medium">Publish.</strong> You get a public URL and an iframe. The next publish keeps that URL.
        </li>
        <li>
          <strong className="font-medium">Put the iframe on your site.</strong> The shopper can save the configuration as JSON or reopen it from the link.
        </li>
        <li>
          <strong className="font-medium">Read the request.</strong> On Starter and above, the request lands in the dashboard with its status, configuration, and server price. Export the list as CSV.
        </li>
      </ol>
      <p className="mt-8">
        <Link to="/register">Create an account</Link>
        {" · "}
        <a href={`${origin}/modular-sofa`}>Try the sample sofa</a>
      </p>
    </article>
  );
}

export function UseCasesPage() {
  return (
    <article className="max-w-3xl">
      <h1 className="m-0 text-4xl font-medium tracking-tight">Seating first. The document is not a sofa.</h1>
      <section className="mt-8">
        <h2 className="m-0 text-xl font-medium">Modular seating</h2>
        <p className="mt-3">
          The reference configurator is a central seat, an extra section, left and right armrests, a corner, an ottoman, backrest heights, leg types, and upholstery. A corner replaces the left arm. The shopper adds a module, changes fabric, and sees the sample price move. That is the product a furniture workshop can publish before it has its own GLB.
        </p>
      </section>
      <section className="mt-8">
        <h2 className="m-0 text-xl font-medium">Another manufactured product</h2>
        <p className="mt-3">
          A blank document has the same publication, embed, and request path. When the plan includes uploads, a GLB and material images can stand in for the procedural sofa. There is no second schema for a second category.
        </p>
      </section>
      <p className="studio-note mt-8">There is no customer list and no measured conversion on this page. The sample sofa is the proof.</p>
    </article>
  );
}

export function PricingPage() {
  const [plans, setPlans] = useState<PlanSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const session = useSession();

  useEffect(() => {
    let cancelled = false;
    session.client
      .plans()
      .then((result) => {
        if (!cancelled) setPlans(result.plans);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Plan prices could not be loaded.");
      });
    return () => {
      cancelled = true;
    };
  }, [session.client]);

  return (
    <article>
      <h1 className="m-0 text-4xl font-medium tracking-tight">Monthly plans, stored as configuration.</h1>
      <p className="mt-4 max-w-2xl text-lg">The prices below are read from the plan catalog. An administrator can change them. Choosing a plan in the product records a request. It does not take a payment, because no payment provider is connected.</p>
      {error ? <p className="studio-error mt-6">{error}</p> : null}
      {!plans && !error ? <p className="studio-note mt-6">Loading plans…</p> : null}
      {plans ? (
        <div className="mt-8 max-w-3xl border-b border-[var(--line)]">
          {plans.map((plan) => (
            <section key={plan.code} className="border-t border-[var(--line)] py-5">
              <h2 className="m-0 text-xl font-medium">{plan.name}</h2>
              <p className="money mt-2 text-lg">{formatMoney(plan.monthlyPriceCents, plan.currency, "en-GB")} / month</p>
              <p className="mt-3 text-sm">
                {plan.limits.projects} projects · {plan.limits.publishedConfigurators} published · {bytes(plan.limits.storageBytes)} storage · {plan.limits.members} {plan.limits.members === 1 ? "person" : "people"}
              </p>
              <ul className="mt-3 list-disc pl-5 text-sm">
                <li>Basic editor and procedural 3D</li>
                {Object.entries(plan.features)
                  .filter(([, enabled]) => enabled)
                  .map(([key]) => (
                    <li key={key}>{featureLabels[key] ?? key}</li>
                  ))}
                {!plan.features.removeBranding ? <li>Configurator Cloud mark on the published configurator</li> : null}
              </ul>
            </section>
          ))}
        </div>
      ) : null}
      <p className="studio-note mt-8 max-w-2xl">Custom domains, an external API, white-label hosting, and a marketplace are not available in this version, even where a plan reserves the name.</p>
      <p className="mt-4">
        <Link to="/register" className="studio-button no-underline" data-variant="primary">
          Create an account
        </Link>
      </p>
    </article>
  );
}

export function DocsPage() {
  return (
    <article className="max-w-3xl">
      <h1 className="m-0 text-4xl font-medium tracking-tight">Publish, embed, request.</h1>
      <section className="mt-8">
        <h2 className="m-0 text-xl font-medium">Public URL</h2>
        <p className="mt-3">A published configurator is served by the public app at <span className="money">/{`{slug}`}</span>. The embed is <span className="money">/embed/{`{slug}`}</span>. Publishing again does not change the slug.</p>
      </section>
      <section className="mt-8">
        <h2 className="m-0 text-xl font-medium">Iframe</h2>
        <pre className="mt-3 overflow-auto border border-[var(--line)] p-3 text-sm">{`<iframe src="${origin}/embed/modular-sofa" title="Modular sofa" style="width:100%;height:720px;border:0"></iframe>`}</pre>
        <p className="mt-3 text-sm">The public app sends <span className="money">Content-Security-Policy: frame-ancestors *</span> and does not set <span className="money">X-Frame-Options</span>.</p>
      </section>
      <section className="mt-8">
        <h2 className="m-0 text-xl font-medium">Selected configuration</h2>
        <p className="mt-3">The shopper can download the state as JSON and load it back. The page URL also carries <span className="money">?configuration=</span> with that JSON. In an iframe, the runtime posts <span className="money">configurator-cloud:configuration</span> to the parent with the slug, state, and total.</p>
      </section>
      <section className="mt-8">
        <h2 className="m-0 text-xl font-medium">Requests</h2>
        <p className="mt-3">The form asks for a name, phone, email, and comment. The stored row also has the organization, configurator, selected state, server price, time, and a status you can change. Preview links do not accept requests. Free publications do not either.</p>
      </section>
      <section className="mt-8">
        <h2 className="m-0 text-xl font-medium">Plans and invites</h2>
        <p className="mt-3">Limits are checked on the API. An invite is a link you copy. Email is not sent. Billing requests stay pending until a platform administrator assigns the plan.</p>
      </section>
    </article>
  );
}

function Spec({ term, detail }: { term: string; detail: string }) {
  return (
    <div className="grid gap-2 border-b border-[var(--line)] py-4 md:grid-cols-[8rem_minmax(0,1fr)]">
      <dt className="font-medium">{term}</dt>
      <dd className="m-0">{detail}</dd>
    </div>
  );
}
