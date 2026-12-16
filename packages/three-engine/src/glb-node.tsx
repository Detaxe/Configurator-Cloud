import type { VisualMaterial } from "@configurator/config-schema";
import { useGLTF } from "@react-three/drei";
import { Component, useEffect, useMemo, type ReactNode } from "react";
import { Mesh, MeshStandardMaterial, type Texture } from "three";
import { disposeOwnedMaterials } from "./dispose";

export function GltfNode({
  url,
  nodeName,
  material,
  map,
  selected,
}: {
  url: string;
  nodeName?: string;
  material: VisualMaterial;
  map: Texture | null;
  selected?: boolean;
}) {
  const gltf = useGLTF(url);
  const clone = useMemo(() => {
    const source = nodeName ? gltf.scene.getObjectByName(nodeName) : gltf.scene;
    if (!source) {
      throw new Error(nodeName ? `The model has no part named ${nodeName}.` : "The model did not contain a scene.");
    }
    const next = source.clone(true);
    next.traverse((object) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.material = new MeshStandardMaterial({
        color: material.color,
        roughness: material.roughness,
        metalness: material.metalness,
        map,
        emissive: selected ? "#d07a4a" : "#000000",
        emissiveIntensity: selected ? 0.45 : 0,
      });
    });
    return next;
  }, [gltf.scene, map, material.color, material.metalness, material.roughness, nodeName, selected]);

  useEffect(() => {
    return () => disposeOwnedMaterials(clone);
  }, [clone]);

  return <primitive object={clone} />;
}

type BoundaryProps = { label: string; onError: (message: string) => void; children: ReactNode };
type BoundaryState = { failed: boolean };

export class MeshErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  override state: BoundaryState = { failed: false };

  static getDerivedStateFromError(): BoundaryState {
    return { failed: true };
  }

  override componentDidCatch(error: Error): void {
    this.props.onError(`${this.props.label}: ${error.message}`);
  }

  override render(): ReactNode {
    if (this.state.failed) return null;
    return this.props.children;
  }
}
