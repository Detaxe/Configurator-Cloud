import type { Project } from "@configurator/sdk";
import { Button, Field, TextInput } from "@configurator/ui";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { allows, messageOf, useSession } from "../session";

export function ProjectsPage() {
  const session = useSession();
  const organization = session.organizations.find((item) => item.id === session.orgId);
  const [projects, setProjects] = useState<Project[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!organization) return;
    let cancelled = false;
    session.client
      .projects(organization.id)
      .then((projectResult) => {
        if (!cancelled) setProjects(projectResult.projects);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(messageOf(reason));
      });
    return () => {
      cancelled = true;
    };
  }, [organization, session.client]);

  if (!organization) return <p className="studio-note">Create an organization to start a project.</p>;
  const canEdit = allows(organization.role, "EDITOR");

  return (
    <div className="flex flex-col gap-10">
      <section>
        <h1 className="m-0 text-2xl font-medium">Projects</h1>
        <p className="studio-note mt-2">{organization.name}</p>
        {canEdit ? (
          <form
            className="mt-4 flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              session.client
                .createProject(organization.id, name, description)
                .then((project) => {
                  setProjects((current) => [project, ...current]);
                  setName("");
                  setDescription("");
                  setError(null);
                })
                .catch((reason: unknown) => setError(messageOf(reason)));
            }}
          >
            <Field label="Project name">
              <TextInput value={name} required onChange={(event) => setName(event.target.value)} />
            </Field>
            <Field label="Description">
              <TextInput value={description} onChange={(event) => setDescription(event.target.value)} />
            </Field>
            <Button variant="primary" type="submit">
              Create project
            </Button>
          </form>
        ) : null}
        {error ? <p className="studio-error mt-3">{error}</p> : null}
        {projects.length === 0 ? (
          <p className="studio-note mt-6">No projects yet. Create one to hold a configurator.</p>
        ) : (
          <table className="studio-table mt-6">
            <thead>
              <tr>
                <th>Name</th>
                <th>Configurators</th>
                <th>Updated</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((project) => (
                <tr key={project.id}>
                  <td>
                    <Link to={`/app/projects/${project.id}`}>{project.name}</Link>
                    {project.description ? <div className="text-sm text-[var(--muted)]">{project.description}</div> : null}
                  </td>
                  <td className="money">{project.configuratorCount}</td>
                  <td>{new Date(project.updatedAt).toLocaleString("en-GB")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
