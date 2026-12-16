# Decisions

## The studio foundation stays

The editor, schema, configuration engine, pricing engine, and public runtime already worked. Configurator Cloud adds tenancy, plans, and the dashboard around them. Package names stay `@configurator/*`. The product name in the interface is Configurator Cloud.

Alternative: rewrite the editor inside a new SaaS app. Rejected because it would duplicate engines that tests already lock to the sofa prices.

## One document, two stores

`Configurator.draft` is the editable source. Relational product, option, and rule rows are a projection rebuilt on save. A publication points at an immutable version. The public slug is chosen once and then locked.

Alternative: edit the published version in place. Rejected because a shopper in the middle of a session would see a draft change, and the URL would have to move.

## Entitlements are resolved in one place

`packages/billing` holds the catalog and the pure resolver. `EntitlementService` is the only API path that turns a limit into 403 `plan_limit` or `plan_feature`. Subscription overrides win over the plan row, which wins over the code catalog. `ensurePlans` inserts missing plans and does not overwrite an administrator's price edit.

Alternative: check the catalog inside each controller. Rejected because an admin price or limit change would be ignored.

## No simulated payment

`BillingProvider.startCheckout` returns `unavailable` for the manual provider and for the Stripe adapter. A billing request inserts `PENDING` and leaves the plan unchanged. A platform administrator can assign a plan. That write does not create a `PAID` transaction.

Alternative: a "test mode" that marks the charge paid. Rejected because a trial customer would see a receipt for money that was not taken.

## Reserved capabilities are flags only

`customDomain`, `apiAccess`, `prioritySupport`, `marketplace`, `whiteLabel`, `aiCredits`, `agencyWorkspace`, and `assetPacks` can be true on a plan row. No route reads them as permission to perform that feature.

## Invites are links

Business can create an invitation URL. The API does not send mail. The invited address must match the account that accepts the link.

Alternative: pretend the email was delivered. Rejected.

## The demo organization is on Studio

The seed assigns Studio the same way an administrator would, so the public sofa can accept a request. A new registration starts on Free. The seed refuses to run when `NODE_ENV=production`.

## Frontends and the API deploy separately

The dashboard and the public runtime are static Vite apps and can sit on Vercel. The API is a long-running Nest process with Prisma. It is not rewritten into serverless functions. Postgres and, for more than one API instance, object storage are external. See `DEPLOYMENT.md`.

Alternative: move the API onto Vercel functions in this pass. Rejected because the process owns uploads, rate-limit memory, and a Prisma connection, and a rewrite was not required to keep the product working.

## Visual language

Paper for the marketing site and dashboard. Workshop for the editor and the public configurator. IBM Plex, 2px radius, no gradients or feature-card grids. Plan comparison is a vertical list. Recorded in `DESIGN.md`.
