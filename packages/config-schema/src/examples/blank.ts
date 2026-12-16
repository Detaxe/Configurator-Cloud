import { SCHEMA_VERSION } from "../constants";
import type { ConfiguratorDocument } from "../types";

export function blankDocument(name: string): ConfiguratorDocument {
  return {
    schemaVersion: SCHEMA_VERSION,
    name,
    currency: "EUR",
    product: {
      id: "prod-blank",
      name,
      basePriceMinor: 0,
    },
    components: [
      {
        id: "cmp-body",
        key: "body",
        name: "Body",
        required: true,
        defaultIncluded: true,
        priceMinor: 0,
        mesh: { type: "procedural", shape: "box" },
        transform: { position: [0, 0.35, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        defaultMaterialId: "mat-default",
        materialFromGroups: [],
        attributes: {},
        sortOrder: 0,
      },
    ],
    optionGroups: [],
    materials: [
      {
        id: "mat-default",
        name: "Default",
        color: "#c4b8a5",
        roughness: 0.7,
        metalness: 0.02,
      },
    ],
    rules: [],
    priceRules: [],
    viewer: {
      background: "#141311",
      camera: { position: [2.2, 1.3, 2.4], target: [0, 0.35, 0], fov: 35 },
    },
  };
}
