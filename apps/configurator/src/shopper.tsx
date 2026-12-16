import { SCHEMA_VERSION, type ConfiguratorDocument, type ConfigurationState } from "@configurator/config-schema";
import { applyShopperAction, createDefaultState, evaluateConfiguration, toVisualScene } from "@configurator/configuration-engine";
import { formatMoney } from "@configurator/pricing-engine";
import { StudioApiError, type PublicConfigurator, type Quote, StudioClient } from "@configurator/sdk";
import { ConfiguratorViewport } from "@configurator/three-engine";
import { Button, Field, TextArea, TextInput } from "@configurator/ui";
import { useEffect, useMemo, useRef, useState } from "react";

export function Shopper({
  client,
  payload,
  mode,
  slug,
  previewKey,
}: {
  client: StudioClient;
  payload: PublicConfigurator;
  mode: "public" | "embed" | "preview";
  slug?: string;
  previewKey?: string;
}) {
  const document = payload.document;
  const [state, setState] = useState<ConfigurationState>(() => readConfiguration(document));
  const [notice, setNotice] = useState<string | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [pane, setPane] = useState<"options" | "view">("view");
  const evaluation = useMemo(() => evaluateConfiguration(document, state), [document, state]);
  const scene = useMemo(() => toVisualScene(document, evaluation), [document, evaluation]);
  const signature = JSON.stringify(evaluation.state);

  useEffect(() => {
    globalThis.document.title = mode === "preview" ? `Preview · ${document.product.name}` : document.product.name;
  }, [document.product.name, mode]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const request =
        mode === "preview" && previewKey ? client.quotePreview(previewKey, evaluation.state) : slug ? client.quotePublished(slug, evaluation.state) : null;
      if (!request) return;
      request
        .then((priced) => {
          setQuote(priced.quote);
          setQuoteError(priced.violations[0]?.message ?? null);
          setState((current) => (JSON.stringify(current) === JSON.stringify(priced.state) ? current : priced.state));
        })
        .catch((reason: unknown) => {
          setQuoteError(reason instanceof StudioApiError ? reason.message : "The price could not be calculated.");
        });
    }, 250);
    return () => window.clearTimeout(handle);
  }, [client, evaluation.state, mode, previewKey, signature, slug]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    params.set("configuration", JSON.stringify(evaluation.state));
    window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}${window.location.hash}`);
    if (mode !== "embed") return;
    window.parent.postMessage(
      {
        type: "configurator-cloud:configuration",
        slug: slug ?? null,
        state: evaluation.state,
        totalMinor: quote?.totalMinor ?? null,
        currency: quote?.currency ?? null,
      },
      "*",
    );
  }, [evaluation.state, mode, quote?.currency, quote?.totalMinor, slug]);

  const fileRef = useRef<HTMLInputElement>(null);
  const modules = document.components.filter((component) => component.attributes.toggle !== false).slice().sort((left, right) => left.sortOrder - right.sortOrder);

  function reset() {
    setState(evaluateConfiguration(document, createDefaultState(document)).state);
    setNotice(null);
  }

  function download() {
    const payload = { schemaVersion: SCHEMA_VERSION, kind: "configuration-state", state: evaluation.state };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    const link = window.document.createElement("a");
    link.href = url;
    link.download = `${document.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "configuration"}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function restore(file: File) {
    file
      .text()
      .then((text) => {
        const parsed: unknown = JSON.parse(text);
        const candidate =
          parsed && typeof parsed === "object" && "state" in parsed ? (parsed as { state: unknown }).state : parsed;
        if (!candidate || typeof candidate !== "object") {
          setNotice("That file is not a configuration.");
          return;
        }
        const restored = evaluateConfiguration(document, candidate as ConfigurationState);
        setState(restored.state);
        setNotice(restored.violations[0]?.message ?? "Configuration restored.");
      })
      .catch(() => setNotice("That file is not valid JSON."));
  }

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex items-baseline justify-between gap-4 border-b border-[var(--line)] px-4 py-3">
        <div>
          <h1 className="text-lg font-medium">{document.name}</h1>
          <p className="studio-note">{payload.preview ? "Preview of an unpublished draft" : payload.organizationName}</p>
          {payload.capabilities.showBranding ? (
            <a className="text-xs text-[var(--muted)]" href={payload.capabilities.brandingHref} target="_blank" rel="noreferrer">
              Configurator Cloud
            </a>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button onClick={reset}>Reset</Button>
          <Button onClick={download}>Save JSON</Button>
          <Button onClick={() => fileRef.current?.click()}>Load JSON</Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) restore(file);
            }}
          />
          <p className="money text-lg" data-testid="total" data-total={quote?.totalMinor ?? ""}>
            {quote ? formatMoney(quote.totalMinor, quote.currency, "en-GB") : "Calculating…"}
          </p>
        </div>
      </header>
      <div className="grid min-h-0 flex-1 md:grid-cols-[22rem_minmax(0,1fr)]">
        <aside className={`${pane === "options" ? "flex" : "hidden"} min-h-0 flex-col overflow-auto border-[var(--line)] md:flex md:border-r`}>
          <div className="flex flex-col gap-6 px-4 py-4">
            {document.optionGroups
              .slice()
              .sort((left, right) => left.sortOrder - right.sortOrder)
              .map((group) => (
                <fieldset key={group.id} className="m-0 flex flex-col gap-2 border-0 p-0">
                  <legend className="mb-1 text-sm text-[var(--muted)]">{group.name}</legend>
                  {group.options
                    .slice()
                    .sort((left, right) => left.sortOrder - right.sortOrder)
                    .map((option) => {
                      const selected = evaluation.state.selections[group.key]?.includes(option.key) === true;
                      const blocked = [...evaluation.disabledOptions, ...evaluation.forbiddenOptions].some(
                        (flag) => flag.groupKey === group.key && flag.optionKey === option.key,
                      );
                      return (
                        <button
                          key={option.id}
                          type="button"
                          role={group.selection === "single" ? "radio" : "checkbox"}
                          aria-checked={selected}
                          disabled={blocked}
                          className="studio-button justify-start"
                          style={selected ? { borderColor: "var(--accent)" } : undefined}
                          onClick={() => {
                            const result = applyShopperAction(document, evaluation.state, {
                              type: "select_option",
                              groupKey: group.key,
                              optionKey: option.key,
                            });
                            setState(result.state);
                            setNotice(result.notice ?? null);
                          }}
                        >
                          {option.name}
                        </button>
                      );
                    })}
                </fieldset>
              ))}
            <section>
              <h2 className="mb-2 text-sm text-[var(--muted)]">Modules</h2>
              <ul className="m-0 list-none p-0 text-sm">
                {modules.map((component) => {
                  const included = evaluation.state.components[component.key]?.included === true;
                  return (
                    <li key={component.id} className="flex items-center justify-between gap-3 border-b border-[var(--line)] py-2">
                      <span>
                        {component.name}
                        {component.priceMinor > 0 ? <span className="studio-note"> {formatMoney(component.priceMinor, document.currency, "en-GB")}</span> : null}
                      </span>
                      {component.required ? (
                        <span className="studio-note">Included</span>
                      ) : (
                        <button
                          type="button"
                          className="studio-button"
                          onClick={() => {
                            const result = applyShopperAction(document, evaluation.state, { type: "toggle_component", componentKey: component.key });
                            setState(result.state);
                            setNotice(result.notice ?? null);
                          }}
                        >
                          {included ? "Remove" : "Add"}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
            {evaluation.violations.length > 0 ? (
              <div>
                {evaluation.violations.map((violation) => (
                  <p key={`${violation.code}:${violation.path ?? ""}`} className="studio-error">
                    {violation.message}
                  </p>
                ))}
              </div>
            ) : null}
            {notice ? <p className="studio-note">{notice}</p> : null}
            {quoteError ? <p className="studio-error">{quoteError}</p> : null}
            {quote ? (
              <ul className="m-0 list-none p-0 text-sm">
                {quote.lines.map((line) => (
                  <li key={line.id} className="flex justify-between gap-3 border-b border-[var(--line)] py-1">
                    <span>{line.label}</span>
                    <span className="money">{formatMoney(line.amountMinor, quote.currency, "en-GB")}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {mode === "preview" ? <p className="studio-note">Requests are accepted only on the published configurator.</p> : null}
            {mode !== "preview" && slug && !payload.capabilities.leads ? (
              <p className="studio-note">Requests are not included in the current plan.</p>
            ) : null}
            {mode !== "preview" && slug && payload.capabilities.leads ? (
              <LeadForm client={client} slug={slug} state={evaluation.state} disabled={quoteError !== null || !quote} />
            ) : null}
          </div>
        </aside>
        <div className={`${pane === "view" ? "block" : "hidden"} min-h-[320px] md:block`}>
          <ConfiguratorViewport
            className="h-full min-h-[320px]"
            scene={scene}
            label={document.name}
            resolveAssetUrl={(assetId) => `/api/public/assets/${assetId}/content`}
          />
        </div>
      </div>
      <nav className="grid grid-cols-2 border-t border-[var(--line)] md:hidden">
        <button type="button" className="studio-button rounded-none border-0" onClick={() => setPane("options")}>
          Options
        </button>
        <button type="button" className="studio-button rounded-none border-0" onClick={() => setPane("view")}>
          View
        </button>
      </nav>
    </div>
  );
}

function readConfiguration(document: ConfiguratorDocument): ConfigurationState {
  const fallback = evaluateConfiguration(document, createDefaultState(document)).state;
  const raw = new URLSearchParams(window.location.search).get("configuration");
  if (!raw) return fallback;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return fallback;
    return evaluateConfiguration(document, parsed as ConfigurationState).state;
  } catch {
    return fallback;
  }
}

function LeadForm({ client, slug, state, disabled }: { client: StudioClient; slug: string; state: ConfigurationState; disabled: boolean }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <form
      className="flex flex-col gap-3 border-t border-[var(--line)] pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        setPending(true);
        setError(null);
        client
          .sendLead(slug, { state, name, email, phone: phone || undefined, message })
          .then((lead) => {
            setStatus(`Request sent. Quoted total ${formatMoney(lead.totalMinor, lead.currency, "en-GB")}.`);
            setName("");
            setEmail("");
            setPhone("");
            setMessage("");
          })
          .catch((reason: unknown) => setError(reason instanceof StudioApiError ? reason.message : "The request could not be sent."))
          .finally(() => setPending(false));
      }}
    >
      <h2 className="text-sm text-[var(--muted)]">Request this configuration</h2>
      <Field label="Name">
        <TextInput value={name} required onChange={(event) => setName(event.target.value)} />
      </Field>
      <Field label="Email">
        <TextInput type="email" value={email} required onChange={(event) => setEmail(event.target.value)} />
      </Field>
      <Field label="Phone">
        <TextInput type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />
      </Field>
      <Field label="Message">
        <TextArea value={message} onChange={(event) => setMessage(event.target.value)} />
      </Field>
      {error ? <p className="studio-error">{error}</p> : null}
      {status ? <p className="text-sm text-[var(--ok)]">{status}</p> : null}
      <Button variant="primary" type="submit" disabled={disabled || pending}>
        {pending ? "Sending…" : "Send request"}
      </Button>
    </form>
  );
}
