# Configuration engine

`packages/configuration-engine` evaluates a `ConfiguratorDocument` and a `ConfigurationState`. It imports only `@configurator/config-schema`.

## Document

Schema version is `1.0.0`. `validateDocument` walks the value, rejects unknown keys, and checks references. The published JSON Schema is `buildConfiguratorJsonSchema()`, with `$id` `https://configurator.studio/schema/configurator/1.0.0.json`. The runtime does not compile that schema. Ajv is not used, because its compiler creates functions from the schema.

Keys match `^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$`. Ids are letters, numbers, hyphens, and underscores, up to 64 characters.

A document contains the product, components, option groups, materials, rules, price rules, and viewer settings. A component mesh is either procedural (`seat`, `arm-left`, `arm-right`, `corner`, `ottoman`, `backrest`, `legs`, `cushion`, `box`) or a GLB asset id. Transforms use radians.

## State

```ts
{
  components: { [componentKey]: { included: boolean } },
  selections: { [groupKey]: string[] }
}
```

`createDefaultState` includes components marked `defaultIncluded` and selects options marked `defaultSelected`. A single-select group keeps one selection.

## Rules

A rule is `{ when, effects }`. Conditions are `and`, `or`, `not`, `option_selected`, `option_not_selected`, `component_included`, `component_excluded`, `attribute_eq`, and `attribute_neq`. `not` around `attribute_eq` is the same test as `attribute_neq`. Effects are `include_component`, `exclude_component`, `require_option`, `forbid_option`, `disable_option`, and `enable_option`.

Evaluation repeats until the state stops changing, at most 8 iterations. A state signature that repeats inside a pass is a cycle and stops the loop. Either case records `rule_limit`. A required component cannot be excluded: it stays included and the conflict is reported. Later rules override earlier ones.

`controlledComponentKeys` lists components named by include or exclude effects. The shopper still offers Add and Remove. If a rule immediately undoes the toggle, the action returns a notice and the previous inclusion.

A component may set `attributes.toggle` to `false` when it should follow another module and not appear as its own control. The engine ignores that attribute.

## Attachment

After option bindings, `toVisualScene` places a component that declares these attributes:

| Attribute | Meaning |
| --- | --- |
| `attach-to` | Component to join. |
| `attach-fallback` | Used when `attach-to` is hidden and this component is visible. |
| `attach-side` | `left`, `right`, `front`, `back`, or `center`. |
| `span-x`, `span-z` | Unscaled size, in metres, centered on the component origin. |
| `attach-gap` | Extra metres between the faces. Defaults to 0. |
| `attach-offset-x`, `attach-offset-z` | Shift after the join, multiplied by the target scale. |
| `attach-match-scale` | `x`, `z`, `xz`, `all`, or `perpendicular`. `perpendicular` copies the target scale on the axis that is not the join. |

`left` and `right` set X and copy Z. `front` and `back` set Z and copy X. `center` copies X and Z and keeps Y. A cycle leaves the authored transform. The renderer does not invent positions.

`applyShopperAction` accepts `select_option` and `toggle_component`. If a rule undoes the action, the result includes a notice and the previous state.

## Scene

`toVisualScene` starts from each component transform, applies bindings from selected options, and resolves the material from `materialFromGroups` or `defaultMaterialId`. Hidden components stay in the scene with `visible: false`. The engine does not load files.
