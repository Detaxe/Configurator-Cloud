import { PROCEDURAL_SHAPES, SUPPORTED_CURRENCIES, type ConfiguratorDocument, type Vec3 } from "@configurator/config-schema";
import {
  addOption,
  createId,
  editDocument,
  keyFromName,
  removeComponent,
  removeMaterial,
  removeOption,
  removeOptionGroup,
  removePriceRule,
  removeRule,
  renameDocument,
  setBasePrice,
  setCurrency,
  updateComponent,
  updateMaterial,
  updateOption,
  updateOptionGroup,
  type EditResult,
} from "@configurator/editor-core";
import { bpsToPercentInput, majorToMinor, minorToMajorInput, percentToBps } from "@configurator/pricing-engine";
import type { AssetRecord, PublicationResult } from "@configurator/sdk";
import { Button, Field, SelectInput, TextArea, TextInput } from "@configurator/ui";
import { useEffect, useState } from "react";
import type { Selection } from "./selection";

export function Inspector({
  document,
  selection,
  assets,
  publication,
  readOnly,
  canPublish,
  onCommit,
  onPublish,
  onUnpublish,
}: {
  document: ConfiguratorDocument;
  selection: Selection;
  assets: AssetRecord[];
  publication: PublicationResult | null;
  readOnly: boolean;
  canPublish: boolean;
  onCommit: (result: EditResult) => boolean;
  onPublish: (slug: string) => Promise<void>;
  onUnpublish: () => Promise<void>;
}) {
  if (selection.kind === "publish") {
    return <PublishPanel document={document} publication={publication} canPublish={canPublish} onPublish={onPublish} onUnpublish={onUnpublish} />;
  }
  if (selection.kind === "component") return <ComponentInspector document={document} componentKey={selection.key} assets={assets} readOnly={readOnly} onCommit={onCommit} />;
  if (selection.kind === "group") return <GroupInspector document={document} groupKey={selection.key} readOnly={readOnly} onCommit={onCommit} />;
  if (selection.kind === "option") return <OptionInspector document={document} groupKey={selection.groupKey} optionKey={selection.optionKey} readOnly={readOnly} onCommit={onCommit} />;
  if (selection.kind === "material") return <MaterialInspector document={document} id={selection.id} assets={assets} readOnly={readOnly} onCommit={onCommit} />;
  if (selection.kind === "rule") return <RuleInspector document={document} id={selection.id} readOnly={readOnly} onCommit={onCommit} />;
  if (selection.kind === "price") return <PriceInspector document={document} id={selection.id} readOnly={readOnly} onCommit={onCommit} />;
  return <ProductInspector document={document} readOnly={readOnly} onCommit={onCommit} />;
}

function ProductInspector({ document, readOnly, onCommit }: { document: ConfiguratorDocument; readOnly: boolean; onCommit: (result: EditResult) => boolean }) {
  return (
    <div className="flex flex-col gap-4">
      <h2 className="m-0 text-base font-medium">Product</h2>
      <Field label="Name">
        <TextInput defaultValue={document.name} disabled={readOnly} key={document.name} onBlur={(event) => onCommit(renameDocument(document, event.target.value.trim()))} />
      </Field>
      <Field label="Currency">
        <SelectInput value={document.currency} disabled={readOnly} onChange={(event) => onCommit(setCurrency(document, event.target.value as ConfiguratorDocument["currency"]))}>
          {SUPPORTED_CURRENCIES.map((currency) => (
            <option key={currency} value={currency}>
              {currency}
            </option>
          ))}
        </SelectInput>
      </Field>
      <MoneyField label="Base price" amountMinor={document.product.basePriceMinor} disabled={readOnly} onCommit={(amount) => onCommit(setBasePrice(document, amount))} />
      <Field label="Stage color">
        <TextInput
          type="color"
          key={document.viewer.background}
          defaultValue={document.viewer.background}
          disabled={readOnly}
          onBlur={(event) => onCommit(editDocument(document, (draft) => { draft.viewer.background = event.target.value; }))}
        />
      </Field>
      <Vec3Field label="Camera position" value={document.viewer.camera.position} disabled={readOnly} onCommit={(position) => onCommit(editDocument(document, (draft) => { draft.viewer.camera.position = position; }))} />
    </div>
  );
}

function ComponentInspector({
  document,
  componentKey,
  assets,
  readOnly,
  onCommit,
}: {
  document: ConfiguratorDocument;
  componentKey: string;
  assets: AssetRecord[];
  readOnly: boolean;
  onCommit: (result: EditResult) => boolean;
}) {
  const component = document.components.find((item) => item.key === componentKey);
  if (!component) return null;
  const models = assets.filter((asset) => asset.kind === "MODEL");
  return (
    <div className="flex flex-col gap-4">
      <h2 className="m-0 text-base font-medium">{component.name}</h2>
      <Field label="Name">
        <TextInput key={component.name} defaultValue={component.name} disabled={readOnly} onBlur={(event) => onCommit(updateComponent(document, component.key, { name: event.target.value.trim() }))} />
      </Field>
      <MoneyField label="Price when included" amountMinor={component.priceMinor} disabled={readOnly} onCommit={(amount) => onCommit(updateComponent(document, component.key, { priceMinor: amount }))} />
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={component.required}
          disabled={readOnly}
          onChange={(event) => onCommit(updateComponent(document, component.key, { required: event.target.checked, defaultIncluded: event.target.checked || component.defaultIncluded }))}
        />
        Required
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={component.defaultIncluded}
          disabled={readOnly || component.required}
          onChange={(event) => onCommit(updateComponent(document, component.key, { defaultIncluded: event.target.checked }))}
        />
        Included by default
      </label>
      <Field label="Geometry">
        <SelectInput
          value={component.mesh.type === "glb" ? `glb:${component.mesh.assetId}` : component.mesh.shape}
          disabled={readOnly}
          onChange={(event) => {
            const value = event.target.value;
            if (value.startsWith("glb:")) {
              onCommit(updateComponent(document, component.key, { mesh: { type: "glb", assetId: value.slice(4) } }));
              return;
            }
            onCommit(updateComponent(document, component.key, { mesh: { type: "procedural", shape: value as (typeof PROCEDURAL_SHAPES)[number] } }));
          }}
        >
          {PROCEDURAL_SHAPES.map((shape) => (
            <option key={shape} value={shape}>
              {shape}
            </option>
          ))}
          {models.map((asset) => (
            <option key={asset.id} value={`glb:${asset.id}`}>
              GLB · {asset.filename}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Field label="Default material">
        <SelectInput
          value={component.defaultMaterialId ?? ""}
          disabled={readOnly}
          onChange={(event) => onCommit(updateComponent(document, component.key, { defaultMaterialId: event.target.value || undefined }))}
        >
          <option value="">None</option>
          {document.materials.map((material) => (
            <option key={material.id} value={material.id}>
              {material.name}
            </option>
          ))}
        </SelectInput>
      </Field>
      {document.optionGroups.length > 0 ? (
        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-2 text-xs text-[var(--muted)]">Material follows</legend>
          {document.optionGroups.map((group) => (
            <label key={group.id} className="mb-1 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={component.materialFromGroups.includes(group.key)}
                disabled={readOnly}
                onChange={(event) => {
                  const materialFromGroups = event.target.checked
                    ? [...component.materialFromGroups, group.key]
                    : component.materialFromGroups.filter((key) => key !== group.key);
                  onCommit(updateComponent(document, component.key, { materialFromGroups }));
                }}
              />
              {group.name}
            </label>
          ))}
        </fieldset>
      ) : null}
      <Vec3Field
        label="Position"
        value={component.transform.position}
        disabled={readOnly}
        onCommit={(position) => onCommit(updateComponent(document, component.key, { transform: { ...component.transform, position } }))}
      />
      <Button variant="danger" disabled={readOnly} onClick={() => onCommit(removeComponent(document, component.key))}>
        Remove component
      </Button>
    </div>
  );
}

function GroupInspector({ document, groupKey, readOnly, onCommit }: { document: ConfiguratorDocument; groupKey: string; readOnly: boolean; onCommit: (result: EditResult) => boolean }) {
  const group = document.optionGroups.find((item) => item.key === groupKey);
  const [name, setName] = useState("");
  if (!group) return null;
  return (
    <div className="flex flex-col gap-4">
      <h2 className="m-0 text-base font-medium">{group.name}</h2>
      <Field label="Name">
        <TextInput key={group.name} defaultValue={group.name} disabled={readOnly} onBlur={(event) => onCommit(updateOptionGroup(document, group.key, { name: event.target.value.trim() }))} />
      </Field>
      <Field label="Selection">
        <SelectInput
          value={group.selection}
          disabled={readOnly}
          onChange={(event) => {
            const selection = event.target.value as "single" | "multiple";
            onCommit(
              editDocument(document, (draft) => {
                const target = draft.optionGroups.find((item) => item.key === group.key);
                if (!target) return;
                target.selection = selection;
                if (selection === "single") {
                  let seen = false;
                  for (const option of target.options) {
                    option.defaultSelected = option.defaultSelected && !seen;
                    if (option.defaultSelected) seen = true;
                  }
                }
              }),
            );
          }}
        >
          <option value="single">Single</option>
          <option value="multiple">Multiple</option>
        </SelectInput>
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={group.required} disabled={readOnly} onChange={(event) => onCommit(updateOptionGroup(document, group.key, { required: event.target.checked }))} />
        Required
      </label>
      {!readOnly ? (
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const key = keyFromName(name, group.options.map((option) => option.key));
            const ok = onCommit(
              addOption(document, group.key, {
                id: createId(),
                key,
                name: name.trim(),
                price: { mode: "none" },
                attributes: {},
                bindings: [],
                defaultSelected: false,
                sortOrder: group.options.length,
              }),
            );
            if (ok) setName("");
          }}
        >
          <Field label="New option">
            <TextInput value={name} required onChange={(event) => setName(event.target.value)} />
          </Field>
          <Button type="submit">Add</Button>
        </form>
      ) : null}
      <Button variant="danger" disabled={readOnly} onClick={() => onCommit(removeOptionGroup(document, group.key))}>
        Remove group
      </Button>
    </div>
  );
}

function OptionInspector({
  document,
  groupKey,
  optionKey,
  readOnly,
  onCommit,
}: {
  document: ConfiguratorDocument;
  groupKey: string;
  optionKey: string;
  readOnly: boolean;
  onCommit: (result: EditResult) => boolean;
}) {
  const group = document.optionGroups.find((item) => item.key === groupKey);
  const option = group?.options.find((item) => item.key === optionKey);
  if (!group || !option) return null;
  return (
    <div className="flex flex-col gap-4">
      <h2 className="m-0 text-base font-medium">{option.name}</h2>
      <Field label="Name">
        <TextInput key={option.name} defaultValue={option.name} disabled={readOnly} onBlur={(event) => onCommit(updateOption(document, group.key, option.key, { name: event.target.value.trim() }))} />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={option.defaultSelected} disabled={readOnly} onChange={(event) => onCommit(updateOption(document, group.key, option.key, { defaultSelected: event.target.checked }))} />
        Selected by default
      </label>
      <Field label="Price">
        <SelectInput
          value={option.price.mode}
          disabled={readOnly}
          onChange={(event) => {
            const mode = event.target.value;
            if (mode === "fixed") onCommit(updateOption(document, group.key, option.key, { price: { mode: "fixed", amountMinor: 0 } }));
            else if (mode === "percent_of_base") onCommit(updateOption(document, group.key, option.key, { price: { mode: "percent_of_base", bps: 0 } }));
            else onCommit(updateOption(document, group.key, option.key, { price: { mode: "none" } }));
          }}
        >
          <option value="none">No change</option>
          <option value="fixed">Fixed amount</option>
          <option value="percent_of_base">Percent of base</option>
        </SelectInput>
      </Field>
      {option.price.mode === "fixed" ? (
        <MoneyField label="Amount" amountMinor={option.price.amountMinor} disabled={readOnly} onCommit={(amount) => onCommit(updateOption(document, group.key, option.key, { price: { mode: "fixed", amountMinor: amount } }))} />
      ) : null}
      {option.price.mode === "percent_of_base" ? (
        <PercentField bps={option.price.bps} disabled={readOnly} onCommit={(bps) => onCommit(updateOption(document, group.key, option.key, { price: { mode: "percent_of_base", bps } }))} />
      ) : null}
      <Field label="Material">
        <SelectInput
          value={option.materialId ?? ""}
          disabled={readOnly}
          onChange={(event) => onCommit(updateOption(document, group.key, option.key, { materialId: event.target.value || undefined }))}
        >
          <option value="">Unchanged</option>
          {document.materials.map((material) => (
            <option key={material.id} value={material.id}>
              {material.name}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Button variant="danger" disabled={readOnly} onClick={() => onCommit(removeOption(document, group.key, option.key))}>
        Remove option
      </Button>
    </div>
  );
}

function MaterialInspector({
  document,
  id,
  assets,
  readOnly,
  onCommit,
}: {
  document: ConfiguratorDocument;
  id: string;
  assets: AssetRecord[];
  readOnly: boolean;
  onCommit: (result: EditResult) => boolean;
}) {
  const material = document.materials.find((item) => item.id === id);
  if (!material) return null;
  const textures = assets.filter((asset) => asset.kind === "TEXTURE" || asset.kind === "IMAGE");
  return (
    <div className="flex flex-col gap-4">
      <h2 className="m-0 text-base font-medium">{material.name}</h2>
      <Field label="Name">
        <TextInput key={material.name} defaultValue={material.name} disabled={readOnly} onBlur={(event) => onCommit(updateMaterial(document, material.id, { name: event.target.value.trim() }))} />
      </Field>
      <Field label="Color">
        <TextInput type="color" defaultValue={material.color} key={material.color} disabled={readOnly} onBlur={(event) => onCommit(updateMaterial(document, material.id, { color: event.target.value }))} />
      </Field>
      <Field label="Roughness">
        <TextInput type="number" min={0} max={1} step={0.01} value={material.roughness} disabled={readOnly} onChange={(event) => onCommit(updateMaterial(document, material.id, { roughness: Number(event.target.value) }))} />
      </Field>
      <Field label="Metalness">
        <TextInput type="number" min={0} max={1} step={0.01} value={material.metalness} disabled={readOnly} onChange={(event) => onCommit(updateMaterial(document, material.id, { metalness: Number(event.target.value) }))} />
      </Field>
      <Field label="Texture">
        <SelectInput
          value={material.mapAssetId ?? ""}
          disabled={readOnly}
          onChange={(event) => {
            const mapAssetId = event.target.value;
            onCommit(
              editDocument(document, (draft) => {
                const item = draft.materials.find((entry) => entry.id === material.id);
                if (!item) return;
                if (mapAssetId) item.mapAssetId = mapAssetId;
                else delete item.mapAssetId;
              }),
            );
          }}
        >
          <option value="">None</option>
          {textures.map((asset) => (
            <option key={asset.id} value={asset.id}>
              {asset.filename}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Button variant="danger" disabled={readOnly} onClick={() => onCommit(removeMaterial(document, material.id))}>
        Remove material
      </Button>
    </div>
  );
}

function RuleInspector({ document, id, readOnly, onCommit }: { document: ConfiguratorDocument; id: string; readOnly: boolean; onCommit: (result: EditResult) => boolean }) {
  const rule = document.rules.find((item) => item.id === id);
  if (!rule) return null;
  const simple = rule.when.op === "option_selected" && rule.effects.length === 1 && (rule.effects[0]?.type === "include_component" || rule.effects[0]?.type === "exclude_component");
  return (
    <div className="flex flex-col gap-4">
      <h2 className="m-0 text-base font-medium">{rule.name}</h2>
      {simple && rule.when.op === "option_selected" && rule.effects[0] && "componentKey" in rule.effects[0] ? (
        <>
          <Field label="When option">
            <SelectInput
              value={`${rule.when.groupKey}:${rule.when.optionKey}`}
              disabled={readOnly}
              onChange={(event) => {
                const [groupKey, optionKey] = event.target.value.split(":");
                if (!groupKey || !optionKey) return;
                onCommit(editDocument(document, (draft) => {
                  const target = draft.rules.find((item) => item.id === rule.id);
                  if (target) target.when = { op: "option_selected", groupKey, optionKey };
                }));
              }}
            >
              {document.optionGroups.flatMap((group) => group.options.map((option) => (
                <option key={`${group.key}:${option.key}`} value={`${group.key}:${option.key}`}>{group.name} / {option.name}</option>
              )))}
            </SelectInput>
          </Field>
          <Field label="Effect">
            <SelectInput
              value={rule.effects[0].type}
              disabled={readOnly}
              onChange={(event) => {
                const type = event.target.value as "include_component" | "exclude_component";
                onCommit(editDocument(document, (draft) => {
                  const target = draft.rules.find((item) => item.id === rule.id);
                  const effect = target?.effects[0];
                  if (effect && "componentKey" in effect) effect.type = type;
                }));
              }}
            >
              <option value="include_component">Include component</option>
              <option value="exclude_component">Exclude component</option>
            </SelectInput>
          </Field>
          <Field label="Component">
            <SelectInput
              value={rule.effects[0].componentKey}
              disabled={readOnly}
              onChange={(event) => onCommit(editDocument(document, (draft) => {
                const target = draft.rules.find((item) => item.id === rule.id);
                const effect = target?.effects[0];
                if (effect && "componentKey" in effect) effect.componentKey = event.target.value;
              }))}
            >
              {document.components.map((component) => (
                <option key={component.key} value={component.key}>{component.name}</option>
              ))}
            </SelectInput>
          </Field>
        </>
      ) : (
        <p className="studio-note">This condition is edited in advanced mode.</p>
      )}
      <Button variant="danger" disabled={readOnly} onClick={() => onCommit(removeRule(document, rule.id))}>
        Remove rule
      </Button>
    </div>
  );
}

function PriceInspector({ document, id, readOnly, onCommit }: { document: ConfiguratorDocument; id: string; readOnly: boolean; onCommit: (result: EditResult) => boolean }) {
  const rule = document.priceRules.find((item) => item.id === id);
  if (!rule) return null;
  return (
    <div className="flex flex-col gap-4">
      <h2 className="m-0 text-base font-medium">{rule.name}</h2>
      {rule.apply.type === "fixed" ? (
        <>
          <Field label="Line label">
            <TextInput
              key={rule.apply.label}
              defaultValue={rule.apply.label}
              disabled={readOnly}
              onBlur={(event) => onCommit(editDocument(document, (draft) => {
                const target = draft.priceRules.find((item) => item.id === rule.id);
                if (target?.apply.type === "fixed") target.apply.label = event.target.value.trim();
              }))}
            />
          </Field>
          <MoneyField
            label="Amount"
            amountMinor={rule.apply.amountMinor}
            disabled={readOnly}
            onCommit={(amount) => onCommit(editDocument(document, (draft) => {
              const target = draft.priceRules.find((item) => item.id === rule.id);
              if (target?.apply.type === "fixed") target.apply.amountMinor = amount;
            }))}
          />
        </>
      ) : (
        <p className="studio-note">Percent and formula rules are edited in advanced mode.</p>
      )}
      <Button variant="danger" disabled={readOnly} onClick={() => onCommit(removePriceRule(document, rule.id))}>
        Remove price rule
      </Button>
    </div>
  );
}

function PublishPanel({
  document,
  publication,
  canPublish,
  onPublish,
  onUnpublish,
}: {
  document: ConfiguratorDocument;
  publication: PublicationResult | null;
  canPublish: boolean;
  onPublish: (slug: string) => Promise<void>;
  onUnpublish: () => Promise<void>;
}) {
  const [slug, setSlug] = useState(publication?.slug ?? slugify(document.name));
  useEffect(() => {
    if (publication?.slug) setSlug(publication.slug);
  }, [publication?.slug]);
  return (
    <div className="flex flex-col gap-4">
      <h2 className="m-0 text-base font-medium">Publication</h2>
      <p className="studio-note">Publishing stores an immutable copy of the current draft. Later edits stay in the draft until you publish again.</p>
      <Field label="Public slug">
        <TextInput value={slug} disabled={!canPublish || publication !== null} onChange={(event) => setSlug(event.target.value)} />
      </Field>
      {publication ? <p className="studio-note">The public link stays the same when you publish another version.</p> : null}
      <Button variant="primary" disabled={!canPublish} onClick={() => void onPublish(slug)}>
        {publication ? "Publish a new version" : "Publish"}
      </Button>
      {publication ? (
        <>
          <p className="text-sm">
            Version {publication.versionNumber}
            {publication.publishedAt ? ` · ${new Date(publication.publishedAt).toLocaleString("en-GB")}` : ""}
          </p>
          <Field label="Public URL">
            <TextInput readOnly value={publication.url} />
          </Field>
          <Field label="Embed">
            <TextArea readOnly value={publication.embedHtml} />
          </Field>
          {publication.status === "ACTIVE" ? (
            <Button disabled={!canPublish} onClick={() => void onUnpublish()}>
              Unpublish
            </Button>
          ) : (
            <p className="studio-note">This configurator is unpublished. Publishing again uses the same link.</p>
          )}
        </>
      ) : null}
    </div>
  );
}

function MoneyField({ label, amountMinor, disabled, onCommit }: { label: string; amountMinor: number; disabled: boolean; onCommit: (amount: number) => void }) {
  const [text, setText] = useState(minorToMajorInput(amountMinor));
  useEffect(() => setText(minorToMajorInput(amountMinor)), [amountMinor]);
  return (
    <Field label={label}>
      <TextInput
        inputMode="decimal"
        value={text}
        disabled={disabled}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => {
          const amount = majorToMinor(text);
          if (amount === null || amount < 0) {
            setText(minorToMajorInput(amountMinor));
            return;
          }
          onCommit(amount);
        }}
      />
    </Field>
  );
}

function PercentField({ bps, disabled, onCommit }: { bps: number; disabled: boolean; onCommit: (bps: number) => void }) {
  const [text, setText] = useState(bpsToPercentInput(bps));
  useEffect(() => setText(bpsToPercentInput(bps)), [bps]);
  return (
    <Field label="Percent">
      <TextInput
        inputMode="decimal"
        value={text}
        disabled={disabled}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => {
          const next = percentToBps(text);
          if (next === null) {
            setText(bpsToPercentInput(bps));
            return;
          }
          onCommit(next);
        }}
      />
    </Field>
  );
}

function Vec3Field({ label, value, disabled, onCommit }: { label: string; value: Vec3; disabled: boolean; onCommit: (value: Vec3) => void }) {
  const [text, setText] = useState(value.map(String).join(", "));
  useEffect(() => setText(value.map(String).join(", ")), [value]);
  return (
    <Field label={label}>
      <TextInput
        value={text}
        disabled={disabled}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => {
          const parts = text.split(",").map((part) => Number(part.trim()));
          if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) {
            setText(value.map(String).join(", "));
            return;
          }
          onCommit([parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0]);
        }}
      />
    </Field>
  );
}

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 64);
}
