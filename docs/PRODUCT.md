# Product

Configurator Cloud lets a manufacturer define a configurable product once and publish it as a standalone 3D configurator. The published configurator has its own URL and an iframe. It does not live inside the manufacturer's website codebase. Each account belongs to one or more organizations. A new organization starts on the Free plan, with a personal workspace.

The first reference product is a modular sofa: a central seat, an extra section, left and right armrests, a corner, an ottoman, backrest heights, leg types, and upholstery. Modules declare attachment attributes, so a standard combination meets without a gap or an overlap. The shopper can add or remove a module, reset, and save or load the configuration as JSON. The schema, engines, and editor accept any product that fits the same document. Procedural shapes exist so a configurator can be demonstrated before a GLB is uploaded.

## Who uses it

An organization has members with the roles owner, admin, editor, and viewer. An editor builds the draft. An admin publishes it. A viewer can read the draft and the requests. A shopper uses the public configurator. A request is accepted only when the organization's plan includes requests, and the stored total is the server-calculated price. Team invites are a copyable link on the Business plan. Email is not sent.

A platform administrator is a separate role on the user, not an organization role. That person can list users, organizations, projects, requests, and audit events, assign a plan, and change a stored plan price or its limits. Assignment does not record a successful payment.

## What the first version does

- Register, sign in, and create an organization.
- Create projects and configurators, including a blank document or the sofa template.
- Upload GLB, PNG, JPEG, and WebP files into an asset library and preview them.
- Edit components, option groups, materials, simple compatibility rules, and fixed price rules in the visual editor.
- Edit the whole document as JSON in advanced mode. Invalid JSON is not applied.
- Undo, redo, and save the draft.
- Price the default configuration with the shared pricing engine, then save through the API, which prices it again.
- Publish an immutable version to a public slug, unpublish it, and copy an embed snippet.
- Open a secret preview of the current draft.
- Run the public configurator and the embed. Changing an option updates the scene and the server quote.
- Send a request from a published configurator when the plan includes requests. The stored total is the server total. Change its status and export CSV.
- See usage that was actually recorded: views, requests, projects, publications, and storage. Free does not include the analytics page. Studio and Business add conversion and popular configurations from stored requests.
- Compare plans. Request a different plan. The request stays pending.

Payments, custom domains, an external API, white-label hosting, AI credits, an agency workspace, and an asset marketplace are named in the plan catalog where a later version may use them. They have no product surface. A reserved flag does not turn one on.

## Sample catalog

The seeded sofa is priced in euros. The default sofa is the base plus two armrests: €2,330.00. Velvet adds 12% of the base. Metal legs add €80.00. These numbers are a sample catalog, not a manufacturer's price list.
