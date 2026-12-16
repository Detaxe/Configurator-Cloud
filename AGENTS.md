# Agent guide

Configurator Cloud is a working product, not a clickable mock. A control that is visible must call the real API or a shared engine. The product name in the interface is Configurator Cloud. Package names stay `@configurator/*`.

## Dependency rules

- `packages/config-schema` has no dependency on the other workspace packages.
- `packages/configuration-engine` depends only on the schema.
- `packages/pricing-engine` depends on the schema and the configuration engine's condition matcher. It does not import React or Three.js.
- `packages/editor-core` depends only on the schema. Mutations return the document only after `validateDocument` succeeds.
- `packages/three-engine` turns a `VisualScene` into a canvas. It does not price, validate rules, or persist anything.
- `packages/sdk` is the HTTP client. It depends only on schema types.
- `apps/configurator` must not import `packages/editor-core`.
- `packages/billing` depends only on the schema. It holds the plan catalog, entitlement resolution, and the billing-provider interface. It does not charge a card.
- `apps/api` owns authentication, tenancy, storage, publication, entitlements, and the server-side price check. It calls the same engines as the browser. Plan limits and features are enforced only through `EntitlementService`. Do not check a plan in a controller by reading the catalog again.
- `BillingProvider.startCheckout` must keep returning `unavailable` until a real provider is connected. No code path may set a transaction to `PAID` or change a plan because a request was recorded. A platform administrator assigns a plan. That assignment is not a payment.

Do not duplicate pricing or rule evaluation in a component. Call the package.

## Document and database

`Configurator.draft` is the source of truth for the current edit. On save, one transaction updates that JSON and rebuilds the relational product, option, and rule rows. Those rows are a projection. Engines never read them.

`ConfiguratorVersion.document` is immutable. A publication points at one version. Republishing creates a new version and moves the pointer. The public runtime reads the published version, not the draft. The public slug is fixed after the first publication. A later publish creates a new version and keeps the slug. Unpublishing does not release the slug.

Preview uses the unguessable `previewKey` on the draft. Anyone with that URL can see the unpublished draft. Preview does not accept leads.

## Safety

- Do not use `eval`, `new Function`, or a schema compiler that emits functions from user documents. Validation is a hand-written walker. Formulas are a JSON AST.
- Money is an integer number of minor units. Percent is basis points. Rounding is half up, away from zero.
- The client may display a quote. The server recomputes it on save and when a lead is stored. A lead with rule violations is rejected.
- Asset bytes are sniffed. SVG is rejected. Storage keys are `{organizationId}/{assetId}.ext`, never a user path.
- A missing organization membership is a 404. An insufficient role is a 403. Rank is VIEWER < EDITOR < ADMIN < OWNER.
- Public asset bytes are served only when an active publication or a preview draft references them.

## Stack pins

Keep TypeScript 5.9, Zod 3, Prisma 7.10, and Three 0.182 unless an upgrade is verified. Three 0.187 currently ships without types. Nest runs as CommonJS. The Vite apps alias workspace packages to their TypeScript source because the package builds are CommonJS.

## UI

The dashboard and marketing site use the paper theme. The editor and the public configurator use the workshop theme. IBM Plex Sans and IBM Plex Mono are the typefaces. Do not add decorative gradients, card grids, or placeholder buttons.

The editor viewport shows the default shopper state of the draft. Preview opens the public app. Advanced mode applies JSON only when `validateDocument` succeeds.

## Verification

After an engine or API change, run `pnpm test`. After a UI change, exercise the flow in the browser: the public sofa at port 5174 and the editor at port 5173. `pnpm test:e2e` covers the velvet price change, a lead, and opening the editor. Update `docs/` when behavior changes.
