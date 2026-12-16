import type { VisualNode, VisualScene } from "@configurator/config-schema";
import { OrbitControls, useGLTF } from "@react-three/drei";
import { Canvas, useThree, type ThreeEvent } from "@react-three/fiber";
import { Suspense, useEffect, useRef, useState } from "react";
import { ACESFilmicToneMapping, PerspectiveCamera, TextureLoader, SRGBColorSpace, type Texture } from "three";
import { MeshErrorBoundary, GltfNode } from "./glb-node";
import { ProceduralPart } from "./procedural";

export type ConfiguratorViewportProps = {
  scene: VisualScene;
  resolveAssetUrl?: (assetId: string) => string | undefined;
  className?: string;
  label?: string;
  selectedKey?: string;
  onSelectNode?: (key: string) => void;
};

export function ConfiguratorViewport({ scene, resolveAssetUrl, className, label, selectedKey, onSelectNode }: ConfiguratorViewportProps) {
  const [errors, setErrors] = useState<string[]>([]);
  const urls = scene.nodes.flatMap((node) => {
    if (node.mesh.type !== "glb" || !resolveAssetUrl) return [];
    const url = resolveAssetUrl(node.mesh.assetId);
    return url ? [url] : [];
  });
  const urlsRef = useRef(urls);
  urlsRef.current = urls;
  const signature = urls.join("|");

  useEffect(() => {
    setErrors([]);
  }, [signature]);

  useEffect(() => {
    return () => {
      for (const url of urlsRef.current) useGLTF.clear(url);
    };
  }, []);

  return (
    <div role="img" aria-label={label ?? "Product preview"} className={className} style={{ position: "relative", width: "100%", height: "100%", background: scene.background }}>
      <Canvas
        shadows
        dpr={[1, 1.5]}
        camera={{ position: scene.camera.position, fov: scene.camera.fov }}
        gl={{ antialias: true, toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
      >
        <color attach="background" args={[scene.background]} />
        <hemisphereLight args={["#f4efe6", "#3a332c", 0.42]} />
        <ambientLight intensity={0.32} />
        <directionalLight position={[4.2, 6.4, 3.2]} intensity={2.35} castShadow shadow-mapSize={[1024, 1024]} />
        <directionalLight position={[-3.4, 2.4, -2.2]} intensity={0.5} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]} receiveShadow>
          <circleGeometry args={[4.4, 64]} />
          <meshStandardMaterial color="#1b1916" roughness={1} metalness={0} />
        </mesh>
        <Suspense fallback={null}>
          {scene.nodes.map((node) => (
            <SceneNode
              key={node.id}
              node={node}
              selected={node.key === selectedKey}
              onSelect={onSelectNode}
              resolveAssetUrl={resolveAssetUrl}
              onError={(message) => setErrors((current) => (current.includes(message) ? current : [...current, message]))}
            />
          ))}
        </Suspense>
        <OrbitControls makeDefault enableDamping maxPolarAngle={Math.PI / 2 - 0.04} minDistance={1.15} maxDistance={8} />
        <CameraRig camera={scene.camera} />
      </Canvas>
      {errors.length > 0 ? (
        <ul style={{ position: "absolute", left: 12, bottom: 12, margin: 0, padding: "8px 12px", listStyle: "none", background: "#1c1915", color: "#f3efe6", fontSize: 13 }}>
          {errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function SceneNode({
  node,
  selected,
  onSelect,
  resolveAssetUrl,
  onError,
}: {
  node: VisualNode;
  selected: boolean;
  onSelect?: (key: string) => void;
  resolveAssetUrl?: (assetId: string) => string | undefined;
  onError: (message: string) => void;
}) {
  const map = useMap(node.material.mapAssetId ? resolveAssetUrl?.(node.material.mapAssetId) : undefined);
  const gl = useThree((state) => state.gl);
  if (!node.visible) return null;
  const glbUrl = node.mesh.type === "glb" ? resolveAssetUrl?.(node.mesh.assetId) : undefined;
  const select = (event: ThreeEvent<MouseEvent>) => {
    if (!onSelect) return;
    event.stopPropagation();
    onSelect(node.key);
  };
  return (
    <group
      position={node.transform.position}
      rotation={node.transform.rotation}
      scale={node.transform.scale}
      onClick={onSelect ? select : undefined}
      onPointerOver={
        onSelect
          ? (event) => {
              event.stopPropagation();
              gl.domElement.style.cursor = "pointer";
            }
          : undefined
      }
      onPointerOut={
        onSelect
          ? () => {
              gl.domElement.style.cursor = "auto";
            }
          : undefined
      }
    >
      {node.mesh.type === "glb" ? (
        glbUrl ? (
          <MeshErrorBoundary key={glbUrl} label={node.name} onError={onError}>
            <GltfNode url={glbUrl} nodeName={node.mesh.nodeName} material={node.material} map={map} selected={selected} />
          </MeshErrorBoundary>
        ) : null
      ) : (
        <ProceduralPart shape={node.mesh.shape} variant={node.mesh.variant} material={node.material} map={map} selected={selected} />
      )}
    </group>
  );
}

function useMap(url: string | undefined): Texture | null {
  const [texture, setTexture] = useState<Texture | null>(null);
  useEffect(() => {
    if (!url) {
      setTexture(null);
      return;
    }
    const loader = new TextureLoader();
    loader.setCrossOrigin("anonymous");
    let alive = true;
    let loaded: Texture | null = null;
    loader.load(
      url,
      (next) => {
        next.colorSpace = SRGBColorSpace;
        loaded = next;
        if (alive) setTexture(next);
        else next.dispose();
      },
      undefined,
      () => {
        if (alive) setTexture(null);
      },
    );
    return () => {
      alive = false;
      loaded?.dispose();
    };
  }, [url]);
  return texture;
}

function CameraRig({ camera: spec }: { camera: VisualScene["camera"] }) {
  const camera = useThree((state) => state.camera);
  const controls = useThree((state) => state.controls);
  const [px, py, pz] = spec.position;
  const [tx, ty, tz] = spec.target;
  useEffect(() => {
    camera.position.set(px, py, pz);
    if (camera instanceof PerspectiveCamera) {
      camera.fov = spec.fov;
      camera.updateProjectionMatrix();
    }
    const orbit = controls as { target?: { set: (x: number, y: number, z: number) => void }; update?: () => void } | null;
    orbit?.target?.set(tx, ty, tz);
    orbit?.update?.();
  }, [camera, controls, px, py, pz, spec.fov, tx, ty, tz]);
  return null;
}
