import { StudioApiError, StudioClient } from "@configurator/sdk";
import { useEffect, useState } from "react";
import { Route, Routes, useParams } from "react-router";
import { Shopper } from "./shopper";
import type { PublicConfigurator } from "@configurator/sdk";

const client = new StudioClient(import.meta.env.VITE_API_URL ?? "");

export function App() {
  return (
    <div data-theme="workshop" className="min-h-dvh">
      <Routes>
        <Route path="/embed/:slug" element={<Loader mode="embed" />} />
        <Route path="/preview/:previewKey" element={<Loader mode="preview" />} />
        <Route path="/:slug" element={<Loader mode="public" />} />
      </Routes>
    </div>
  );
}

function Loader({ mode }: { mode: "public" | "embed" | "preview" }) {
  const params = useParams();
  const slug = params.slug;
  const previewKey = params.previewKey;
  const [payload, setPayload] = useState<PublicConfigurator | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const request =
      mode === "preview" && previewKey ? client.preview(previewKey) : slug ? client.published(slug) : Promise.reject(new Error("Missing configurator."));
    request
      .then((next) => {
        if (!cancelled) setPayload(next);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof StudioApiError ? reason.message : "This configurator is not available.");
      });
    return () => {
      cancelled = true;
    };
  }, [mode, slug, previewKey]);

  if (error) {
    return (
      <main className="mx-auto max-w-lg px-6 py-16">
        <h1 className="text-2xl font-medium">Configurator unavailable</h1>
        <p className="studio-note mt-3">{error}</p>
      </main>
    );
  }
  if (!payload) return <p className="studio-note px-6 py-8">Loading configurator…</p>;
  return <Shopper client={client} payload={payload} mode={mode} slug={slug} previewKey={previewKey} />;
}
