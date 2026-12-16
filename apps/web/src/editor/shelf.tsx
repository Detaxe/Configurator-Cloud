import type { ConfiguratorDocument, Violation } from "@configurator/config-schema";
import { editDocument, updateComponent, type EditResult } from "@configurator/editor-core";
import type { Selection } from "./selection";

const VARIANTS: Record<string, string[]> = {
  backrest: ["low", "standard", "high"],
  legs: ["tapered", "metal", "plinth"],
};

export function OptionShelf({
  document,
  selection,
  violations,
  readOnly,
  onCommit,
  onSelect,
}: {
  document: ConfiguratorDocument;
  selection: Selection;
  violations: Violation[];
  readOnly: boolean;
  onCommit: (result: EditResult) => boolean;
  onSelect: (selection: Selection) => void;
}) {
  const component = selection.kind === "component" ? document.components.find((item) => item.key === selection.key) : undefined;
  const variants =
    component?.mesh.type === "procedural"
      ? component.mesh.variant?.endsWith("-l")
        ? ["tapered-l", "metal-l", "plinth-l"]
        : (VARIANTS[component.mesh.shape] ?? [])
      : [];

  return (
    <div className="flex max-h-52 flex-col gap-3 overflow-auto border-t border-[var(--line)] px-3 py-2">
      {violations.length > 0 ? (
        <div>
          {violations.map((violation) => (
            <p key={`${violation.code}:${violation.path ?? violation.message}`} className="studio-error">
              {violation.message}
            </p>
          ))}
        </div>
      ) : null}
      <div className="flex gap-4 overflow-x-auto">
        {document.optionGroups
          .slice()
          .sort((left, right) => left.sortOrder - right.sortOrder)
          .map((group) => (
            <fieldset key={group.id} className="m-0 shrink-0 border-0 p-0">
              <legend className="mb-1 text-xs text-[var(--muted)]">{group.name}</legend>
              <div className="flex gap-1">
                {group.options
                  .slice()
                  .sort((left, right) => left.sortOrder - right.sortOrder)
                  .map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      className="studio-button"
                      disabled={readOnly}
                      style={option.defaultSelected ? { borderColor: "var(--accent)" } : undefined}
                      onClick={() => onCommit(setDefaultOption(document, group.key, option.key))}
                    >
                      {option.name}
                    </button>
                  ))}
              </div>
            </fieldset>
          ))}
      </div>
      <div className="flex items-center gap-2 overflow-x-auto">
        <span className="shrink-0 text-xs text-[var(--muted)]">Materials</span>
        {document.materials.map((material) => {
          const active = selection.kind === "material" && selection.id === material.id;
          const assigned = component?.defaultMaterialId === material.id && component.materialFromGroups.length === 0;
          return (
            <button
              key={material.id}
              type="button"
              title={material.name}
              aria-label={material.name}
              className="h-8 w-8 shrink-0 border"
              style={{ background: material.color, borderColor: active || assigned ? "var(--accent)" : "var(--line)" }}
              onClick={() => {
                onSelect({ kind: "material", id: material.id });
                if (component && component.materialFromGroups.length === 0) {
                  onCommit(updateComponent(document, component.key, { defaultMaterialId: material.id }));
                }
              }}
            />
          );
        })}
        {component && component.materialFromGroups.length > 0 ? (
          <span className="studio-note">Color for {component.name} comes from {component.materialFromGroups.join(", ")}.</span>
        ) : null}
      </div>
      {component && variants.length > 0 ? (
        <div className="flex items-center gap-2 overflow-x-auto">
          <span className="shrink-0 text-xs text-[var(--muted)]">{component.name}</span>
          {variants.map((variant) => (
            <button
              key={variant}
              type="button"
              className="studio-button"
              disabled={readOnly}
              style={component.mesh.type === "procedural" && component.mesh.variant === variant ? { borderColor: "var(--accent)" } : undefined}
              onClick={() => {
                if (component.mesh.type !== "procedural") return;
                onCommit(updateComponent(document, component.key, { mesh: { ...component.mesh, variant } }));
              }}
            >
              {variant}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function setDefaultOption(document: ConfiguratorDocument, groupKey: string, optionKey: string): EditResult {
  return editDocument(document, (draft) => {
    const group = draft.optionGroups.find((item) => item.key === groupKey);
    if (!group) return;
    if (group.selection === "single") {
      for (const option of group.options) option.defaultSelected = option.key === optionKey;
      return;
    }
    const option = group.options.find((item) => item.key === optionKey);
    if (option) option.defaultSelected = !option.defaultSelected;
  });
}
