import { collectAssetIds, canonicalJson, validateDocument } from "@configurator/config-schema";
import { createDefaultState, evaluateConfiguration, toVisualScene } from "@configurator/configuration-engine";
import { createHistory, historyCommit, historyRedo, historyUndo, type EditResult, type History } from "@configurator/editor-core";
import { formatMoney, quoteConfiguration } from "@configurator/pricing-engine";
import type { AssetRecord, ConfiguratorDetail, PublicationResult } from "@configurator/sdk";
import { ConfiguratorViewport } from "@configurator/three-engine";
import { Button } from "@configurator/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { allows, messageOf, useSession } from "../session";
import { AdvancedPanel } from "./advanced-panel";
import { Inspector } from "./inspector";
import { keepSelection, type Selection } from "./selection";
import { OptionShelf } from "./shelf";
import { StructurePanel } from "./structure-panel";

const origin = import.meta.env.VITE_CONFIGURATOR_ORIGIN ?? "http://127.0.0.1:5174";

export function EditorPage() {
  const { configuratorId = "" } = useParams();
  const session = useSession();
  const [detail, setDetail] = useState<ConfiguratorDetail | null>(null);
  const [history, setHistory] = useState<History | null>(null);
  const [selection, setSelection] = useState<Selection>({ kind: "product" });
  const [mode, setMode] = useState<"visual" | "advanced">("visual");
  const [jsonText, setJsonText] = useState("");
  const [jsonIssues, setJsonIssues] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedJson, setSavedJson] = useState("");
  const [assets, setAssets] = useState<AssetRecord[]>([]);
  const [assetUrls, setAssetUrls] = useState<Record<string, string>>({});
  const [publication, setPublication] = useState<PublicationResult | null>(null);
  const [pane, setPane] = useState<"structure" | "view" | "inspect">("view");
  const [leaveOpen, setLeaveOpen] = useState(false);
  const navigate = useNavigate();
  const documentRef = useRef<History["document"] | null>(null);

  useEffect(() => {
    let cancelled = false;
    session.client
      .configurator(configuratorId)
      .then((next) => {
        if (cancelled) return;
        setDetail(next);
        const validated = validateDocument(next.draft);
        if (!validated.ok) {
          setMode("advanced");
          setJsonText(JSON.stringify(next.draft, null, 2));
          setJsonIssues(validated.issues.map((issue) => `${issue.path}: ${issue.message}`).join("\n"));
          setHistory(null);
          return;
        }
        setHistory(createHistory(validated.document));
        setSavedJson(canonicalJson(validated.document));
        setJsonText(JSON.stringify(validated.document, null, 2));
        setPublication(next.publication?.status === "ACTIVE" ? toPublication(next.publication.slug, next.publication.versionNumber, next.publication.publishedAt, validated.document.name) : null);
        return session.client.assets(next.organizationId);
      })
      .then((result) => {
        if (!cancelled && result) setAssets(result.assets);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(messageOf(reason));
      });
    return () => {
      cancelled = true;
    };
  }, [configuratorId, session.client]);

  const document = history?.document ?? null;
  documentRef.current = document;
  const assetKey = document ? collectAssetIds(document).join("|") : "";

  useEffect(() => {
    const ids = assetKey ? assetKey.split("|") : [];
    let cancelled = false;
    const created: string[] = [];
    void (async () => {
      const next: Record<string, string> = {};
      for (const id of ids) {
        const response = await fetch(`/api/assets/${id}/content`, { headers: { Authorization: `Bearer ${session.client.accessToken ?? ""}` } });
        if (!response.ok) continue;
        const url = URL.createObjectURL(await response.blob());
        created.push(url);
        next[id] = url;
      }
      if (!cancelled) setAssetUrls(next);
    })();
    return () => {
      cancelled = true;
      for (const url of created) URL.revokeObjectURL(url);
    };
  }, [assetKey, session.client.accessToken]);

  const apply = useCallback((result: EditResult) => {
    if (!result.ok) {
      setError(result.message);
      return false;
    }
    setError(null);
    setHistory((current) => (current ? historyCommit(current, result.document) : current));
    return true;
  }, []);

  const save = useCallback(async () => {
    if (!history) return false;
    if (mode === "advanced" && jsonText !== JSON.stringify(history.document, null, 2)) {
      setError("Apply the JSON before saving.");
      return false;
    }
    const sent = canonicalJson(history.document);
    setSaving(true);
    try {
      const saved = await session.client.saveDraft(configuratorId, history.document);
      const validated = validateDocument(saved.draft);
      const current = documentRef.current;
      const stillCurrent = current ? canonicalJson(current) === sent : false;
      if (validated.ok && stillCurrent) {
        setHistory((item) => (item ? { ...item, document: validated.document } : item));
        setSavedJson(canonicalJson(validated.document));
      }
      setDetail(saved);
      setError(null);
      return stillCurrent && validated.ok;
    } catch (reason: unknown) {
      setError(messageOf(reason));
      return false;
    } finally {
      setSaving(false);
    }
  }, [configuratorId, history, jsonText, mode, session.client]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void save();
      }
      if (mode === "advanced") return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        setHistory((current) => (current ? (event.shiftKey ? historyRedo(current) : historyUndo(current)) : current));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, save]);

  const evaluation = useMemo(() => (document ? evaluateConfiguration(document, createDefaultState(document)) : null), [document]);
  const scene = useMemo(() => (document && evaluation ? toVisualScene(document, evaluation) : null), [document, evaluation]);
  const priced = document && evaluation ? quoteConfiguration(document, evaluation.state) : null;
  const organization = session.organizations.find((item) => item.id === detail?.organizationId);
  const readOnly = !allows(organization?.role, "EDITOR");
  const canPublish = allows(organization?.role, "ADMIN");
  const activeSelection = document ? keepSelection(document, selection) : selection;
  const dirty = document ? canonicalJson(document) !== savedJson : false;
  const backHref = detail?.projectId ? `/app/projects/${detail.projectId}` : "/app";

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  if (error && !detail && !history) return <p className="studio-error p-6">{error}</p>;
  if (!detail || (!history && mode !== "advanced")) return <p className="studio-note p-6">Loading editor…</p>;

  return (
    <div data-theme="workshop" className="flex h-dvh flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-[var(--line)] px-3 py-2">
        <Link
          to={backHref}
          className="text-sm"
          onClick={(event) => {
            if (!dirty) return;
            event.preventDefault();
            setLeaveOpen(true);
          }}
        >
          Back
        </Link>
        <strong className="text-sm font-medium">{document?.name ?? detail.name}</strong>
        <span className="text-sm text-[var(--muted)]">{saving ? "Saving…" : dirty ? "Unsaved" : "Saved"}</span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {priced?.ok ? <span className="money text-sm">{formatMoney(priced.quote.totalMinor, priced.quote.currency, "en-GB")}</span> : null}
          <Button disabled={readOnly || mode === "advanced"} onClick={() => setHistory((current) => (current ? historyUndo(current) : current))}>
            Undo
          </Button>
          <Button disabled={readOnly || mode === "advanced"} onClick={() => setHistory((current) => (current ? historyRedo(current) : current))}>
            Redo
          </Button>
          <Button
            onClick={() => {
              if (mode === "visual" && document) {
                setJsonText(JSON.stringify(document, null, 2));
                setJsonIssues(null);
                setMode("advanced");
                return;
              }
              if (document && jsonText !== JSON.stringify(document, null, 2)) {
                setError("Apply or discard the JSON before leaving advanced mode.");
                return;
              }
              setMode("visual");
            }}
          >
            {mode === "visual" ? "Advanced" : "Visual"}
          </Button>
          <Button
            disabled={readOnly}
            onClick={() => {
              void (async () => {
                if (dirty && !(await save())) return;
                const link = await session.client.previewLink(configuratorId);
                window.open(link.url, "_blank", "noopener,noreferrer");
              })().catch((reason: unknown) => setError(messageOf(reason)));
            }}
          >
            Preview
          </Button>
          <Button variant="primary" disabled={readOnly || saving} onClick={() => void save()}>
            Save
          </Button>
        </div>
      </header>
      {error ? <p className="studio-error px-3 py-2">{error}</p> : null}
      {leaveOpen ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] px-3 py-2">
          <span className="text-sm">This draft has unsaved changes.</span>
          <Button onClick={() => setLeaveOpen(false)}>Keep editing</Button>
          <Button
            variant="primary"
            disabled={saving}
            onClick={() => {
              void save().then((ok) => {
                if (ok) navigate(backHref);
              });
            }}
          >
            Save and leave
          </Button>
          <Button variant="danger" onClick={() => navigate(backHref)}>
            Leave without saving
          </Button>
        </div>
      ) : null}
      <div className="grid min-h-0 flex-1 md:grid-cols-[16rem_minmax(0,1fr)_20rem]">
        <aside className={`${pane === "structure" ? "block" : "hidden"} min-h-0 border-[var(--line)] md:block md:border-r`}>
          {document && mode === "visual" ? (
            <StructurePanel document={document} selection={activeSelection} readOnly={readOnly} onSelect={setSelection} onCommit={apply} />
          ) : (
            <p className="studio-note p-3">Apply the JSON to edit the structure visually.</p>
          )}
        </aside>
        <main className={`${pane === "view" ? "flex" : "hidden"} min-h-[280px] flex-col md:flex`}>
          {mode === "advanced" ? (
            <AdvancedPanel
              value={jsonText}
              issues={jsonIssues}
              readOnly={readOnly}
              onChange={setJsonText}
              onDiscard={() => {
                if (document) setJsonText(JSON.stringify(document, null, 2));
                setJsonIssues(null);
              }}
              onApply={() => {
                let parsed: unknown;
                try {
                  parsed = JSON.parse(jsonText);
                } catch {
                  setJsonIssues("The text is not valid JSON.");
                  return;
                }
                const validated = validateDocument(parsed);
                if (!validated.ok) {
                  setJsonIssues(validated.issues.map((issue) => `${issue.path}: ${issue.message}`).join("\n"));
                  return;
                }
                setJsonIssues(null);
                setHistory((current) => (current ? historyCommit(current, validated.document) : createHistory(validated.document)));
                setMode("visual");
              }}
            />
          ) : scene ? (
            <div className="min-h-[240px] flex-1">
              <ConfiguratorViewport
                className="h-full min-h-[240px]"
                scene={scene}
                label={document?.name}
                resolveAssetUrl={(id) => assetUrls[id]}
                selectedKey={activeSelection.kind === "component" ? activeSelection.key : undefined}
                onSelectNode={(key) => setSelection({ kind: "component", key })}
              />
            </div>
          ) : null}
          {document && evaluation && mode === "visual" ? (
            <OptionShelf
              document={document}
              selection={activeSelection}
              violations={evaluation.violations}
              readOnly={readOnly}
              onCommit={apply}
              onSelect={setSelection}
            />
          ) : null}
        </main>
        <aside className={`${pane === "inspect" ? "block" : "hidden"} min-h-0 overflow-auto border-[var(--line)] p-4 md:block md:border-l`}>
          {document && mode === "visual" ? (
            <Inspector
              document={document}
              selection={activeSelection}
              assets={assets}
              publication={publication}
              readOnly={readOnly}
              canPublish={canPublish}
              onCommit={apply}
              onPublish={async (slug) => {
                try {
                  if (dirty && !(await save())) return;
                  const result = await session.client.publish(configuratorId, slug);
                  setPublication(result);
                  setSelection({ kind: "publish" });
                  setError(null);
                } catch (reason: unknown) {
                  setError(messageOf(reason));
                }
              }}
              onUnpublish={async () => {
                try {
                  await session.client.unpublish(configuratorId);
                  setPublication((current) => (current ? { ...current, status: "UNPUBLISHED" } : current));
                  setError(null);
                } catch (reason: unknown) {
                  setError(messageOf(reason));
                }
              }}
            />
          ) : (
            <p className="studio-note">The inspector follows the visual document.</p>
          )}
        </aside>
      </div>
      <nav className="grid grid-cols-3 border-t border-[var(--line)] md:hidden">
        <button type="button" className="studio-button rounded-none border-0" onClick={() => setPane("structure")}>Structure</button>
        <button type="button" className="studio-button rounded-none border-0" onClick={() => setPane("view")}>View</button>
        <button type="button" className="studio-button rounded-none border-0" onClick={() => setPane("inspect")}>Inspect</button>
      </nav>
    </div>
  );
}

function toPublication(slug: string, versionNumber: number, publishedAt: string | null, title: string): PublicationResult {
  const url = `${origin}/${slug}`;
  const embedUrl = `${origin}/embed/${slug}`;
  return {
    id: slug,
    slug,
    status: "ACTIVE",
    versionNumber,
    publishedAt,
    url,
    embedUrl,
    embedHtml: `<iframe src="${embedUrl}" title="${title.replace(/"/g, "")}" style="width:100%;height:720px;border:0"></iframe>`,
  };
}
