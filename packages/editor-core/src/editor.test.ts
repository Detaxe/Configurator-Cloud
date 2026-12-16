import { modularSofaDocument } from "@configurator/config-schema";
import { describe, expect, it } from "vitest";
import { createHistory, historyRedo, historyUndo } from "./history";
import { addComponent, createId, editDocument, keyFromName, removeComponent, setBasePrice } from "./mutate";

describe("editor core", () => {
  it("commits, undoes, and redoes a price change", () => {
    let history = createHistory(modularSofaDocument());
    const changed = setBasePrice(history.document, 200_000);
    expect(changed.ok).toBe(true);
    if (!changed.ok) return;
    history = { ...history, past: [...history.past, history.document], document: changed.document, future: [] };
    expect(history.document.product.basePriceMinor).toBe(200_000);
    history = historyUndo(history);
    expect(history.document.product.basePriceMinor).toBe(189_000);
    history = historyRedo(history);
    expect(history.document.product.basePriceMinor).toBe(200_000);
  });

  it("refuses to delete a component that a rule still names", () => {
    const result = removeComponent(modularSofaDocument(), "corner-module");
    expect(result.ok).toBe(false);
  });

  it("adds a procedural component with a unique key", () => {
    const document = modularSofaDocument();
    const key = keyFromName("Left armrest", document.components.map((component) => component.key));
    expect(key).toBe("left-armrest-2");
    expect(keyFromName("2 seats", [])).toBe("seats");
    const added = addComponent(document, {
      id: createId(),
      key,
      name: "Left armrest",
      required: false,
      defaultIncluded: false,
      priceMinor: 1000,
      mesh: { type: "procedural", shape: "box" },
      transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      materialFromGroups: [],
      attributes: {},
      sortOrder: 20,
    });
    expect(added.ok).toBe(true);
  });

  it("rejects a document edit that breaks a reference", () => {
    const result = editDocument(modularSofaDocument(), (draft) => {
      draft.components = draft.components.filter((component) => component.key !== "corner-module");
    });
    expect(result.ok).toBe(false);
  });
});
