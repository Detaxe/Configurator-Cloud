# Design

The interface is a tool for specifying a product, closer to a workshop sheet than to a marketing template.

## Themes

Paper is the marketing site and the dashboard: background `#f3efe6`, ink `#1c1915`, hairline `#d8d0c3`, oxide accent `#8d3f22`.

Workshop is the editor and the public configurator: background `#141311`, raised panels `#1d1b18`, text `#f3efe6`, accent `#d07a4a`. The 3D stage uses the document background, which is `#141311` for the sofa.

Both themes set the same CSS variables. Components in `packages/ui` use those variables, a 2px radius, and no drop shadow.

## Type

IBM Plex Sans for the interface. IBM Plex Mono for prices, slugs, and JSON, with tabular figures. Prices are formatted with `en-GB` so euro amounts stay stable in tests.

## Editor

A top bar for navigation, save state, undo, redo, advanced mode, preview, and save. A narrow structure list, a large viewport, and an inspector. On a narrow screen those three regions become tabs. The viewport shows the default configuration. Preview opens the public runtime in another window.

Advanced mode is a JSON editor. Apply is refused until validation succeeds.

## Public configurator

Options are buttons with radio or checkbox semantics. The selected option uses the accent border. The price and its lines sit with the options. The request form is on the published configurator only. Preview explains that requests are not accepted there.

The marketing site embeds the live sample. It does not invent metrics, logos, or testimonials. Plan prices on that site are loaded from `GET /api/plans`. If that request fails, the page says so instead of printing a private copy of the price.

The dashboard is the same paper theme: overview, projects, configurators, assets, requests, analytics, billing, and settings. Analytics charts are counts of stored events. An empty period stays empty.

## Out of character

No gradient meshes, no stacked feature cards, no decorative borders, and no motion that does not communicate a state change. Plan comparison is a vertical list, not a row of cards.
