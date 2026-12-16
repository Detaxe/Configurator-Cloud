# Project status

Updated for the SaaS foundation on `cursor/saas-foundation-30e9`. This file is the place to resume. Read it before scanning the repository again.

## Current stage

The commercial path works locally: register, organization, project, editor, save, publish, embed, request, plan limits, usage, dashboard, marketing site, and platform admin. Production hosting is documented and not deployed. No payment provider is connected.

## Done

- Accounts, organizations, personal workspaces, roles, and tenant isolation (missing membership is 404).
- Configurator document, visual editor, advanced JSON, undo and redo, GLB and image upload, procedural sofa.
- Publication with a locked public slug, separate runtime, iframe, and saved configuration JSON.
- Requests with status, configuration, server price, filter, and CSV. Preview and Free do not accept requests.
- Plan catalog, server entitlements, usage events, analytics from those events, and admin plan assignment.
- Billing request records a pending transaction and does not change the plan.
- Marketing pages, dashboard sections, and invite links on Business. Email is not sent.
- Refresh-token reuse revokes the user's other refresh tokens.
- Register, login, and public-request rate limits are rows in Postgres, shared by every API process.
- API request log, health check that runs `SELECT 1`, Docker build of the API including the billing package, and a GitHub Actions test workflow.

## Not done

- A live Vercel (or any other) deployment. The frontends have `vercel.json`. The API is a container. See `DEPLOYMENT.md`.
- Card payments, email delivery, custom domains, an external API, white label, marketplace, AI credits, agency workspaces, and asset packs.
- `TRUST_PROXY` stays false until a proxy replaces the forwarded client address. Behind a proxy, rate limits would otherwise share one bucket.
- A sitemap. It needs the production hostname, which is not chosen.
- Object storage in the default local setup. Multi-instance API hosts must set `ASSET_STORAGE=s3`.

## Current problems

None of these block a single-server trial. They block a claim that the product is hosted or that a card was charged. Details and severity are in `KNOWN_ISSUES.md`.

## Next task

Deploy one trial environment and record the real URLs: Postgres, an S3-compatible bucket, the API container, the dashboard on Vercel, and the public runtime on Vercel with `frame-ancestors *`. Do not mark checkout as paid. Point `WEB_ORIGIN`, `CONFIGURATOR_ORIGIN`, and `PUBLIC_APP_URL` at those URLs, run `prisma migrate deploy`, and seed only if the environment is not production.
