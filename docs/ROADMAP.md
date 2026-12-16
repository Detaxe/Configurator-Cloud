# Roadmap

Checkboxes match the code in this repository. A reserved name in the plan catalog is not a checked item.

## Phase 1 — Core infrastructure

- [x] Nest API, Prisma, PostgreSQL, and migrations
- [x] Registration and sign-in
- [x] Organizations and personal workspaces
- [x] Roles: viewer, editor, admin, owner
- [x] Platform administrator, separate from an organization role
- [x] Tenant isolation on the API
- [ ] Team invites by email (the copyable link exists; no mail is sent)

Depends on nothing outside the repo. Email depends on an SMTP account that is not connected.

## Phase 2 — Dashboard

- [x] Overview
- [x] Projects and a path into the editor
- [x] Configurators list
- [x] Asset library
- [x] Organization settings, members, and workspaces
- [x] Empty and error states on these screens

## Phase 3 — Configurator engine

- [x] Visual editor and JSON editor
- [x] Procedural modules and GLB
- [x] Materials and textures
- [x] Options, compatibility rules, and price rules
- [x] Shared pricing engine and server recompute
- [x] Save, undo, and redo
- [ ] Manufacturer-supplied GLBs replacing the procedural sofa (the upload path exists; the sample product is still procedural)

## Phase 4 — Publishing

- [x] Publish an immutable version
- [x] Stable public URL
- [x] Separate runtime
- [x] iframe embed
- [x] Responsive shopper layout
- [x] Republish without changing the slug

## Phase 5 — Requests

- [x] Form: name, phone, email, comment, configuration, server total
- [x] List, status, configuration view, CSV
- [x] In-memory rate limit of 20 requests a minute per IP
- [ ] A shared rate-limit store for more than one API process

## Phase 6 — Monetization

- [x] Four plans and editable prices
- [x] Server-side entitlements and usage
- [x] Billing page and public pricing page
- [x] Billing provider interface that refuses checkout
- [ ] A real payment provider

Priority: do this only after a provider account exists. Do not simulate a successful charge.

## Phase 7 — Analytics

- [x] Views, requests, conversion, popular configurations
- [x] 7-day and 30-day windows
- [x] Organization scope and plan gates
- [ ] Charts beyond the daily counts already stored

## Phase 8 — Marketing site

- [x] Home, features, how it works, use cases, pricing, documentation
- [x] Sign in and sign up
- [x] Live sofa embed
- [x] Per-route titles and descriptions
- [ ] Sitemap once a production hostname exists

## Phase 9 — Administration

- [x] Users, organizations, projects, requests, events
- [x] Assign a plan and edit stored limits and prices
- [x] Role gate for platform administrators

## Phase 10 — Production readiness

- [x] Health check
- [x] Request log without bodies or tokens
- [x] Refresh-token reuse revocation
- [x] Migration path and environment template
- [x] Docker build for the API
- [x] Vercel rewrites for the two frontends
- [x] CI workflow for typecheck and `pnpm test`
- [ ] A deployed trial environment
- [ ] Persistent rate limits
- [ ] Database backups operated by the host (the procedure is in `DEPLOYMENT.md`)

Priority for the next session: the deployed trial. It depends on accounts for Vercel, Postgres, and object storage. The repository cannot create those accounts.
