import { useEffect, useState } from "react";
import { Link } from "react-router";
import { messageOf, useSession } from "../session";

type Row = {
  id: string;
  name: string;
  projectId: string;
  projectName: string;
  updatedAt: string;
  publicSlug: string | null;
  publicationStatus: string | null;
};

export function ConfiguratorsPage() {
  const session = useSession();
  const organization = session.organizations.find((item) => item.id === session.orgId);
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!organization) return;
    let cancelled = false;
    session.client
      .configurators(organization.id)
      .then((result) => {
        if (!cancelled) setRows(result.configurators);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(messageOf(reason));
      });
    return () => {
      cancelled = true;
    };
  }, [organization, session.client]);

  if (!organization) return <p className="studio-note">Choose an organization.</p>;

  return (
    <section>
      <h1 className="m-0 text-2xl font-medium">Configurators</h1>
      <p className="studio-note mt-2">Open a draft in the editor, or follow a published link. A new version keeps that link.</p>
      {error ? <p className="studio-error mt-3">{error}</p> : null}
      {rows.length === 0 && !error ? (
        <p className="studio-note mt-6">
          None yet. <Link to="/app/projects">Create a project</Link> and start from the modular sofa or a blank document.
        </p>
      ) : null}
      {rows.length > 0 ? (
        <div className="mt-4 overflow-x-auto">
          <table className="studio-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Project</th>
                <th>Publication</th>
                <th>Updated</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <Link to={`/app/configurators/${row.id}`}>{row.name}</Link>
                  </td>
                  <td>
                    <Link to={`/app/projects/${row.projectId}`}>{row.projectName}</Link>
                  </td>
                  <td className="money">{row.publicSlug ?? row.publicationStatus ?? "Draft"}</td>
                  <td>{new Date(row.updatedAt).toLocaleString("en-GB")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
