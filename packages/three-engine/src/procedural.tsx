import { SOFA_METRICS as M, type ProceduralShape, type VisualMaterial } from "@configurator/config-schema";
import { RoundedBox } from "@react-three/drei";
import type { Texture } from "three";
import { SurfaceMaterial } from "./materials";

const cornerRadius = 0.028;

/** Drei's RoundedBox bevels width and height inward by the radius, and keeps depth. Pass the compensated size so the visible box matches the module span. */
function fit(width: number, height: number, depth: number, radius = cornerRadius): [number, number, number] {
  return [width + radius * 2, height + radius * 2, depth];
}

type PartProps = {
  shape: ProceduralShape;
  variant?: string;
  material: VisualMaterial;
  map: Texture | null;
  selected?: boolean;
};

export function ProceduralPart({ shape, variant, material, map, selected }: PartProps) {
  if (shape === "seat") return <Seat material={material} map={map} selected={selected} />;
  if (shape === "arm-left" || shape === "arm-right") return <Arm material={material} map={map} selected={selected} />;
  if (shape === "backrest") return <Back variant={variant} material={material} map={map} selected={selected} />;
  if (shape === "corner") return <Corner variant={variant} material={material} map={map} selected={selected} />;
  if (shape === "ottoman") return <Ottoman material={material} map={map} selected={selected} />;
  if (shape === "legs") return <Legs variant={variant} material={material} map={map} selected={selected} />;
  if (shape === "cushion") return <Cushion material={material} map={map} selected={selected} />;
  return (
    <RoundedBox args={[0.7, 0.4, 0.7]} radius={0.02} smoothness={2} position={[0, 0.2, 0]} castShadow receiveShadow>
      <SurfaceMaterial material={material} map={map} selected={selected} />
    </RoundedBox>
  );
}

function Seat({ material, map, selected }: FinishProps) {
  return (
    <group>
      <RoundedBox args={fit(M.seat.width, M.seat.body, M.seat.depth)} radius={cornerRadius} smoothness={3} position={[0, M.seat.body / 2, 0]} castShadow receiveShadow>
        <SurfaceMaterial material={material} map={map} selected={selected} />
      </RoundedBox>
      <RoundedBox
        args={fit(M.seat.width - 0.08, M.seat.pad, M.seat.depth - 0.12)}
        radius={cornerRadius}
        smoothness={3}
        position={[0, M.seat.body + M.seat.pad / 2, 0.02]}
        castShadow
        receiveShadow
      >
        <SurfaceMaterial material={material} map={map} selected={selected} />
      </RoundedBox>
    </group>
  );
}

function Arm({ material, map, selected }: FinishProps) {
  return (
    <RoundedBox args={fit(M.arm.width, M.arm.height, M.arm.depth)} radius={cornerRadius} smoothness={3} position={[0, M.arm.height / 2, 0]} castShadow receiveShadow>
      <SurfaceMaterial material={material} map={map} selected={selected} />
    </RoundedBox>
  );
}

function Back({ variant, material, map, selected }: FinishProps & { variant?: string }) {
  const height = backHeight(variant);
  return (
    <RoundedBox args={fit(M.back.width, height, M.back.depth)} radius={cornerRadius} smoothness={3} position={[0, height / 2, 0]} castShadow receiveShadow>
      <SurfaceMaterial material={material} map={map} selected={selected} />
    </RoundedBox>
  );
}

function Corner({ variant, material, map, selected }: FinishProps & { variant?: string }) {
  const body = M.seat.body;
  const backH = backHeight(variant);
  const backY = body + backH / 2;
  return (
    <group>
      <RoundedBox args={fit(M.seat.width, body, M.seat.depth)} radius={cornerRadius} smoothness={3} position={[0, body / 2, 0]} castShadow receiveShadow>
        <SurfaceMaterial material={material} map={map} selected={selected} />
      </RoundedBox>
      <RoundedBox args={fit(M.seat.width, body, M.cornerReturn)} radius={cornerRadius} smoothness={3} position={[0, body / 2, -M.cornerReturn]} castShadow receiveShadow>
        <SurfaceMaterial material={material} map={map} selected={selected} />
      </RoundedBox>
      <RoundedBox
        args={fit(M.seat.width - 0.08, M.seat.pad, M.seat.depth - 0.1, 0.026)}
        radius={0.026}
        smoothness={3}
        position={[0, body + M.seat.pad / 2, 0.02]}
        castShadow
        receiveShadow
      >
        <SurfaceMaterial material={material} map={map} selected={selected} />
      </RoundedBox>
      <RoundedBox
        args={fit(M.seat.width - 0.08, M.seat.pad, M.cornerReturn - 0.08, 0.026)}
        radius={0.026}
        smoothness={3}
        position={[0, body + M.seat.pad / 2, -M.cornerReturn]}
        castShadow
        receiveShadow
      >
        <SurfaceMaterial material={material} map={map} selected={selected} />
      </RoundedBox>
      <RoundedBox
        args={fit(M.back.depth, backH, M.cornerReturn, 0.02)}
        radius={0.02}
        smoothness={3}
        position={[-(M.seat.width / 2 + M.back.depth / 2), backY, -M.cornerReturn]}
        castShadow
        receiveShadow
      >
        <SurfaceMaterial material={material} map={map} selected={selected} />
      </RoundedBox>
    </group>
  );
}

function Ottoman({ material, map, selected }: FinishProps) {
  return (
    <group>
      <RoundedBox args={fit(M.seat.width, M.seat.body, M.seat.depth)} radius={cornerRadius} smoothness={3} position={[0, M.seat.body / 2, 0]} castShadow receiveShadow>
        <SurfaceMaterial material={material} map={map} selected={selected} />
      </RoundedBox>
      <RoundedBox
        args={fit(M.seat.width - 0.08, M.seat.pad, M.seat.depth - 0.08)}
        radius={cornerRadius}
        smoothness={3}
        position={[0, M.seat.body + M.seat.pad / 2, 0]}
        castShadow
        receiveShadow
      >
        <SurfaceMaterial material={material} map={map} selected={selected} />
      </RoundedBox>
    </group>
  );
}

function Cushion({ material, map, selected }: FinishProps) {
  return (
    <RoundedBox
      args={fit(M.cushion.width, M.cushion.height, M.cushion.depth)}
      radius={cornerRadius}
      smoothness={3}
      position={[0, M.cushion.height / 2, 0]}
      castShadow
      receiveShadow
    >
      <SurfaceMaterial material={material} map={map} selected={selected} />
    </RoundedBox>
  );
}

function Legs({ variant, material, map, selected }: FinishProps & { variant?: string }) {
  const linked = variant?.endsWith("-l") === true;
  const style = variant?.replace(/-l$/, "") ?? "tapered";
  if (style === "plinth") return <Plinth linked={linked} material={material} map={map} selected={selected} />;
  const metal = style === "metal";
  const height = M.legHeight;
  const top = metal ? 0.012 : 0.016;
  const bottom = metal ? 0.012 : 0.038;
  const inset = M.seat.width / 2 - M.footInset;
  const points: Array<[number, number]> = [
    [-inset, -inset],
    [inset, -inset],
    [-inset, inset],
    [inset, inset],
  ];
  if (linked) {
    points.push(
      [-inset, -M.cornerReturn - inset],
      [inset, -M.cornerReturn - inset],
      [-inset, -M.cornerReturn + inset],
      [inset, -M.cornerReturn + inset],
    );
  }
  return (
    <group>
      {points.map(([x, z]) => (
        <mesh key={`${x}:${z}`} position={[x, height / 2, z]} castShadow receiveShadow>
          <cylinderGeometry args={[top, bottom, height, 16]} />
          <SurfaceMaterial material={material} map={map} selected={selected} />
        </mesh>
      ))}
    </group>
  );
}

function Plinth({ linked, material, map, selected }: FinishProps & { linked: boolean }) {
  const height = M.legHeight;
  const boxes: Array<{ position: [number, number, number]; args: [number, number, number] }> = [
    { position: [0, height / 2, 0], args: fit(M.seat.width - 0.06, height, M.seat.depth - 0.06, 0.01) },
  ];
  if (linked) {
    boxes[0] = { position: [0, height / 2, 0], args: fit(M.seat.width - 0.06, height, M.seat.depth, 0.01) };
    boxes.push({ position: [0, height / 2, -M.cornerReturn], args: fit(M.seat.width - 0.06, height, M.cornerReturn, 0.01) });
  }
  return (
    <group>
      {boxes.map((box) => (
        <RoundedBox key={box.position.join(":")} args={box.args} radius={0.01} smoothness={2} position={box.position} castShadow receiveShadow>
          <SurfaceMaterial material={material} map={map} selected={selected} />
        </RoundedBox>
      ))}
    </group>
  );
}

function backHeight(variant?: string): number {
  if (variant === "low") return M.back.low;
  if (variant === "high") return M.back.high;
  return M.back.standard;
}

type FinishProps = { material: VisualMaterial; map: Texture | null; selected?: boolean };
