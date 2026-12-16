import type { VisualMaterial } from "@configurator/config-schema";
import type { Texture } from "three";

export function SurfaceMaterial({ material, map, selected }: { material: VisualMaterial; map: Texture | null; selected?: boolean }) {
  return (
    <meshStandardMaterial
      color={material.color}
      roughness={material.roughness}
      metalness={material.metalness}
      map={map}
      emissive={selected ? "#d07a4a" : "#000000"}
      emissiveIntensity={selected ? 0.45 : 0}
    />
  );
}
