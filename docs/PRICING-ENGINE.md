# Pricing engine

`packages/pricing-engine` is deterministic. The same document and state always produce the same quote. It does not import a UI library.

## Money

Amounts are integers in minor units. Two-decimal currencies are supported: EUR, USD, GBP, RUB, CHF, SEK, NOK, DKK, PLN, CZK. A percent is basis points, so 12% is `1200`.

`applyBps` multiplies with integers and rounds half up, away from zero. `applyBps(1, 5000)` is 1. `applyBps(1, 4999)` is 0. `majorToMinor` and `percentToBps` reject more than two decimal places.

## Quote order

1. Product base price.
2. Included components with a non-zero price, in `sortOrder`.
3. Selected options with a fixed price, groups then options in `sortOrder`.
4. Selected options priced as a percent of the base.
5. Price rules in document order.

A percent rule can use the base, the included component sum, the fixed option sum, or the running subtotal before that rule. A conditional rule runs only when `matchCondition` from the configuration engine is true.

Zero lines are omitted. The total is the sum of the lines. A total outside the safe integer range fails the quote.

## Formulas

A formula is a JSON tree: `money`, `scalar` (a decimal string), `ref` (`product.base` or `component.<key>`), `add`, `sub`, `min`, `max`, `mul`, and `div`. Multiplication and division take one money expression and one scalar. A component reference is 0 when that component is not included. Depth is limited to 8 and the tree to 40 nodes. There is no JavaScript.

## Server check

`quoteConfiguration` is called in the browser for immediate feedback and again in the API when a draft is saved, when a public quote is requested, and when a lead is created. The lead stores `quote.totalMinor` from the server. The request body has no price field.
