import { lazy, Suspense, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { AdminPage } from "./pages/admin";
import { AnalyticsPage } from "./pages/analytics";
import { AuthPage } from "./pages/auth";
import { BillingPage } from "./pages/billing";
import { ConfiguratorsPage } from "./pages/configurators";
import { InvitePage } from "./pages/invite";
import { LeadsPage } from "./pages/leads";
import { OverviewPage } from "./pages/overview";
import { ProjectPage } from "./pages/project";
import { ProjectsPage } from "./pages/projects";
import { SettingsPage } from "./pages/settings";
import { PageMeta } from "./meta";
import { useSession } from "./session";
import { AppShell } from "./shell";
import { DocsPage, FeaturesPage, HomePage, HowPage, PricingPage, SiteFrame, UseCasesPage } from "./site";

const EditorPage = lazy(() => import("./editor/editor-page").then((module) => ({ default: module.EditorPage })));
const AssetsPage = lazy(() => import("./pages/assets").then((module) => ({ default: module.AssetsPage })));

export function App() {
  return (
    <div data-theme="paper" className="min-h-dvh">
      <PageMeta />
      <Routes>
        <Route element={<SiteFrame />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/features" element={<FeaturesPage />} />
          <Route path="/how-it-works" element={<HowPage />} />
          <Route path="/use-cases" element={<UseCasesPage />} />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/docs" element={<DocsPage />} />
        </Route>
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route path="/invite/:token" element={<InvitePage />} />
        <Route path="/app/configurators/:configuratorId" element={<RequireAuth><Suspense fallback={<p className="px-6 py-10 text-sm text-[var(--muted)]">Loading editor…</p>}><EditorPage /></Suspense></RequireAuth>} />
        <Route path="/app" element={<RequireAuth><AppShell /></RequireAuth>}>
          <Route index element={<OverviewPage />} />
          <Route path="projects" element={<ProjectsPage />} />
          <Route path="projects/:projectId" element={<ProjectPage />} />
          <Route path="configurators" element={<ConfiguratorsPage />} />
          <Route path="assets" element={<Suspense fallback={<p className="studio-note">Loading assets…</p>}><AssetsPage /></Suspense>} />
          <Route path="leads" element={<LeadsPage />} />
          <Route path="analytics" element={<AnalyticsPage />} />
          <Route path="billing" element={<BillingPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="admin" element={<AdminPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}

function RequireAuth({ children }: { children: ReactNode }) {
  const session = useSession();
  const location = useLocation();
  if (!session.ready) return <p className="px-6 py-10 text-sm text-[var(--muted)]">Loading…</p>;
  if (!session.user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}
