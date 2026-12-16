# Known issues

## High

None that block a single-organization trial on one API process. The items below are the reasons this is not yet a hosted commercial service.

## Medium

### The product is not deployed

`DEPLOYMENT.md` describes Vercel for the two frontends and a container for the API. No environment has been created, so there is no production URL.

Resolution: follow that document when the host accounts exist.

### Payments are not connected

Checkout returns `unavailable`. A plan changes only when a platform administrator assigns it. There is no `PAID` transaction path.

Resolution: implement a real provider behind `BillingProvider` and keep the pending state until the provider confirms the charge. Do not add a fake success.

### The client IP is the socket address

Register (10/minute), login (10/minute), and public leads (20/minute) are counted in `RateLimitBucket`, so every API process on the same database shares them. `TRUST_PROXY=false` means the key is the socket address. Behind a proxy that is the proxy, and every visitor shares one bucket.

Resolution: set `TRUST_PROXY=true` only when the proxy replaces `X-Forwarded-For` with the client address.

### Local asset disk

`ASSET_STORAGE=local` writes into `ASSET_LOCAL_DIR`. An ephemeral container loses the files, and a second instance cannot read them.

Resolution: `ASSET_STORAGE=s3` before running more than one API instance.

### No email

Invitations are URLs. Password reset does not exist. A person who forgets a password needs an operator.

Resolution: an SMTP adapter later. Until then the product must keep saying that mail is not sent.

## Low

### Sitemap

Titles and descriptions are set per marketing route. `robots.txt` disallows `/app` and `/invite`. A sitemap needs the production hostname and is not generated with a placeholder domain.

### Analytics dedupe

A view is one row per publication, UTC day, IP, and user agent. Repeat visits that day do not increase the count. Conversion uses those counts, so it is not a count of unique people across days.

### Platform admin is a database flag

Nothing in the product UI promotes a user. An operator sets `User.platformRole` to `PLATFORM_ADMIN`. The tests do this directly.

### Playwright is outside CI

`.github/workflows/test.yml` runs typecheck and `pnpm test`. The browser tests need Chrome and a seeded database and are run locally with `pnpm test:e2e`.

### Request log is stdout

Each finished request writes one JSON line. There is no log drain, retention, or redaction beyond omitting the query string, body, and authorization header.
