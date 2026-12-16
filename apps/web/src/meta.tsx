import { useEffect } from "react";
import { useLocation } from "react-router";

const description =
  "Publish a 3D product configurator, embed it on an existing site, and keep the shopper's request with the server-calculated price.";

const dashboard = { title: "Dashboard · Configurator Cloud", description };

const pages: Record<string, { title: string; description: string }> = {
  "/": {
    title: "Configurator Cloud",
    description,
  },
  "/features": {
    title: "Features · Configurator Cloud",
    description: "One product document holds the 3D scene, options, rules, and price. The public runtime is separate from the editor.",
  },
  "/how-it-works": {
    title: "How it works · Configurator Cloud",
    description: "Create an organization, edit a configurator, publish a stable URL, embed the iframe, and read requests on Starter and above.",
  },
  "/use-cases": {
    title: "Use cases · Configurator Cloud",
    description: "The reference product is a modular sofa. A blank document uses the same publication, embed, and request path.",
  },
  "/pricing": {
    title: "Pricing · Configurator Cloud",
    description: "Monthly plans are stored as configuration. Requesting a plan does not take a payment, because no payment provider is connected.",
  },
  "/docs": {
    title: "Documentation · Configurator Cloud",
    description: "Public URLs, the iframe, the configuration query, and how requests are stored.",
  },
  "/login": {
    title: "Sign in · Configurator Cloud",
    description: "Sign in to the organization dashboard.",
  },
  "/register": {
    title: "Create an account · Configurator Cloud",
    description: "Registration opens a personal workspace on the Free plan.",
  },
};

export function PageMeta() {
  const { pathname } = useLocation();
  const page = pages[pathname] ?? (pathname.startsWith("/app") ? dashboard : pages["/"]);

  useEffect(() => {
    document.title = page?.title ?? "Configurator Cloud";
    const content = page?.description ?? description;
    let meta = document.querySelector('meta[name="description"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "description");
      document.head.appendChild(meta);
    }
    meta.setAttribute("content", content);
  }, [page]);

  return null;
}
