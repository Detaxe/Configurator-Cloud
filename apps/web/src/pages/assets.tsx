import type { VisualScene } from "@configurator/config-schema";
import type { AssetRecord } from "@configurator/sdk";
import { ConfiguratorViewport } from "@configurator/three-engine";
import { Button } from "@configurator/ui";
import { useEffect, useState } from "react";
import { allows, messageOf, useSession } from "../session";

export function AssetsPage() {
  const session = useSession();
  const organization = session.organizations.find((item) => item.id === session.orgId);
  const [assets, setAssets] = useState<AssetRecord[]>([]);
  const [selected, setSelected] = useState<AssetRecord | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!organization) return;
    let cancelled = false;
    session.client
      .assets(organization.id)
      .then((result) => {
        if (!cancelled) setAssets(result.assets);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(messageOf(reason));
      });
    return () => {
      cancelled = true;
    };
  }, [organization, session.client]);

  useEffect(() => {
    if (!selected) {
      setPreviewUrl(null);
      return;
    }
    let url: string | null = null;
    let cancelled = false;
    fetch(`/api/assets/${selected.id}/content`, { headers: { Authorization: `Bearer ${session.client.accessToken ?? ""}` } })
      .then(async (response) => {
        if (!response.ok) throw new Error("The file could not be loaded.");
        url = URL.createObjectURL(await response.blob());
        if (!cancelled) setPreviewUrl(url);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "The file could not be loaded.");
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [selected, session.client.accessToken]);

  if (!organization) return <p className="studio-note">Choose an organization first.</p>;
  const canEdit = allows(organization.role, "EDITOR");

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(280px,420px)]">
      <section>
        <h1 className="m-0 text-2xl font-medium">Assets</h1>
        <p className="studio-note mt-2">GLB models, and PNG, JPEG, or WebP images. Files are checked by their contents, not their names.</p>
        {canEdit ? (
          <label className="studio-button mt-4">
            Upload
            <input
              className="sr-only"
              type="file"
              accept=".glb,.png,.jpg,.jpeg,.webp,model/gltf-binary,image/png,image/jpeg,image/webp"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                session.client
                  .uploadAsset(organization.id, file)
                  .then((asset) => {
                    setAssets((current) => [asset, ...current]);
                    setSelected(asset);
                    setError(null);
                  })
                  .catch((reason: unknown) => setError(messageOf(reason)));
              }}
            />
          </label>
        ) : null}
        {error ? <p className="studio-error mt-3">{error}</p> : null}
        {assets.length === 0 ? (
          <p className="studio-note mt-6">No files yet.</p>
        ) : (
          <table className="studio-table mt-4">
            <thead>
              <tr>
                <th>File</th>
                <th>Kind</th>
                <th>Size</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {assets.map((asset) => (
                <tr key={asset.id}>
                  <td>
                    <button type="button" className="studio-button border-0 px-0" onClick={() => setSelected(asset)}>
                      {asset.filename}
                    </button>
                  </td>
                  <td>{asset.kind.toLowerCase()}</td>
                  <td className="money">{formatBytes(asset.byteSize)}</td>
                  <td>
                    {canEdit ? (
                      <Button
                        variant="danger"
                        onClick={() => {
                          session.client
                            .deleteAsset(asset.id)
                            .then(() => {
                              setAssets((current) => current.filter((item) => item.id !== asset.id));
                              if (selected?.id === asset.id) setSelected(null);
                            })
                            .catch((reason: unknown) => setError(messageOf(reason)));
                        }}
                      >
                        Delete
                      </Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <aside data-theme="workshop" className="min-h-80 border border-[var(--line)]">
        {selected && previewUrl && selected.kind === "MODEL" ? (
          <ConfiguratorViewport className="h-80" scene={modelScene(selected)} resolveAssetUrl={() => previewUrl} label={selected.filename} />
        ) : null}
        {selected && previewUrl && selected.kind !== "MODEL" ? <img src={previewUrl} alt={selected.filename} className="h-80 w-full object-contain" /> : null}
        {!selected ? <p className="studio-note p-4">Select a file to preview it.</p> : null}
      </aside>
    </div>
  );
}

function modelScene(asset: AssetRecord): VisualScene {
  return {
    background: "#141311",
    camera: { position: [2.2, 1.3, 2.4], target: [0, 0.2, 0], fov: 35 },
    nodes: [
      {
        id: asset.id,
        key: "asset",
        name: asset.filename,
        visible: true,
        mesh: { type: "glb", assetId: asset.id },
        transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        material: { color: "#c8b79a", roughness: 0.6, metalness: 0.05 },
      },
    ],
  };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
