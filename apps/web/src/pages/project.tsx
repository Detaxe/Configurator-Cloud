import type { ProjectDetail } from "@configurator/sdk";
import { Button, Field, TextInput } from "@configurator/ui";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { allows, messageOf, useSession } from "../session";

export function ProjectPage() {
  const { projectId = "" } = useParams();
  const session = useSession();
  const navigate = useNavigate();
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [name, setName] = useState("Modular sofa");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    session.client
      .project(projectId)
      .then((next) => {
        if (!cancelled) setProject(next);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(messageOf(reason));
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, session.client]);

  if (error) return <p className="studio-error">{error}</p>;
  if (!project) return <p className="studio-note">Loading project…</p>;
  const organization = session.organizations.find((item) => item.id === project.organizationId);
  const canEdit = allows(organization?.role, "EDITOR");

  function create(template: "blank" | "modular-sofa") {
    session.client
      .createConfigurator(projectId, name, template)
      .then((created) => navigate(`/app/configurators/${created.id}`))
      .catch((reason: unknown) => setError(messageOf(reason)));
  }

  return (
    <div>
      <p className="studio-note">
        <Link to="/app/projects">Projects</Link>
      </p>
      <h1 className="m-0 mt-2 text-2xl font-medium">{project.name}</h1>
      {project.description ? <p className="studio-note mt-2">{project.description}</p> : null}
      {canEdit ? (
        <form
          className="mt-6 flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            create("blank");
          }}
        >
          <Field label="Configurator name">
            <TextInput value={name} required onChange={(event) => setName(event.target.value)} />
          </Field>
          <Button variant="primary" type="submit">
            Blank configurator
          </Button>
          <Button type="button" onClick={() => create("modular-sofa")}>
            Start from the modular sofa
          </Button>
        </form>
      ) : null}
      {project.configurators.length === 0 ? (
        <p className="studio-note mt-6">This project has no configurators yet.</p>
      ) : (
        <table className="studio-table mt-6">
          <thead>
            <tr>
              <th>Name</th>
              <th>Publication</th>
              <th>Updated</th>
            </tr>
          </thead>
          <tbody>
            {project.configurators.map((item) => (
              <tr key={item.id}>
                <td>
                  <Link to={`/app/configurators/${item.id}`}>{item.name}</Link>
                </td>
                <td>{item.publicSlug ?? "Draft"}</td>
                <td>{new Date(item.updatedAt).toLocaleString("en-GB")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
