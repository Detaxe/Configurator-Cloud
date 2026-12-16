import { Material, Mesh, Object3D } from "three";

export function disposeOwnedMaterials(root: Object3D): void {
  root.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      if (material instanceof Material) material.dispose();
    }
  });
}
