import type { ConfiguratorDocument } from "./types";

export function collectAssetIds(document: ConfiguratorDocument): string[] {
  const ids = new Set<string>();
  for (const component of document.components) {
    if (component.mesh.type === "glb") ids.add(component.mesh.assetId);
  }
  for (const material of document.materials) {
    if (material.mapAssetId) ids.add(material.mapAssetId);
  }
  return [...ids];
}
