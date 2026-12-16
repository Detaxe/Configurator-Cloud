import type { BillingAccount, Member } from "@configurator/sdk";
import { Button, Field, SelectInput, TextInput } from "@configurator/ui";
import { useEffect, useState } from "react";
import { allows, messageOf, useSession } from "../session";

export function SettingsPage() {
  const session = useSession();
  const organization = session.organizations.find((item) => item.id === session.orgId);
  const [name, setName] = useState(organization?.name ?? "");
  const [orgName, setOrgName] = useState("");
  const [members, setMembers] = useState<Member[]>([]);
  const [billing, setBilling] = useState<BillingAccount | null>(null);
  const [workspaces, setWorkspaces] = useState<Array<{ id: string; name: string; kind: string; projectCount: number }>>([]);
  const [invitations, setInvitations] = useState<Array<{ id: string; email: string; role: string; expiresAt: string; expired: boolean }>>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"ADMIN" | "EDITOR" | "VIEWER">("EDITOR");
  const [workspaceName, setWorkspaceName] = useState("");
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!organization) return;
    setName(organization.name);
    let cancelled = false;
    const admin = allows(organization.role, "ADMIN");
    Promise.all([
      session.client.members(organization.id),
      session.client.billing(organization.id),
      session.client.workspaces(organization.id),
      admin ? session.client.invitations(organization.id) : Promise.resolve({ invitations: [] }),
    ])
      .then(([memberResult, billingResult, workspaceResult, invitationResult]) => {
        if (cancelled) return;
        setMembers(memberResult.members);
        setBilling(billingResult);
        setWorkspaces(workspaceResult.workspaces);
        setInvitations(invitationResult.invitations);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(messageOf(reason));
      });
    return () => {
      cancelled = true;
    };
  }, [organization, session.client]);

  if (!organization) return <p className="studio-note">Choose an organization.</p>;
  const canAdmin = allows(organization.role, "ADMIN");
  const team = billing?.features.team === true;
  const extraWorkspaces = billing?.features.multipleWorkspaces === true;

  return (
    <div className="flex flex-col gap-10">
      <header>
        <h1 className="m-0 text-2xl font-medium">Settings</h1>
        <p className="studio-note mt-2">
          Signed in as {session.user?.name} · {session.user?.email}
        </p>
      </header>
      {error ? <p className="studio-error">{error}</p> : null}
      <section>
        <h2 className="m-0 text-lg font-medium">Organization</h2>
        {canAdmin ? (
          <form
            className="mt-4 flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              session.client
                .renameOrganization(organization.id, name)
                .then((updated) => {
                  session.replaceOrganizations(session.organizations.map((item) => (item.id === updated.id ? { ...item, name: updated.name } : item)));
                  setError(null);
                })
                .catch((reason: unknown) => setError(messageOf(reason)));
            }}
          >
            <Field label="Name">
              <TextInput value={name} required onChange={(event) => setName(event.target.value)} />
            </Field>
            <Button variant="primary" type="submit">
              Save
            </Button>
          </form>
        ) : (
          <p className="mt-2">{organization.name}</p>
        )}
        <form
          className="mt-4 flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            session.client
              .createOrganization(orgName)
              .then((created) => {
                session.replaceOrganizations([...session.organizations, created]);
                session.setOrgId(created.id);
                setOrgName("");
              })
              .catch((reason: unknown) => setError(messageOf(reason)));
          }}
        >
          <Field label="New organization">
            <TextInput value={orgName} required onChange={(event) => setOrgName(event.target.value)} />
          </Field>
          <Button type="submit">Create</Button>
        </form>
        <p className="studio-note mt-2">A new organization starts on the Free plan.</p>
      </section>
      <section>
        <h2 className="m-0 text-lg font-medium">Workspaces</h2>
        <ul className="mt-3 divide-y divide-[var(--line)] border-y border-[var(--line)]">
          {workspaces.map((workspace) => (
            <li key={workspace.id} className="flex justify-between gap-4 py-3">
              <span>
                {workspace.name} <span className="text-sm text-[var(--muted)]">{workspace.kind.toLowerCase()}</span>
              </span>
              <span className="money text-sm">{workspace.projectCount}</span>
            </li>
          ))}
        </ul>
        {canAdmin && extraWorkspaces ? (
          <form
            className="mt-4 flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              session.client
                .createWorkspace(organization.id, workspaceName)
                .then((created) => {
                  setWorkspaces((current) => [...current, created]);
                  setWorkspaceName("");
                })
                .catch((reason: unknown) => setError(messageOf(reason)));
            }}
          >
            <Field label="Team workspace">
              <TextInput value={workspaceName} required onChange={(event) => setWorkspaceName(event.target.value)} />
            </Field>
            <Button type="submit">Add workspace</Button>
          </form>
        ) : (
          <p className="studio-note mt-3">Additional workspaces are included in Business.</p>
        )}
      </section>
      <section>
        <h2 className="m-0 text-lg font-medium">People</h2>
        <table className="studio-table mt-3">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
            </tr>
          </thead>
          <tbody>
            {members.map((member) => (
              <tr key={member.id}>
                <td>{member.name}</td>
                <td>{member.email}</td>
                <td>{member.role.toLowerCase()}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {canAdmin && team ? (
          <form
            className="mt-4 flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              session.client
                .invite(organization.id, email, role)
                .then((invitation) => {
                  setInviteUrl(invitation.url);
                  setInviteEmail(email);
                  setEmail("");
                  return session.client.invitations(organization.id);
                })
                .then((result) => setInvitations(result.invitations))
                .catch((reason: unknown) => setError(messageOf(reason)));
            }}
          >
            <Field label="Email">
              <TextInput type="email" value={email} required onChange={(event) => setEmail(event.target.value)} />
            </Field>
            <Field label="Role">
              <SelectInput value={role} onChange={(event) => setRole(event.target.value as typeof role)}>
                <option value="ADMIN">Admin</option>
                <option value="EDITOR">Editor</option>
                <option value="VIEWER">Viewer</option>
              </SelectInput>
            </Field>
            <Button type="submit">Create invite link</Button>
          </form>
        ) : (
          <p className="studio-note mt-3">Inviting people is included in Business. Email is not sent; the link is the invitation.</p>
        )}
        {inviteUrl ? (
          <p className="mt-3 break-all text-sm">
            Copy this link. It works for {inviteEmail}, and email is not sent.
            <span className="mt-1 block money">{inviteUrl}</span>
          </p>
        ) : null}
        {invitations.length > 0 ? (
          <ul className="mt-3 text-sm">
            {invitations.map((invitation) => (
              <li key={invitation.id}>
                {invitation.email} · {invitation.role.toLowerCase()} · {invitation.expired ? "expired" : `until ${new Date(invitation.expiresAt).toLocaleDateString("en-GB")}`}
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}
