import { Button } from "@configurator/ui";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { messageOf, useSession } from "../session";

export function InvitePage() {
  const { token = "" } = useParams();
  const session = useSession();
  const [invitation, setInvitation] = useState<{ email: string; role: string; organizationName: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let cancelled = false;
    session.client
      .invitation(token)
      .then((result) => {
        if (!cancelled) setInvitation(result);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(messageOf(reason));
      });
    return () => {
      cancelled = true;
    };
  }, [session.client, token]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-4 py-10">
      <p className="studio-note">
        <Link to="/">Configurator Cloud</Link>
      </p>
      <h1 className="m-0 mt-3 text-2xl font-medium">Invitation</h1>
      {error ? <p className="studio-error mt-4">{error}</p> : null}
      {!invitation && !error ? <p className="studio-note mt-4">Loading invitation…</p> : null}
      {invitation && !done ? (
        <>
          <p className="mt-4">
            {invitation.organizationName} invited {invitation.email} as {invitation.role.toLowerCase()}.
          </p>
          <p className="studio-note">The link is the invitation. No email was sent.</p>
          {session.user ? (
            <Button
              variant="primary"
              onClick={() => {
                session.client
                  .acceptInvitation(token)
                  .then(async (result) => {
                    const profile = await session.client.organizations();
                    session.replaceOrganizations(profile.organizations);
                    session.setOrgId(result.organizationId);
                    setDone(true);
                  })
                  .catch((reason: unknown) => setError(messageOf(reason)));
              }}
            >
              Accept
            </Button>
          ) : (
            <p className="mt-4">
              <Link to="/login" state={{ from: `/invite/${token}` }}>
                Sign in
              </Link>{" "}
              as {invitation.email}, or{" "}
              <Link to="/register" state={{ from: `/invite/${token}` }}>
                create an account
              </Link>{" "}
              with that address.
            </p>
          )}
        </>
      ) : null}
      {done ? (
        <p className="mt-4">
          You are in. <Link to="/app">Open the dashboard</Link>
        </p>
      ) : null}
    </main>
  );
}
