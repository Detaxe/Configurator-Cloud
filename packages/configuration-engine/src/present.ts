import type {
  ConfiguratorDocument,
  ConfigurationState,
  Option,
  ProductComponent,
  VisualMaterial,
  VisualNode,
  VisualScene,
} from "@configurator/config-schema";
import type { Evaluation } from "./evaluate";

const ATTACH_SIDES = new Set(["left", "right", "front", "back", "center"]);

export function toVisualScene(document: ConfiguratorDocument, evaluation: Evaluation): VisualScene {
  const nodes = [...document.components]
    .sort((left, right) => left.sortOrder - right.sortOrder)
    .map((component) => {
      const transform = {
        position: [...component.transform.position] as [number, number, number],
        rotation: [...component.transform.rotation] as [number, number, number],
        scale: [...component.transform.scale] as [number, number, number],
      };
      let variant = component.mesh.type === "procedural" ? component.mesh.variant : undefined;
      for (const option of selectedOptions(document, evaluation.state)) {
        for (const binding of option.bindings) {
          if (binding.componentKey !== component.key) continue;
          if (binding.position) transform.position = [...binding.position];
          if (binding.rotation) transform.rotation = [...binding.rotation];
          if (binding.scale) transform.scale = [...binding.scale];
          if (binding.variant) variant = binding.variant;
        }
      }
      const mesh =
        component.mesh.type === "procedural"
          ? { type: "procedural" as const, shape: component.mesh.shape, ...(variant ? { variant } : {}) }
          : component.mesh;
      return {
        id: component.id,
        key: component.key,
        name: component.name,
        visible: evaluation.state.components[component.key]?.included === true,
        mesh,
        transform,
        material: resolveMaterial(component, document, evaluation.state),
      };
    });
  placeAttachments(document, nodes);
  return {
    background: document.viewer.background,
    camera: {
      position: [...document.viewer.camera.position] as [number, number, number],
      target: [...document.viewer.camera.target] as [number, number, number],
      fov: document.viewer.camera.fov,
    },
    nodes,
  };
}

function selectedOptions(document: ConfiguratorDocument, state: ConfigurationState) {
  const options: Option[] = [];
  for (const group of [...document.optionGroups].sort((left, right) => left.sortOrder - right.sortOrder)) {
    for (const optionKey of state.selections[group.key] ?? []) {
      const option = group.options.find((item) => item.key === optionKey);
      if (option) options.push(option);
    }
  }
  return options;
}

function resolveMaterial(component: ProductComponent, document: ConfiguratorDocument, state: ConfigurationState): VisualMaterial {
  let materialId = component.defaultMaterialId;
  for (const groupKey of component.materialFromGroups) {
    const group = document.optionGroups.find((item) => item.key === groupKey);
    if (!group) continue;
    for (const optionKey of state.selections[groupKey] ?? []) {
      const option = group.options.find((item) => item.key === optionKey);
      if (option?.materialId) materialId = option.materialId;
    }
  }
  const material = document.materials.find((item) => item.id === materialId);
  if (!material) return { color: "#b7aa96", roughness: 0.7, metalness: 0.02 };
  return {
    color: material.color,
    roughness: material.roughness,
    metalness: material.metalness,
    ...(material.mapAssetId ? { mapAssetId: material.mapAssetId } : {}),
  };
}

type Attachment = {
  to: string;
  fallback?: string;
  side: "left" | "right" | "front" | "back" | "center";
  gap: number;
};

function placeAttachments(document: ConfiguratorDocument, nodes: VisualNode[]): void {
  const byKey = new Map(nodes.map((node) => [node.key, node]));
  const components = new Map(document.components.map((component) => [component.key, component]));
  const specs = new Map<string, Attachment>();
  for (const component of document.components) {
    const spec = readAttachment(component);
    if (spec) specs.set(component.key, spec);
  }
  const pending = new Set(specs.keys());
  let guard = pending.size * pending.size + 1;
  while (pending.size > 0 && guard > 0) {
    guard -= 1;
    let moved = false;
    for (const key of [...pending]) {
      const spec = specs.get(key);
      const node = byKey.get(key);
      const component = components.get(key);
      if (!spec || !node || !component) {
        pending.delete(key);
        moved = true;
        continue;
      }
      const targetId = resolveTarget(spec, node.visible, byKey);
      if (!targetId || pending.has(targetId)) continue;
      const target = byKey.get(targetId);
      const targetComponent = components.get(targetId);
      if (!target || !targetComponent) {
        pending.delete(key);
        moved = true;
        continue;
      }
      applyAttachment(node, component, target, targetComponent, spec);
      pending.delete(key);
      moved = true;
    }
    if (!moved) break;
  }
}

function readAttachment(component: ProductComponent): Attachment | null {
  const to = component.attributes["attach-to"];
  const side = component.attributes["attach-side"];
  if (typeof to !== "string" || typeof side !== "string" || !ATTACH_SIDES.has(side)) return null;
  const fallback = component.attributes["attach-fallback"];
  const gap = component.attributes["attach-gap"];
  return {
    to,
    ...(typeof fallback === "string" ? { fallback } : {}),
    side: side as Attachment["side"],
    gap: typeof gap === "number" ? gap : 0,
  };
}

function resolveTarget(spec: Attachment, visible: boolean, nodes: Map<string, VisualNode>): string | null {
  const primary = nodes.get(spec.to);
  if (primary?.visible) return spec.to;
  const fallback = spec.fallback ? nodes.get(spec.fallback) : undefined;
  if (fallback?.visible) return spec.fallback ?? null;
  if (!visible && primary) return spec.to;
  if (fallback) return spec.fallback ?? null;
  return primary ? spec.to : null;
}

function applyAttachment(
  node: VisualNode,
  component: ProductComponent,
  target: VisualNode,
  targetComponent: ProductComponent,
  spec: Attachment,
): void {
  const match = component.attributes["attach-match-scale"];
  const copyX = match === "x" || match === "xz" || match === "all" || (match === "perpendicular" && (spec.side === "front" || spec.side === "back"));
  const copyZ = match === "z" || match === "xz" || match === "all" || (match === "perpendicular" && (spec.side === "left" || spec.side === "right"));
  if (copyX) node.transform.scale[0] = target.transform.scale[0];
  if (copyZ) node.transform.scale[2] = target.transform.scale[2];
  if (match === "all") node.transform.scale[1] = target.transform.scale[1];

  if (spec.side === "left" || spec.side === "right") {
    const sign = spec.side === "left" ? -1 : 1;
    node.transform.position[0] = target.transform.position[0] + sign * (half(targetComponent, target, "x") + spec.gap + half(component, node, "x"));
    node.transform.position[2] = target.transform.position[2];
  } else if (spec.side === "front" || spec.side === "back") {
    const sign = spec.side === "back" ? -1 : 1;
    node.transform.position[2] = target.transform.position[2] + sign * (half(targetComponent, target, "z") + spec.gap + half(component, node, "z"));
    node.transform.position[0] = target.transform.position[0];
  } else {
    node.transform.position[0] = target.transform.position[0];
    node.transform.position[2] = target.transform.position[2];
  }
  const offsetX = component.attributes["attach-offset-x"];
  const offsetZ = component.attributes["attach-offset-z"];
  if (typeof offsetX === "number") node.transform.position[0] += offsetX * target.transform.scale[0];
  if (typeof offsetZ === "number") node.transform.position[2] += offsetZ * target.transform.scale[2];
}

function half(component: ProductComponent, node: VisualNode, axis: "x" | "z"): number {
  const span = component.attributes[axis === "x" ? "span-x" : "span-z"];
  const scale = axis === "x" ? node.transform.scale[0] : node.transform.scale[2];
  return (typeof span === "number" ? span : 0) * scale * 0.5;
}
