import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from "three";
import { describe, expect, it } from "vitest";
import { disposeOwnedMaterials } from "./dispose";

describe("three engine cleanup", () => {
  it("disposes materials created for a cloned model", () => {
    const group = new Group();
    const material = new MeshStandardMaterial({ color: "#8a5a32" });
    const mesh = new Mesh(new BoxGeometry(1, 1, 1), material);
    group.add(mesh);
    let disposed = false;
    material.addEventListener("dispose", () => {
      disposed = true;
    });
    disposeOwnedMaterials(group);
    expect(disposed).toBe(true);
    mesh.geometry.dispose();
  });
});
