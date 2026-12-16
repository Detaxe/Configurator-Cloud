# Development roadmap

## Done in this foundation

- Monorepo, strict TypeScript, PostgreSQL, Prisma migration, and the Nest API.
- Versioned configurator document, configuration engine, pricing engine, and tests for the sofa prices.
- Procedural 3D viewport with GLB loading, material changes, and resource cleanup.
- Accounts, organizations, roles, projects, drafts, asset upload, publication, preview, public runtime, embed, and leads.
- Visual editor and advanced JSON editor.
- Dashboard, asset library, and request list.
- Playwright smoke test for the published sofa and the editor.
- Organizations, personal workspaces, and Business-plan team invites by copyable link.
- Plan catalog, server-side entitlements, usage events, and an admin assignment path that does not pretend to take payment.
- Public configurator capabilities: requests only when the plan includes them, and a platform mark unless the plan removes it.
- Dashboard sections for overview, projects, configurators, assets, requests, analytics, billing, and settings. Analytics uses recorded events only.

## Next, in this order

1. Replace the procedural sofa with manufacturer GLBs without changing the document contract. The procedural modules now share one metric set and join through attachment attributes.
2. Background jobs for asset processing. The API currently sniffs and stores the original bytes.
3. `TRUST_PROXY` must stay false unless a proxy replaces `X-Forwarded-For` with the client address. Rate limits now live in `RateLimitBucket` and are shared by every API process on that database. Refresh-token reuse revokes the user's other sessions.
4. A production static host for `apps/configurator` that keeps `frame-ancestors` and does not send `X-Frame-Options: DENY`.

## Explicitly later

A payment provider, custom domains, an external integration API, white-label hosting, AI mesh generation, CAD import, an asset marketplace, agency workspaces, and paid asset packs are not part of this version. The plan catalog reserves several of those names so they can be attached later without a new tenant model. A customer SDK for extensions is only a package boundary today. It must not gain `eval` or arbitrary script execution.

## Verification expected for a change

- Engine or schema change: `pnpm test`, and the sofa totals stay 233000, 305680, 283750, and 240500 unless the sample catalog is intentionally revised.
- API change: the integration test in `apps/api/src/flow.test.ts`.
- Editor or public UI change: run the apps and `pnpm test:e2e`.
- Docs in this folder stay aligned with the code.
