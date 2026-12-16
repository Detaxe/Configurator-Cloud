import type { ConfiguratorDocument } from "@configurator/config-schema";
import {
  addComponent,
  addMaterial,
  addOptionGroup,
  addPriceRule,
  addRule,
  createId,
  keyFromName,
  type EditResult,
} from "@configurator/editor-core";
import { Button, Field, SelectInput, TextInput } from "@configurator/ui";
import { useState, type ReactNode } from "react";
import type { Selection } from "./selection";

export function StructurePanel({
  document,
  selection,
  readOnly,
  onSelect,
  onCommit,
}: {
  document: ConfiguratorDocument;
  selection: Selection;
  readOnly: boolean;
  onSelect: (selection: Selection) => void;
  onCommit: (result: EditResult) => boolean;
}) {
  const [adding, setAdding] = useState<"component" | "group" | "material" | "rule" | "price" | null>(null);

  return (
    <div className="flex h-full flex-col gap-5 overflow-auto p-3 text-sm">
      <NavButton active={selection.kind === "product"} onClick={() => onSelect({ kind: "product" })}>
        {document.name}
      </NavButton>
      <Section title="Components" action={readOnly ? null : () => setAdding("component")}>
        {document.components
          .slice()
          .sort((left, right) => left.sortOrder - right.sortOrder)
          .map((component) => (
            <NavButton key={component.id} active={selection.kind === "component" && selection.key === component.key} onClick={() => onSelect({ kind: "component", key: component.key })}>
              {component.name}
            </NavButton>
          ))}
        {adding === "component" ? (
          <NameForm
            label="Component name"
            onCancel={() => setAdding(null)}
            onSubmit={(name) => {
              const key = keyFromName(name, document.components.map((component) => component.key));
              const ok = onCommit(
                addComponent(document, {
                  id: createId(),
                  key,
                  name,
                  required: false,
                  defaultIncluded: true,
                  priceMinor: 0,
                  mesh: { type: "procedural", shape: "box" },
                  transform: { position: [0, 0.2, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
                  materialFromGroups: [],
                  attributes: {},
                  sortOrder: document.components.length,
                }),
              );
              if (ok) {
                onSelect({ kind: "component", key });
                setAdding(null);
              }
            }}
          />
        ) : null}
      </Section>
      <Section title="Option groups" action={readOnly ? null : () => setAdding("group")}>
        {document.optionGroups
          .slice()
          .sort((left, right) => left.sortOrder - right.sortOrder)
          .map((group) => (
            <div key={group.id} className="flex flex-col">
              <NavButton active={selection.kind === "group" && selection.key === group.key} onClick={() => onSelect({ kind: "group", key: group.key })}>
                {group.name}
              </NavButton>
              {group.options
                .slice()
                .sort((left, right) => left.sortOrder - right.sortOrder)
                .map((option) => (
                  <NavButton
                    key={option.id}
                    active={selection.kind === "option" && selection.groupKey === group.key && selection.optionKey === option.key}
                    onClick={() => onSelect({ kind: "option", groupKey: group.key, optionKey: option.key })}
                  >
                    <span className="pl-3">{option.name}</span>
                  </NavButton>
                ))}
            </div>
          ))}
        {adding === "group" ? (
          <NameForm
            label="Group name"
            onCancel={() => setAdding(null)}
            onSubmit={(name) => {
              const key = keyFromName(name, document.optionGroups.map((group) => group.key));
              const ok = onCommit(
                addOptionGroup(document, {
                  id: createId(),
                  key,
                  name,
                  selection: "single",
                  required: false,
                  sortOrder: document.optionGroups.length,
                  options: [
                    {
                      id: createId(),
                      key: "default",
                      name: "Default",
                      price: { mode: "none" },
                      attributes: {},
                      bindings: [],
                      defaultSelected: true,
                      sortOrder: 0,
                    },
                  ],
                }),
              );
              if (ok) {
                onSelect({ kind: "group", key });
                setAdding(null);
              }
            }}
          />
        ) : null}
      </Section>
      <Section title="Materials" action={readOnly ? null : () => setAdding("material")}>
        {document.materials.map((material) => (
          <NavButton key={material.id} active={selection.kind === "material" && selection.id === material.id} onClick={() => onSelect({ kind: "material", id: material.id })}>
            {material.name}
          </NavButton>
        ))}
        {adding === "material" ? (
          <NameForm
            label="Material name"
            onCancel={() => setAdding(null)}
            onSubmit={(name) => {
              const id = createId();
              const ok = onCommit(
                addMaterial(document, { id, name, color: "#c4b8a5", roughness: 0.7, metalness: 0.02 }),
              );
              if (ok) {
                onSelect({ kind: "material", id });
                setAdding(null);
              }
            }}
          />
        ) : null}
      </Section>
      <Section title="Compatibility" action={readOnly ? null : () => setAdding("rule")}>
        {document.rules.map((rule) => (
          <NavButton key={rule.id} active={selection.kind === "rule" && selection.id === rule.id} onClick={() => onSelect({ kind: "rule", id: rule.id })}>
            {rule.name}
          </NavButton>
        ))}
        {adding === "rule" ? <RuleForm document={document} onCancel={() => setAdding(null)} onCommit={onCommit} onSelect={onSelect} /> : null}
      </Section>
      <Section title="Price rules" action={readOnly ? null : () => setAdding("price")}>
        {document.priceRules.map((rule) => (
          <NavButton key={rule.id} active={selection.kind === "price" && selection.id === rule.id} onClick={() => onSelect({ kind: "price", id: rule.id })}>
            {rule.name}
          </NavButton>
        ))}
        {adding === "price" ? (
          <NameForm
            label="Rule name"
            onCancel={() => setAdding(null)}
            onSubmit={(name) => {
              const id = createId();
              const ok = onCommit(addPriceRule(document, { id, name, apply: { type: "fixed", amountMinor: 0, label: name } }));
              if (ok) {
                onSelect({ kind: "price", id });
                setAdding(null);
              }
            }}
          />
        ) : null}
      </Section>
      <Button onClick={() => onSelect({ kind: "publish" })}>Publication</Button>
    </div>
  );
}

function Section({ title, action, children }: { title: string; action: (() => void) | null; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1">
      <div className="flex items-center justify-between">
        <h2 className="m-0 text-xs text-[var(--muted)]">{title}</h2>
        {action ? (
          <button type="button" className="text-xs text-[var(--accent)]" onClick={action}>
            Add
          </button>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function NavButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="truncate px-1 py-1 text-left" style={active ? { color: "var(--accent)" } : undefined} onClick={onClick}>
      {children}
    </button>
  );
}

function NameForm({ label, onSubmit, onCancel }: { label: string; onSubmit: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState("");
  return (
    <form
      className="flex flex-col gap-2 py-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(name.trim());
      }}
    >
      <Field label={label}>
        <TextInput value={name} required onChange={(event) => setName(event.target.value)} />
      </Field>
      <div className="flex gap-2">
        <Button variant="primary" type="submit">
          Add
        </Button>
        <Button type="button" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function RuleForm({
  document,
  onCancel,
  onCommit,
  onSelect,
}: {
  document: ConfiguratorDocument;
  onCancel: () => void;
  onCommit: (result: EditResult) => boolean;
  onSelect: (selection: Selection) => void;
}) {
  const [groupKey, setGroupKey] = useState(document.optionGroups[0]?.key ?? "");
  const group = document.optionGroups.find((item) => item.key === groupKey);
  const [optionKey, setOptionKey] = useState(group?.options[0]?.key ?? "");
  const [effect, setEffect] = useState<"include_component" | "exclude_component">("include_component");
  const [componentKey, setComponentKey] = useState(document.components[0]?.key ?? "");
  if (document.optionGroups.length === 0 || document.components.length === 0) {
    return <p className="studio-note">Add an option group and a component before creating a rule.</p>;
  }
  return (
    <form
      className="flex flex-col gap-2 py-2"
      onSubmit={(event) => {
        event.preventDefault();
        const id = createId();
        const option = group?.options.find((item) => item.key === optionKey);
        const component = document.components.find((item) => item.key === componentKey);
        const ok = onCommit(
          addRule(document, {
            id,
            name: `${option?.name ?? "Option"} ${effect === "include_component" ? "includes" : "excludes"} ${component?.name ?? "component"}`,
            when: { op: "option_selected", groupKey, optionKey },
            effects: [{ type: effect, componentKey }],
          }),
        );
        if (ok) {
          onSelect({ kind: "rule", id });
          onCancel();
        }
      }}
    >
      <Field label="When option">
        <SelectInput
          value={`${groupKey}:${optionKey}`}
          onChange={(event) => {
            const [nextGroup, nextOption] = event.target.value.split(":");
            setGroupKey(nextGroup ?? "");
            setOptionKey(nextOption ?? "");
          }}
        >
          {document.optionGroups.flatMap((item) =>
            item.options.map((option) => (
              <option key={`${item.key}:${option.key}`} value={`${item.key}:${option.key}`}>
                {item.name} / {option.name}
              </option>
            )),
          )}
        </SelectInput>
      </Field>
      <Field label="Then">
        <SelectInput value={effect} onChange={(event) => setEffect(event.target.value as typeof effect)}>
          <option value="include_component">Include component</option>
          <option value="exclude_component">Exclude component</option>
        </SelectInput>
      </Field>
      <Field label="Component">
        <SelectInput value={componentKey} onChange={(event) => setComponentKey(event.target.value)}>
          {document.components.map((component) => (
            <option key={component.key} value={component.key}>
              {component.name}
            </option>
          ))}
        </SelectInput>
      </Field>
      <div className="flex gap-2">
        <Button variant="primary" type="submit">
          Add rule
        </Button>
        <Button type="button" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
