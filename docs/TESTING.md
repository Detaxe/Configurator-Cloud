# Testing

## Commands

From the repository root, with Node 22 and pnpm 10:

```bash
pnpm typecheck
pnpm test
pnpm test:e2e
```

`pnpm typecheck` builds the packages first. Their published types point at `dist`, so a clean checkout cannot typecheck the apps until that build exists. `pnpm test` builds the packages again, runs their unit tests, then runs `apps/api/src/flow.test.ts`. That file migrates `configurator_test` and truncates tenant data. Create the database before the first run:

```text
postgresql://configurator:configurator@127.0.0.1:5432/configurator_test
```

The Vitest config in `apps/api` sets that URL itself. The unit tests do not need Postgres.

`pnpm test:e2e` is Playwright against the system Chrome at `/usr/local/bin/google-chrome`. It expects the API on port 3000, the dashboard on 5173, and the public runtime on 5174. `reuseExistingServer` is set, so a `pnpm dev` that is already up is reused. The sofa tests sign in as `demo@configurator.studio` / `studio-demo-pass` after `pnpm db:seed`.

GitHub Actions (`.github/workflows/test.yml`) runs typecheck and `pnpm test` against Postgres 16. It does not run Playwright, because the workflow has no seeded demo and no Chrome display of the 3D canvas.

## What the API flow covers

- Register, price the sofa at 233000 minor units, publish, save a draft, and store a lead at the server price.
- A second publish with a different slug returns 409. The same slug creates a new version.
- Free cannot create a second project, publish a second configurator, upload a model, add a member, or accept a lead.
- A billing request stays pending and the plan stays Free.
- Another organization receives 404 for the first organization's overview.
- A platform administrator can assign Business. The public configurator then accepts a lead, and analytics reports the recorded view and request.
- An edited plan price is what `GET /api/plans` returns. The test restores €29.00.
- Reusing a refresh token returns 401 `session_reused` and the rotated token stops working too.
- The eleventh call with the same rate-limit key in one minute throws, and the count is stored in `RateLimitBucket`.

## What Playwright covers

- Velvet changes the public sofa from €2,330.00 to €2,556.80 and stores a lead.
- Adding a section and restoring a saved JSON configuration.
- Opening the seeded sofa in the editor, including the narrow viewport.
- The marketing iframe loads the sample total.
- A new Free account cannot create a second project, and its publication has no request button.
- Studio analytics and the request list show the rows the tests stored.

## Sofa totals that must stay put

Unless the sample catalog is intentionally revised: 233000, 305680, 283750, and 240500 in the engine tests, and 255680, 287000, and 329000 in the browser test.

## What is not covered

There is no load test and no test that a second API process shares a rate limit. Card checkout is not tested because it is not implemented. Playwright does not run in CI.
